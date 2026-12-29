import { getSupabaseClient } from './socialClient';

export const PUSH_ENABLED_STORAGE_KEY = 'laylat_push_enabled';

export type PushPermissionState =
  | 'granted'
  | 'denied'
  | 'default'
  | 'ios_needs_pwa'
  | 'unsupported';

function readStoredPushEnabled(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(PUSH_ENABLED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function writeStoredPushEnabled(enabled: boolean): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (enabled) {
      localStorage.setItem(PUSH_ENABLED_STORAGE_KEY, '1');
    } else {
      localStorage.removeItem(PUSH_ENABLED_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function isAndroidFirebaseConfigured(): boolean {
  const override = (import.meta.env?.VITE_ANDROID_FIREBASE_CONFIGURED ?? '').trim().toLowerCase();
  if (override === 'true') return true;
  if (override === 'false') return false;
  return typeof __ANDROID_FIREBASE_CONFIGURED__ !== 'undefined' && __ANDROID_FIREBASE_CONFIGURED__ === true;
}

export function isCapacitorNativeAndroid(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as unknown as {
    Capacitor?: { isNativePlatform?: () => boolean; getPlatform?: () => string };
  }).Capacitor;
  return Boolean(cap?.isNativePlatform?.() && cap?.getPlatform?.() === 'android');
}

export function isIosSafariNotStandalone(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIos =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (!isIos) return false;
  const standalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true;
  return !standalone;
}

export function getPushPermissionState(): PushPermissionState {
  if (typeof window === 'undefined') return 'unsupported';
  if (isCapacitorNativeAndroid()) {
    return readStoredPushEnabled() ? 'granted' : 'default';
  }
  if (isIosSafariNotStandalone()) return 'ios_needs_pwa';
  if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted' || readStoredPushEnabled()) {
    return Notification.permission === 'denied' ? 'denied' : 'granted';
  }
  return Notification.permission;
}

/**
 * Authoritative async check used on mount (especially on Capacitor Android Native)
 * so the "تفعيل الإشعارات" button stays hidden after permission was granted without flicker.
 */
export async function resolvePushPermissionState(): Promise<PushPermissionState> {
  const initial = getPushPermissionState();
  if (!isCapacitorNativeAndroid()) {
    return initial;
  }
  if (!isAndroidFirebaseConfigured()) {
    return 'unsupported';
  }
  try {
    const { PushNotifications } = await import('@capacitor/push-notifications');
    const perm = await PushNotifications.checkPermissions();
    if (perm.receive === 'granted') {
      writeStoredPushEnabled(true);
      return 'granted';
    }
    if (perm.receive === 'denied') {
      writeStoredPushEnabled(false);
      return 'denied';
    }
    return readStoredPushEnabled() ? 'granted' : 'default';
  } catch {
    return initial;
  }
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function enablePushNotifications(
  userId: string
): Promise<{ ok: boolean; state: PushPermissionState; message: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return {
      ok: false,
      state: 'unsupported',
      message: 'يلزم إعداد مفاتيح Supabase أولاً لتفعيل إشعارات الدعوات',
    };
  }

  // 1. Native Android (Capacitor PushNotifications — strictly guarded against missing Firebase)
  if (isCapacitorNativeAndroid()) {
    if (!isAndroidFirebaseConfigured()) {
      return {
        ok: false,
        state: 'unsupported',
        message: 'الإشعارات داخل التطبيق مفعّلة — إشعارات الخلفية للأندرويد تتطلب ربط Firebase في هذا الإصدار',
      };
    }

    try {
      const { PushNotifications } = await import('@capacitor/push-notifications');
      const perm = await PushNotifications.requestPermissions();
      if (perm.receive !== 'granted') {
        return {
          ok: false,
          state: 'denied',
          message: 'تم رفض إذن الإشعارات — يمكنك تفعيله من إعدادات التطبيق في أندرويد',
        };
      }

      const token = await new Promise<string | null>((resolve) => {
        let done = false;
        const finish = (val: string | null) => {
          if (done) return;
          done = true;
          resolve(val);
        };
        void PushNotifications.addListener('registration', (t) => finish(t.value));
        void PushNotifications.addListener('registrationError', () => finish(null));
        void PushNotifications.register();
        window.setTimeout(() => finish(null), 8000);
      });

      if (!token) {
        return {
          ok: false,
          state: 'default',
          message: 'تعذّر تسجيل إشعارات أندرويد — تأكد من إضافة google-services.json',
        };
      }

      const { error: upsertErr } = await client.from('push_subscriptions').upsert(
        {
          user_id: userId,
          platform: 'android',
          fcm_token: token,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,fcm_token' }
      );
      if (upsertErr) {
        return {
          ok: false,
          state: 'default',
          message: 'تعذّر حفظ اشتراك الإشعارات على الخادم — حاول مجدداً',
        };
      }
      writeStoredPushEnabled(true);
      return { ok: true, state: 'granted', message: 'تم تفعيل إشعارات الدعوات على جهازك' };
    } catch {
      return {
        ok: false,
        state: 'unsupported',
        message: 'إشعارات أندرويد غير مفعّلة في هذه النسخة بعد',
      };
    }
  }

  // 2. iOS Safari outside Home Screen PWA
  if (isIosSafariNotStandalone()) {
    return {
      ok: false,
      state: 'ios_needs_pwa',
      message: 'لتصلك الدعوات على الآيفون، أضف اللعبة للشاشة الرئيسية أولاً عبر زر المشاركة',
    };
  }

  // 3. Web Push (VAPID) on Chrome/Edge/Firefox/Android Web/iOS PWA
  if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
    return {
      ok: false,
      state: 'unsupported',
      message: 'المتصفح الحالي لا يدعم إشعارات الويب',
    };
  }

  const vapidPublicKey = (import.meta.env?.VITE_VAPID_PUBLIC_KEY ?? '').trim();
  if (!vapidPublicKey) {
    return {
      ok: false,
      state: 'unsupported',
      message: 'مفتاح VAPID غير مضاف في إعدادات البيئة بعد',
    };
  }

  try {
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      return {
        ok: false,
        state: permission,
        message: 'لم يتم منح إذن الإشعارات',
      };
    }

    const reg = await navigator.serviceWorker.ready;
    let subscription = await reg.pushManager.getSubscription();
    if (!subscription) {
      subscription = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidPublicKey) as BufferSource,
      });
    }

    const subJson = subscription.toJSON();
    const { error: webUpsertErr } = await client.from('push_subscriptions').upsert(
      {
        user_id: userId,
        platform: 'web',
        endpoint: subscription.endpoint,
        web_subscription: subJson,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,endpoint' }
    );
    if (webUpsertErr) {
      return {
        ok: false,
        state: 'default',
        message: 'تعذّر حفظ اشتراك إشعارات الويب — حاول مجدداً',
      };
    }

    writeStoredPushEnabled(true);
    return { ok: true, state: 'granted', message: 'تم تفعيل الإشعارات بنجاح — ستصلك الدعوات حتى والتطبيق مغلق' };
  } catch {
    return {
      ok: false,
      state: getPushPermissionState(),
      message: 'تعذّر تفعيل الإشعارات — تأكد من الاتصال عبر HTTPS',
    };
  }
}

/**
 * Listens for native Android notification taps so tapping an invite opens the room directly.
 */
export function bindNativePushClickListener(
  onOpenRoom: (roomCode: string) => void
): () => void {
  if (!isCapacitorNativeAndroid() || !isAndroidFirebaseConfigured()) return () => {};
  let cancelled = false;
  let removeHandle: { remove: () => Promise<void> } | null = null;
  void import('@capacitor/push-notifications')
    .then(({ PushNotifications }) =>
      PushNotifications.addListener('pushNotificationActionPerformed', (action) => {
        if (cancelled) return;
        const data = action.notification?.data as { roomCode?: string } | undefined;
        const code = (data?.roomCode ?? '').replace(/\D/g, '').slice(0, 4);
        if (code.length === 4) {
          onOpenRoom(code);
        }
      })
    )
    .then((handle) => {
      if (cancelled) {
        void handle.remove();
      } else {
        removeHandle = handle;
      }
    })
    .catch(() => {
      // ignore if native push not configured
    });

  return () => {
    cancelled = true;
    void removeHandle?.remove();
    removeHandle = null;
  };
}

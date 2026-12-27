/**
 * Safe wrapper around the Screen Wake Lock API to keep the screen awake
 * during active Night & Discussion phases and release it when leaving.
 */

let sentinel: WakeLockSentinel | null = null;
let wantLocked = false;

export async function requestScreenWakeLock(): Promise<void> {
  wantLocked = true;
  if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) return;
  try {
    if (!sentinel) {
      sentinel = await navigator.wakeLock.request('screen');
      sentinel.addEventListener('release', () => {
        sentinel = null;
      });
    }
  } catch {
    // Ignore unsupported or battery-saver restrictions
  }
}

export async function releaseScreenWakeLock(): Promise<void> {
  wantLocked = false;
  if (!sentinel) return;
  try {
    await sentinel.release();
  } catch {
    // ignore
  } finally {
    sentinel = null;
  }
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && wantLocked && !sentinel) {
      requestScreenWakeLock();
    }
  });
}

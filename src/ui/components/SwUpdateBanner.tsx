import React, { useEffect, useState } from 'react';

interface SwUpdateBannerProps {
  /** When true (active match in progress), defer showing the update banner so we never interrupt gameplay */
  suppress: boolean;
}

export const SwUpdateBanner: React.FC<SwUpdateBannerProps> = ({ suppress }) => {
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
    const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
    if (cap?.isNativePlatform?.()) return;

    let refreshing = false;
    const onControllerChange = () => {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);

    let regRef: ServiceWorkerRegistration | null = null;
    navigator.serviceWorker
      .register('./sw.js')
      .then((reg) => {
        regRef = reg;
        if (reg.waiting) {
          setWaitingWorker(reg.waiting);
        }
        reg.addEventListener('updatefound', () => {
          const installing = reg.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              setWaitingWorker(installing);
            }
          });
        });
      })
      .catch(() => {
        // Ignore SW registration failures on unsupported contexts (e.g. file://)
      });

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        regRef?.update().catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  if (!waitingWorker || suppress) return null;

  const handleApplyUpdate = () => {
    setUpdating(true);
    waitingWorker.postMessage({ type: 'SKIP_WAITING' });
  };

  return (
    <div
      role="status"
      style={{
        position: 'fixed',
        top: 'calc(10px + var(--safe-top))',
        insetInline: 12,
        maxWidth: 456,
        marginInline: 'auto',
        zIndex: 70,
      }}
    >
      <button
        type="button"
        className="surface-card accent-tint row-between"
        style={{
          width: '100%',
          padding: '10px 14px',
          boxShadow: '0 8px 24px rgba(0, 0, 0, 0.45)',
        }}
        disabled={updating}
        onClick={handleApplyUpdate}
      >
        <span style={{ fontSize: 13, fontWeight: 600 }}>
          {updating ? 'جاري تطبيق التحديث…' : 'يتوفر تحديث جديد للعبة — اضغط للتحديث'}
        </span>
        <span
          className="team-tag citizens"
          style={{ flexShrink: 0, fontSize: 12 }}
        >
          تحديث
        </span>
      </button>
    </div>
  );
};

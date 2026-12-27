import React, { useState } from 'react';
import { CloseIcon, ShareIcon } from '../icons/Icons';

const IOS_HINT_DISMISSED_KEY = 'laylat_almafia_ios_hint_dismissed_v1';

function shouldShowIosInstallHint(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  try {
    if (localStorage.getItem(IOS_HINT_DISMISSED_KEY) === '1') return false;
  } catch {
    return false;
  }
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  if (cap?.isNativePlatform?.()) return false;

  const ua = navigator.userAgent || '';
  const isIos =
    /iPhone|iPad|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (!isIos) return false;

  // Show only in Safari (not Chrome/Firefox iOS) and not when already installed as standalone
  const isSafari = /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua);
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    Boolean((navigator as unknown as { standalone?: boolean }).standalone);

  return isSafari && !isStandalone;
}

export const IosInstallHint: React.FC = () => {
  const [visible, setVisible] = useState(() => shouldShowIosInstallHint());

  if (!visible) return null;

  const dismiss = () => {
    try {
      localStorage.setItem(IOS_HINT_DISMISSED_KEY, '1');
    } catch {
      // ignore
    }
    setVisible(false);
  };

  return (
    <div
      className="surface-card brass-tint row-between"
      role="status"
      style={{
        padding: '10px 12px',
        gap: 10,
      }}
    >
      <div className="row-center" style={{ gap: 10, minWidth: 0 }}>
        <div
          className="role-crest-box"
          style={{ width: 34, height: 34, borderRadius: 8, flexShrink: 0 }}
        >
          <ShareIcon size={16} />
        </div>
        <span style={{ fontSize: 13, lineHeight: 1.45, color: 'var(--text-primary)' }}>
          لتجربة تطبيق كاملة: اضغط زر المشاركة ثم <strong>إضافة إلى الشاشة الرئيسية</strong>
        </span>
      </div>
      <button
        type="button"
        className="icon-btn"
        style={{ width: 32, height: 32, flexShrink: 0 }}
        aria-label="إغلاق التلميح"
        onClick={dismiss}
      >
        <CloseIcon size={15} />
      </button>
    </div>
  );
};

import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';

let openModalCount = 0;
let prevHtmlOverflow = '';
let prevBodyOverflow = '';
const modalCloseStack: Array<() => void> = [];

/** Closes the topmost open ModalPortal (used by Android hardware Back button). */
export function closeTopmostModal(): boolean {
  if (modalCloseStack.length === 0) return false;
  const topClose = modalCloseStack[modalCloseStack.length - 1];
  topClose();
  return true;
}

function lockBodyScroll() {
  if (typeof document === 'undefined') return;
  if (openModalCount === 0) {
    prevHtmlOverflow = document.documentElement.style.overflow;
    prevBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
  }
  openModalCount += 1;
}

function unlockBodyScroll() {
  if (typeof document === 'undefined') return;
  openModalCount = Math.max(0, openModalCount - 1);
  if (openModalCount === 0) {
    document.documentElement.style.overflow = prevHtmlOverflow;
    document.body.style.overflow = prevBodyOverflow;
  }
}

interface ModalPortalProps {
  open: boolean;
  onClose: () => void;
  labelledBy?: string;
  zIndex?: number;
  children: React.ReactNode;
}

export const ModalPortal: React.FC<ModalPortalProps> = ({
  open,
  onClose,
  labelledBy,
  zIndex = 50,
  children,
}) => {
  useEffect(() => {
    if (!open) return;
    lockBodyScroll();
    modalCloseStack.push(onClose);
    return () => {
      const idx = modalCloseStack.lastIndexOf(onClose);
      if (idx >= 0) modalCloseStack.splice(idx, 1);
      unlockBodyScroll();
    };
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="modal-backdrop"
      style={{ zIndex }}
      role="dialog"
      aria-modal="true"
      aria-labelledby={labelledBy}
      onClick={onClose}
    >
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>,
    document.body
  );
};

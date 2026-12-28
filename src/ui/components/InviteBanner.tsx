import React from 'react';
import type { IncomingRoomInvite } from '../../services/socialClient';
import { UsersIcon } from '../icons/Icons';

interface InviteBannerProps {
  invite: IncomingRoomInvite | null;
  onAccept: (invite: IncomingRoomInvite) => void;
  onDismiss: (invite: IncomingRoomInvite) => void;
}

export const InviteBanner: React.FC<InviteBannerProps> = ({
  invite,
  onAccept,
  onDismiss,
}) => {
  if (!invite) return null;

  return (
    <div
      role="alert"
      style={{
        position: 'fixed',
        top: 'calc(10px + var(--safe-top))',
        insetInline: 12,
        maxWidth: 460,
        marginInline: 'auto',
        zIndex: 75,
      }}
    >
      <div
        className="surface-card brass-tint stack-xs"
        style={{
          padding: '12px 14px',
          boxShadow: '0 10px 28px rgba(0, 0, 0, 0.5)',
        }}
      >
        <div className="row-between" style={{ gap: 10 }}>
          <div className="row-center" style={{ gap: 8, minWidth: 0 }}>
            <span style={{ color: 'var(--brass)', flexShrink: 0 }}>
              <UsersIcon size={17} />
            </span>
            <span style={{ fontSize: 13.5, fontWeight: 600 }}>
              <bdi>{invite.senderName}</bdi> يدعوك لغرفة{' '}
              <span className="tabular" dir="ltr" style={{ color: 'var(--brass)' }}>
                {invite.roomCode}
              </span>
            </span>
          </div>
          <div className="row-center" style={{ gap: 6, flexShrink: 0 }}>
            <button
              type="button"
              className="btn btn-primary"
              style={{ minHeight: 34, paddingInline: 12, fontSize: 12.5 }}
              onClick={() => onAccept(invite)}
            >
              انضمام
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              style={{ minHeight: 34, paddingInline: 10, fontSize: 12.5 }}
              onClick={() => onDismiss(invite)}
            >
              تجاهل
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

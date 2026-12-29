import React, { useEffect, useState } from 'react';
import { playConfirm } from '../../audio/soundEngine';
import {
  getInviteCooldownRemainingSec,
  isSocialConfigured,
  resolveFriendDisplayName,
  sendRoomInvite,
  type FriendEntry,
  type RecentPlayerEntry,
  type SocialProfile,
} from '../../services/socialClient';
import { openExternalUrl } from '../../utils/externalLinks';
import { CloseIcon, ShareIcon } from '../icons/Icons';
import { ModalPortal } from './ModalPortal';

interface InviteFriendsModalProps {
  open: boolean;
  onClose: () => void;
  roomCode: string;
  senderName: string;
  publicWebUrl: string;
  profile: SocialProfile | null;
  friends: FriendEntry[];
  recentPlayers: RecentPlayerEntry[];
  onlineIds: Set<string>;
  inRoomProfileIds?: Set<string>;
  inRoomNamesByProfileId?: Map<string, string>;
  onRefresh?: () => void;
}

export const InviteFriendsModal: React.FC<InviteFriendsModalProps> = ({
  open,
  onClose,
  roomCode,
  senderName,
  publicWebUrl,
  profile,
  friends,
  recentPlayers,
  onlineIds,
  inRoomProfileIds,
  inRoomNamesByProfileId,
  onRefresh,
}) => {
  const [tick, setTick] = useState(0);
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    onRefresh?.();
    const id = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, [open]);

  const directJoinUrl = `${publicWebUrl}?room=${roomCode}&autoJoin=1`;

  const openWhatsAppInvite = (recipientName?: string) => {
    const greeting = recipientName ? `يا ${recipientName}، ` : '';
    const text = `${greeting}تعال نلعب ليلة المافيا! انضم للغرفة ${roomCode} مباشرة:\n${directJoinUrl}`;
    const waUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
    void openExternalUrl(waUrl);
  };

  const handleSendPushInvite = async (receiverId: string, receiverName: string) => {
    if (!profile || sendingId) return;
    setSendingId(receiverId);
    try {
      const res = await sendRoomInvite({
        senderId: profile.id,
        receiverId,
        roomCode,
        senderName,
      });
      if (res.ok) playConfirm();
      setNotice(res.ok ? `تمت دعوة ${receiverName}` : res.message);
      window.setTimeout(() => setNotice(null), 3000);
      setTick((t) => t + 1);
    } finally {
      setSendingId(null);
    }
  };

  // Merge friends + recent players without duplicates, online first
  const seen = new Set<string>();
  const combined: { id: string; name: string; isFriend: boolean; online: boolean }[] = [];
  for (const f of friends) {
    seen.add(f.profileId);
    combined.push({
      id: f.profileId,
      name: resolveFriendDisplayName(
        f.displayName,
        inRoomNamesByProfileId?.get(f.profileId)
      ),
      isFriend: true,
      online: onlineIds.has(f.profileId),
    });
  }
  for (const r of recentPlayers) {
    if (seen.has(r.profileId)) continue;
    seen.add(r.profileId);
    combined.push({
      id: r.profileId,
      name: resolveFriendDisplayName(
        r.displayName,
        inRoomNamesByProfileId?.get(r.profileId)
      ),
      isFriend: false,
      online: onlineIds.has(r.profileId),
    });
  }
  combined.sort((a, b) => Number(b.online) - Number(a.online));

  return (
    <ModalPortal open={open} onClose={onClose} labelledBy="invite-friends-title">
      <div className="row-between">
        <h2 id="invite-friends-title" className="heading-lg" style={{ fontSize: 19 }}>
          دعوة الأصدقاء للغرفة <span className="tabular" dir="ltr">{roomCode}</span>
        </h2>
        <button
          type="button"
          className="icon-btn"
          onClick={onClose}
          aria-label="إغلاق"
        >
          <CloseIcon size={18} />
        </button>
      </div>

      {notice && (
        <div role="status" className="surface-card brass-tint" style={{ padding: '8px 12px', fontSize: 13 }}>
          {notice}
        </div>
      )}

      {!isSocialConfigured() || !profile ? (
        <div className="stack-sm">
          <p className="text-secondary" style={{ margin: 0, fontSize: 14 }}>
            يمكنك دعوة أصدقائك مباشرة عبر واتساب برابط الدخول السريع:
          </p>
          <button
            type="button"
            className="btn btn-primary btn-full"
            onClick={() => openWhatsAppInvite()}
          >
            <ShareIcon size={17} />
            <span>دعوة عبر واتساب</span>
          </button>
        </div>
      ) : combined.length === 0 ? (
        <div className="stack-sm" style={{ textAlign: 'center' }}>
          <p className="text-secondary" style={{ margin: 0, fontSize: 14 }}>
            لا يوجد أصدقاء أو لاعبون مؤخراً بعد. يمكنك مشاركة رابط الدخول السريع عبر واتساب:
          </p>
          <button
            type="button"
            className="btn btn-primary btn-full"
            onClick={() => openWhatsAppInvite()}
          >
            <ShareIcon size={17} />
            <span>دعوة عبر واتساب</span>
          </button>
        </div>
      ) : (
        <div className="stack-xs" style={{ maxHeight: '50dvh', overflowY: 'auto' }}>
          {combined.map((person) => {
            // touch tick to re-render cooldown seconds smoothly
            void tick;
            const isAlreadyInRoom = Boolean(inRoomProfileIds?.has(person.id));
            const cooldown = getInviteCooldownRemainingSec(person.id);
            const isSending = sendingId === person.id;
            return (
              <div key={person.id} className="player-row" style={{ minHeight: 50 }}>
                <div className="stack-xs" style={{ gap: 2 }}>
                  <div className="row-center" style={{ gap: 7 }}>
                    <span
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: 4,
                        backgroundColor:
                          isAlreadyInRoom || person.online
                            ? 'var(--success)'
                            : 'var(--border-strong)',
                      }}
                    />
                    <span className="player-name" style={{ fontSize: 14 }}>
                      <bdi>{person.name}</bdi>
                    </span>
                  </div>
                  <span className="text-muted" style={{ fontSize: 11.5 }}>
                    {isAlreadyInRoom
                      ? 'انضم للغرفة'
                      : person.online
                      ? 'متصل الآن'
                      : person.isFriend
                      ? 'صديق'
                      : 'لعبت معه مؤخراً'}
                  </span>
                </div>
                <div className="row-center" style={{ gap: 6 }}>
                  {isAlreadyInRoom ? (
                    <span
                      className="team-tag citizens"
                      style={{ fontSize: 12, padding: '5px 10px' }}
                    >
                      داخل الغرفة
                    </span>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="btn btn-primary"
                        style={{ minHeight: 34, paddingInline: 12, fontSize: 12.5 }}
                        disabled={cooldown > 0 || isSending}
                        onClick={() => void handleSendPushInvite(person.id, person.name)}
                      >
                        {isSending ? 'جاري…' : cooldown > 0 ? `${cooldown} ث` : 'دعوة'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        style={{ minHeight: 34, paddingInline: 10, fontSize: 12 }}
                        onClick={() => openWhatsAppInvite(person.name)}
                      >
                        واتساب
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <button
        type="button"
        className="btn btn-secondary btn-full"
        onClick={() => openWhatsAppInvite()}
      >
        <ShareIcon size={16} />
        <span>مشاركة رابط الدخول السريع عبر واتساب</span>
      </button>
    </ModalPortal>
  );
};

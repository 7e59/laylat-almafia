import React, { useEffect, useRef, useState } from 'react';
import { isMafiaTeam } from '../../engine/roles';
import type { RoleId } from '../../engine/types';
import type {
  ChatChannel,
  DefenseTimerState,
  NightRoleStepId,
  RoomChatMessage,
  RoomPlayMode,
  RoomStage,
} from '../../network/roomProtocol';
import { canPlayerSendChat } from '../../services/roomComms';
import { CloseIcon } from '../icons/Icons';

/**
 * Counts unread messages excluding any message sent by the current player.
 */
export function countUnreadChatMessages(
  messages: RoomChatMessage[],
  myPlayerId: string,
  seenIds: ReadonlySet<string>
): number {
  let count = 0;
  for (const m of messages) {
    if (m.senderId === myPlayerId) continue;
    if (!seenIds.has(m.id)) count += 1;
  }
  return count;
}

interface RoomChatDrawerProps {
  open: boolean;
  onClose: () => void;
  requestedChannel?: ChatChannel | null;
  playMode: RoomPlayMode;
  stage: RoomStage;
  activeNightStep: NightRoleStepId | null;
  myPlayerId: string;
  myRole?: RoleId;
  myAlive: boolean;
  mutedPlayerIdToday: string | null;
  defenseTimer: DefenseTimerState | null;
  publicChat: RoomChatMessage[];
  mafiaChat: RoomChatMessage[];
  ghostChat: RoomChatMessage[];
  onSend: (channel: ChatChannel, text: string) => void;
}

const QUICK_REPLIES: Record<ChatChannel, string[]> = {
  public: ['أشك فيه', 'بريء', 'ننتظر الدفاع'],
  mafia: ['أوافق على الهدف', 'نغيّر الهدف', 'انتبهوا من المحقق'],
  ghost: ['كنت متأكداً!', 'بانتظار الفجر'],
};

export const RoomChatDrawer: React.FC<RoomChatDrawerProps> = ({
  open,
  onClose,
  requestedChannel,
  playMode,
  stage,
  activeNightStep,
  myPlayerId,
  myRole,
  myAlive,
  mutedPlayerIdToday,
  defenseTimer,
  publicChat,
  mafiaChat,
  ghostChat,
  onSend,
}) => {
  const [draft, setDraft] = useState('');
  const [vpHeight, setVpHeight] = useState<number | null>(null);
  const [vpOffsetTop, setVpOffsetTop] = useState(0);
  const listEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const canSeeMafiaTab =
    playMode === 'remote' &&
    myAlive &&
    Boolean(myRole && isMafiaTeam(myRole)) &&
    stage === 'night' &&
    activeNightStep === 'mafia';

  const canSeeGhostTab = !myAlive;
  const canSeePublicTab =
    playMode === 'remote' &&
    (stage === 'lobby' ||
      stage === 'discussion' ||
      stage === 'voting' ||
      stage === 'night_result' ||
      stage === 'vote_result' ||
      stage === 'game_over' ||
      !myAlive);

  const availableChannels: ChatChannel[] = [];
  if (canSeeMafiaTab) availableChannels.push('mafia');
  if (canSeePublicTab) availableChannels.push('public');
  if (canSeeGhostTab) availableChannels.push('ghost');

  const [activeChannel, setActiveChannel] = useState<ChatChannel>('public');

  // Switch to explicitly requested channel (e.g. GhostPanel -> ghost tab)
  useEffect(() => {
    if (requestedChannel && availableChannels.includes(requestedChannel)) {
      setActiveChannel(requestedChannel);
    }
  }, [requestedChannel, open]);

  // Keep active channel valid when stage/role changes
  useEffect(() => {
    if (canSeeMafiaTab && !requestedChannel) {
      setActiveChannel('mafia');
      return;
    }
    if (availableChannels.length > 0 && !availableChannels.includes(activeChannel)) {
      setActiveChannel(availableChannels[0]);
    }
  }, [canSeeMafiaTab, canSeePublicTab, canSeeGhostTab, stage, activeNightStep]);

  // Track mobile virtual keyboard via visualViewport so input NEVER hides behind keyboard
  useEffect(() => {
    if (!open || typeof window === 'undefined') return;
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () => {
      setVpHeight(vv.height);
      setVpOffsetTop(vv.offsetTop);
    };
    update();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    return () => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
    };
  }, [open]);

  const activeMessages =
    activeChannel === 'mafia'
      ? mafiaChat
      : activeChannel === 'ghost'
      ? ghostChat
      : publicChat;

  useEffect(() => {
    if (open) {
      window.setTimeout(() => {
        listEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
      }, 40);
    }
  }, [open, activeMessages.length, activeChannel]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  if (playMode !== 'remote' && !canSeeGhostTab) return null;
  if (availableChannels.length === 0) return null;

  const perm = canPlayerSendChat(activeChannel, {
    playMode,
    stage,
    activeNightStep,
    player: {
      id: myPlayerId,
      role: myRole ?? 'citizen',
      alive: myAlive,
    },
    mutedPlayerIdToday,
    defenseTimer,
  });

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const clean = draft.trim();
    if (!clean || !perm.allowed) return;
    onSend(activeChannel, clean);
    setDraft('');
  };

  const channelLabel = (ch: ChatChannel) => {
    if (ch === 'mafia') return 'شات المافيا (سري)';
    if (ch === 'ghost') return 'شات الأشباح';
    return 'الشات العام';
  };

  const containerStyle: React.CSSProperties =
    vpHeight !== null
      ? {
          position: 'fixed',
          top: vpOffsetTop,
          left: 0,
          right: 0,
          height: vpHeight,
          zIndex: 95,
          background: 'rgba(8, 8, 10, 0.72)',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'flex-end',
        }
      : {
          position: 'fixed',
          inset: 0,
          zIndex: 95,
          background: 'rgba(8, 8, 10, 0.72)',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'flex-end',
        };

  return (
    <div style={{ ...containerStyle, overscrollBehavior: 'contain' }} onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="room-chat-drawer-title"
        className="surface-card stack-sm"
        style={{
          width: '100%',
          maxWidth: 560,
          margin: '0 auto',
          maxHeight: vpHeight ? `${Math.min(Math.floor(vpHeight * 0.84), 560)}px` : '74dvh',
          borderBottomLeftRadius: 0,
          borderBottomRightRadius: 0,
          borderTop: '1px solid var(--border-strong)',
          padding: '14px 14px calc(env(safe-area-inset-bottom) + 14px)',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          background: 'var(--bg-surface)',
          overscrollBehavior: 'contain',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="row-between" style={{ gap: 8 }}>
          <span id="room-chat-drawer-title" className="heading-md" style={{ fontSize: 16 }}>
            {channelLabel(activeChannel)}
          </span>
          <button
            type="button"
            className="icon-btn"
            aria-label="إغلاق الشات"
            onClick={onClose}
          >
            <CloseIcon size={18} />
          </button>
        </div>

        {/* Channel Tabs */}
        {availableChannels.length > 1 && (
          <div className="segment-row" role="tablist" aria-label="قنوات الشات">
            {availableChannels.map((ch) => (
              <button
                key={ch}
                type="button"
                role="tab"
                aria-selected={activeChannel === ch}
                className={`segment-btn ${activeChannel === ch ? 'active' : ''}`}
                style={{ fontSize: 12.5 }}
                onClick={() => setActiveChannel(ch)}
              >
                {ch === 'mafia' ? 'المافيا' : ch === 'ghost' ? 'الأشباح' : 'العام'}
              </button>
            ))}
          </div>
        )}

        {/* Messages list */}
        <div
          role="log"
          aria-live="polite"
          className="stack-xs"
          style={{
            flex: 1,
            minHeight: 110,
            overflowY: 'auto',
            overscrollBehavior: 'contain',
            padding: '8px 4px',
            borderTop: '1px solid var(--border-subtle)',
            borderBottom: '1px solid var(--border-subtle)',
          }}
        >
          {activeMessages.length === 0 ? (
            <div
              className="text-muted"
              style={{ fontSize: 13, textAlign: 'center', paddingBlock: 24 }}
            >
              لا توجد رسائل بعد
            </div>
          ) : (
            activeMessages.map((m) => {
              const isMine = m.senderId === myPlayerId;
              return (
                <div
                  key={m.id}
                  style={{
                    alignSelf: isMine ? 'flex-start' : 'flex-end',
                    maxWidth: '86%',
                    padding: '8px 11px',
                    borderRadius: 10,
                    background: isMine
                      ? 'var(--bg-elevated)'
                      : 'rgba(255,255,255,0.03)',
                    border: `1px solid ${
                      activeChannel === 'mafia'
                        ? 'rgba(181, 43, 52, 0.35)'
                        : 'var(--border-subtle)'
                    }`,
                  }}
                >
                  <div
                    style={{
                      fontSize: 11.5,
                      fontWeight: 600,
                      color:
                        activeChannel === 'mafia'
                          ? '#f08a8a'
                          : 'var(--brass)',
                      marginBottom: 2,
                    }}
                  >
                    {m.senderName}
                  </div>
                  <div style={{ fontSize: 13.5, lineHeight: 1.5, wordBreak: 'break-word' }}>
                    {m.text}
                  </div>
                </div>
              );
            })
          )}
          <div ref={listEndRef} />
        </div>

        {/* Quick replies + Input or Lock Banner */}
        {perm.allowed ? (
          <div className="stack-xs" style={{ gap: 8 }}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {QUICK_REPLIES[activeChannel].map((qr) => (
                <button
                  key={qr}
                  type="button"
                  className="btn btn-secondary"
                  style={{
                    minHeight: 38,
                    paddingInline: 12,
                    fontSize: 12.5,
                    borderRadius: 999,
                  }}
                  onClick={() => onSend(activeChannel, qr)}
                >
                  {qr}
                </button>
              ))}
            </div>
            <form onSubmit={handleSubmit} className="row-center" style={{ gap: 8 }}>
              <input
                ref={inputRef}
                type="text"
                name="chatMessage"
                aria-label="رسالة الشات"
                autoComplete="off"
                className="text-input"
                value={draft}
                maxLength={140}
                placeholder="اكتب رسالتك…"
                onFocus={() => {
                  window.setTimeout(() => {
                    inputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                  }, 180);
                }}
                onChange={(e) => setDraft(e.target.value)}
                style={{
                  flex: 1,
                  height: 44,
                  minHeight: 44,
                  fontSize: 13.5,
                  background: 'var(--bg-elevated)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-subtle)',
                }}
              />
              <button
                type="submit"
                className="btn btn-primary"
                disabled={!draft.trim()}
                style={{ minHeight: 40, paddingInline: 16, fontSize: 13 }}
              >
                إرسال
              </button>
            </form>
          </div>
        ) : (
          <div
            style={{
              padding: '10px 12px',
              borderRadius: 8,
              background: 'var(--bg-elevated)',
              border: '1px solid var(--border-subtle)',
              fontSize: 12.5,
              color: 'var(--text-secondary)',
              textAlign: 'center',
            }}
          >
            {perm.reason || 'الشات مقفل حالياً'}
          </div>
        )}
      </div>
    </div>
  );
};

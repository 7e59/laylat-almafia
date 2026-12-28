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

interface RoomChatDrawerProps {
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
  ghost: ['كنت متأكداً!', 'التصويت ساخن', 'بانتظار الفجر'],
};

export const RoomChatDrawer: React.FC<RoomChatDrawerProps> = ({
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
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [seenCount, setSeenCount] = useState(0);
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

  // Keep active channel valid when stage/role changes
  useEffect(() => {
    if (canSeeMafiaTab) {
      setActiveChannel('mafia');
      return;
    }
    if (availableChannels.length > 0 && !availableChannels.includes(activeChannel)) {
      setActiveChannel(availableChannels[0]);
    }
  }, [canSeeMafiaTab, canSeePublicTab, canSeeGhostTab, stage, activeNightStep]);

  const totalVisibleMessages =
    (canSeePublicTab ? publicChat.length : 0) +
    (canSeeMafiaTab ? mafiaChat.length : 0) +
    (canSeeGhostTab ? ghostChat.length : 0);

  useEffect(() => {
    if (open) {
      setSeenCount(totalVisibleMessages);
      window.setTimeout(() => {
        listEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
      }, 40);
    }
  }, [open, totalVisibleMessages, activeChannel]);

  if (playMode !== 'remote' && !canSeeGhostTab) return null;
  if (availableChannels.length === 0) return null;

  const unreadCount = open ? 0 : Math.max(0, totalVisibleMessages - seenCount);

  const activeMessages =
    activeChannel === 'mafia'
      ? mafiaChat
      : activeChannel === 'ghost'
      ? ghostChat
      : publicChat;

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

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="فتح الشات"
          style={{
            position: 'fixed',
            bottom: 'max(86px, calc(env(safe-area-inset-bottom) + 76px))',
            left: 16,
            zIndex: 70,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            minHeight: 42,
            paddingInline: 14,
            borderRadius: 999,
            background: 'var(--bg-surface)',
            color: 'var(--text-primary)',
            border: `1px solid ${canSeeMafiaTab ? 'var(--crimson)' : 'var(--border-strong)'}`,
            boxShadow: '0 8px 24px rgba(0,0,0,0.45)',
            fontSize: 13,
            fontWeight: 600,
          }}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
          </svg>
          <span>{canSeeMafiaTab ? 'شات المافيا' : 'الشات'}</span>
          {unreadCount > 0 && (
            <span
              className="tabular"
              style={{
                minWidth: 20,
                height: 20,
                paddingInline: 6,
                borderRadius: 999,
                background: 'var(--crimson)',
                color: '#fff',
                fontSize: 11,
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </button>
      )}

      {open && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 95,
            background: 'rgba(8, 8, 10, 0.72)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'flex-end',
          }}
          onClick={() => setOpen(false)}
        >
          <div
            className="surface-card stack-sm"
            style={{
              width: '100%',
              maxWidth: 560,
              margin: '0 auto',
              maxHeight: '72dvh',
              borderBottomLeftRadius: 0,
              borderBottomRightRadius: 0,
              borderTop: '1px solid var(--border-strong)',
              padding: '14px 14px calc(env(safe-area-inset-bottom) + 14px)',
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
              background: 'var(--bg-surface)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="row-between" style={{ gap: 8 }}>
              <span className="heading-md" style={{ fontSize: 16 }}>
                {channelLabel(activeChannel)}
              </span>
              <button
                type="button"
                className="icon-btn"
                aria-label="إغلاق الشات"
                onClick={() => setOpen(false)}
              >
                <CloseIcon size={18} />
              </button>
            </div>

            {/* Channel Tabs */}
            {availableChannels.length > 1 && (
              <div className="segment-row">
                {availableChannels.map((ch) => (
                  <button
                    key={ch}
                    type="button"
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
              className="stack-xs"
              style={{
                flex: 1,
                minHeight: 160,
                maxHeight: '38dvh',
                overflowY: 'auto',
                padding: '8px 4px',
                borderTop: '1px solid var(--border-subtle)',
                borderBottom: '1px solid var(--border-subtle)',
              }}
            >
              {activeMessages.length === 0 ? (
                <div
                  className="text-muted"
                  style={{ fontSize: 13, textAlign: 'center', paddingBlock: 28 }}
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
                              ? 'var(--crimson-soft)'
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
                        minHeight: 30,
                        paddingInline: 10,
                        fontSize: 12,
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
                    className="input"
                    value={draft}
                    maxLength={140}
                    placeholder="اكتب رسالتك…"
                    onFocus={() => {
                      window.setTimeout(() => {
                        inputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                      }, 180);
                    }}
                    onChange={(e) => setDraft(e.target.value)}
                    style={{ flex: 1, minHeight: 40, fontSize: 13.5 }}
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
      )}
    </>
  );
};

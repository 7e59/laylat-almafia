import React, { useState } from 'react';
import { ROLES } from '../../engine/roles';
import type {
  DeadChatMessage,
  GhostRoleEntry,
  PublicPlayerView,
} from '../../network/roomProtocol';
import { CheckIcon, EyeIcon, RoleCrest } from '../icons/Icons';

interface GhostPanelProps {
  players: PublicPlayerView[];
  myPlayerId: string;
  ghostRevealEnabled: boolean;
  revealedRoles: GhostRoleEntry[] | null;
  liveFeed: string[];
  deadChat: DeadChatMessage[];
  myGuessIds: string[];
  onSaveGuess: (ids: string[]) => void;
  onUnlockReveal: () => void;
  onSendDeadChat: (text: string) => void;
  onOpenUnifiedGhostChat?: () => void;
  ghostChatCount?: number;
}

export const GhostPanel: React.FC<GhostPanelProps> = ({
  players,
  myPlayerId,
  ghostRevealEnabled,
  revealedRoles,
  liveFeed,
  deadChat,
  myGuessIds,
  onSaveGuess,
  onUnlockReveal,
  onSendDeadChat,
  onOpenUnifiedGhostChat,
  ghostChatCount = 0,
}) => {
  const [privacyCover, setPrivacyCover] = useState(false);
  const [pickedGuess, setPickedGuess] = useState<string[]>(myGuessIds);
  const [hasCompletedGuessStep, setHasCompletedGuessStep] = useState(
    revealedRoles !== null
  );
  const [chatInput, setChatInput] = useState('');
  const [activeTab, setActiveTab] = useState<'roles' | 'feed' | 'chat'>('roles');

  if (privacyCover) {
    return (
      <div
        className="surface-card stack-md"
        style={{
          marginBlock: 'auto',
          textAlign: 'center',
          alignItems: 'center',
          padding: 32,
        }}
      >
        <div className="role-crest-box" style={{ width: 64, height: 64 }}>
          <EyeIcon size={28} />
        </div>
        <h2 className="heading-lg">الشاشة مخفية للخصوصية</h2>
        <p className="text-secondary" style={{ margin: 0 }}>
          اضغط أدناه للعودة إلى وضع الشبح عندما لا ينظر أحد
        </p>
        <button
          type="button"
          className="btn btn-primary btn-full"
          onClick={() => setPrivacyCover(false)}
        >
          إظهار شاشة الشبح
        </button>
      </div>
    );
  }

  return (
    <div className="stack-md">
      {/* Privacy Warning Header */}
      <div className="surface-card accent-tint row-between" style={{ padding: '10px 14px' }}>
        <div className="stack-xs" style={{ gap: 2 }}>
          <span style={{ fontWeight: 600, fontSize: 14, color: '#f08a8a' }}>
            وضع الشبح — لا تُرِ شاشتك للأحياء
          </span>
          <span className="text-muted">أنت تتابع الجولة من عالم الأشباح</span>
        </div>
        <button
          type="button"
          className="btn btn-secondary"
          style={{ minHeight: 36, paddingInline: 12, fontSize: 12 }}
          onClick={() => setPrivacyCover(true)}
        >
          <EyeIcon size={15} />
          <span>إخفاء</span>
        </button>
      </div>

      {/* Step A: Fun Guess before Reveal (No Points!) */}
      {!hasCompletedGuessStep ? (
        <div className="surface-card stack-sm">
          <h2 className="heading-lg" style={{ fontSize: 18 }}>
            سجّل توقعك قبل كشف الحقيقة
          </h2>
          <p className="text-secondary" style={{ margin: 0, fontSize: 14 }}>
            اختر من تعتقد أنهم المافيا أو القاتل المتسلسل (للتسلية فقط — ستظهر نتيجة توقعك في النهاية)
          </p>

          <div className="stack-xs">
            {players
              .filter((p) => p.id !== myPlayerId)
              .map((p) => {
                const selected = pickedGuess.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    className={`player-row selectable ${selected ? 'selected' : ''}`}
                    style={{ minHeight: 44 }}
                    onClick={() =>
                      setPickedGuess((prev) =>
                        prev.includes(p.id)
                          ? prev.filter((x) => x !== p.id)
                          : [...prev, p.id]
                      )
                    }
                  >
                    <span className="player-name" style={{ fontSize: 14 }}>
                      <bdi>{p.name}</bdi>
                    </span>
                    {selected && <CheckIcon size={16} />}
                  </button>
                );
              })}
          </div>

          <div className="stack-xs">
            <button
              type="button"
              className="btn btn-primary btn-full"
              disabled={pickedGuess.length === 0}
              onClick={() => {
                onSaveGuess(pickedGuess);
                setHasCompletedGuessStep(true);
                if (ghostRevealEnabled) onUnlockReveal();
              }}
            >
              تأكيد توقعي وكشف الحقيقة
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-full"
              style={{ minHeight: 40, fontSize: 13 }}
              onClick={() => {
                setHasCompletedGuessStep(true);
                if (ghostRevealEnabled) onUnlockReveal();
              }}
            >
              تخطي وكشف الكل فوراً
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Tabs: Roles / Live Feed / Dead Chat */}
          <div className="segment-row">
            <button
              type="button"
              className={`segment-btn ${activeTab === 'roles' ? 'active' : ''}`}
              style={{ fontSize: 13 }}
              onClick={() => setActiveTab('roles')}
            >
              الأدوار
            </button>
            <button
              type="button"
              className={`segment-btn ${activeTab === 'feed' ? 'active' : ''}`}
              style={{ fontSize: 13 }}
              onClick={() => setActiveTab('feed')}
            >
              بث الليل ({liveFeed.length})
            </button>
            {!onOpenUnifiedGhostChat && (
              <button
                type="button"
                className={`segment-btn ${activeTab === 'chat' ? 'active' : ''}`}
                style={{ fontSize: 13 }}
                onClick={() => setActiveTab('chat')}
              >
                شات الموتى ({deadChat.length})
              </button>
            )}
          </div>

          {onOpenUnifiedGhostChat && (
            <button
              type="button"
              className="btn btn-secondary btn-full"
              style={{ minHeight: 38, fontSize: 13 }}
              onClick={onOpenUnifiedGhostChat}
            >
              فتح شات الأشباح ({ghostChatCount})
            </button>
          )}

          {activeTab === 'roles' && (
            <div className="stack-xs">
              {!ghostRevealEnabled ? (
                <div className="surface-card" style={{ textAlign: 'center' }}>
                  <span className="text-secondary">
                    المضيف أوقف كشف الأدوار للأشباح في هذه الغرفة
                  </span>
                </div>
              ) : !revealedRoles ? (
                <button
                  type="button"
                  className="btn btn-secondary btn-full"
                  onClick={onUnlockReveal}
                >
                  تحميل أدوار اللاعبين
                </button>
              ) : (
                revealedRoles.map((r) => {
                  const def = ROLES[r.role];
                  return (
                    <div
                      key={r.id}
                      className={`player-row ${r.alive ? '' : 'dead'}`}
                      style={{ minHeight: 46 }}
                    >
                      <div className="player-row-start">
                        <div className="role-crest-box" style={{ width: 32, height: 32 }}>
                          <RoleCrest role={r.role} size={16} />
                        </div>
                        <span className="player-name" style={{ fontSize: 14 }}>
                          <bdi>{r.name}</bdi>
                        </span>
                      </div>
                      <span className={`team-tag ${def.team}`}>{def.name}</span>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {activeTab === 'feed' && (
            <div className="surface-card stack-xs" style={{ maxHeight: 260, overflowY: 'auto' }}>
              {liveFeed.length === 0 ? (
                <span className="text-muted" style={{ textAlign: 'center' }}>
                  ستظهر هنا تحركات الليل والنهار لحظة بلحظة…
                </span>
              ) : (
                liveFeed.map((item, idx) => (
                  <div
                    key={idx}
                    className="text-secondary"
                    style={{
                      fontSize: 13,
                      paddingBottom: 6,
                      borderBottom: '1px solid var(--border-subtle)',
                    }}
                  >
                    • {item}
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'chat' && (
            <div className="surface-card stack-sm">
              <div className="stack-xs" style={{ maxHeight: 210, overflowY: 'auto' }}>
                {deadChat.length === 0 ? (
                  <span className="text-muted" style={{ textAlign: 'center' }}>
                    شات خاص بالموتى فقط — لا يراه الأحياء
                  </span>
                ) : (
                  deadChat.map((m) => (
                    <div
                      key={m.id}
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        borderRadius: 10,
                        padding: '8px 12px',
                        fontSize: 14,
                      }}
                    >
                      <span style={{ color: 'var(--brass)', fontWeight: 600 }}>
                        <bdi>{m.senderName}</bdi>:{' '}
                      </span>
                      <span>
                        <bdi>{m.text}</bdi>
                      </span>
                    </div>
                  ))
                )}
              </div>
              <div className="player-input-row">
                <input
                  type="text"
                  className="text-input"
                  style={{ height: 42 }}
                  maxLength={120}
                  value={chatInput}
                  placeholder="اكتب رسالة للأشباح…"
                  onChange={(e) => setChatInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && chatInput.trim()) {
                      onSendDeadChat(chatInput.trim());
                      setChatInput('');
                    }
                  }}
                />
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ minHeight: 42, paddingInline: 14, fontSize: 13 }}
                  disabled={!chatInput.trim()}
                  onClick={() => {
                    if (!chatInput.trim()) return;
                    onSendDeadChat(chatInput.trim());
                    setChatInput('');
                  }}
                >
                  إرسال
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};

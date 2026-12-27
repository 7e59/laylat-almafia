import React from 'react';
import { APP_CONFIG } from '../../config/app';
import type { RoomPublicSnapshot } from '../../network/roomProtocol';
import { ClockIcon, CloseIcon, MoonIcon, SkullIcon, SunIcon, TrophyIcon } from '../icons/Icons';

interface TvDisplayViewProps {
  snapshot: RoomPublicSnapshot;
  qrDataUrl: string | null;
  nowTs: number;
  onCloseTvMode: () => void;
}

function formatMs(ms: number): string {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * Host Display / TV Mode — STRICTLY PUBLIC INFORMATION ONLY.
 * Never renders living players' secret roles or live night actions.
 */
export const TvDisplayView: React.FC<TvDisplayViewProps> = ({
  snapshot,
  qrDataUrl,
  nowTs,
  onCloseTvMode,
}) => {
  const stageLabel: Record<RoomPublicSnapshot['stage'], string> = {
    lobby: 'بانتظار انضمام اللاعبين',
    role_reveal: 'توزيع الأدوار السرية',
    night: `مرحلة الليل — الجولة ${snapshot.round}`,
    night_result: `نتائج الليلة — الجولة ${snapshot.round}`,
    discussion: `مرحلة النقاش — الجولة ${snapshot.round}`,
    voting: `مرحلة التصويت — الجولة ${snapshot.round}`,
    vote_result: `نتيجة التصويت — الجولة ${snapshot.round}`,
    hunter_revenge: 'انتقام الصياد',
    game_over: 'نهاية اللعبة',
  };

  const activeTimerMs = snapshot.defenseTimer
    ? snapshot.defenseTimer.endsAt - nowTs
    : snapshot.stage === 'discussion' && snapshot.discussionEndsAt
    ? snapshot.discussionEndsAt - nowTs
    : null;

  const revealedWills = snapshot.players.filter(
    (p) => !p.alive && p.revealedLastWill
  );

  return (
    <div className="tv-overlay">
      <div className="tv-header">
        <div className="row-center" style={{ gap: 14 }}>
          <span className="heading-lg" style={{ color: 'var(--brass)' }}>
            {APP_CONFIG.name}
          </span>
          <span className="phase-badge">
            {snapshot.stage === 'night' ? <MoonIcon size={16} /> : <SunIcon size={16} />}
            <span>{stageLabel[snapshot.stage]}</span>
          </span>
        </div>

        <div className="row-center" style={{ gap: 12 }}>
          <span className="text-secondary tabular" style={{ fontSize: 18 }}>
            رمز الغرفة: <strong style={{ color: 'var(--text-primary)' }} dir="ltr">{snapshot.roomCode}</strong>
          </span>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ minHeight: 40, paddingInline: 14, fontSize: 14 }}
            onClick={onCloseTvMode}
          >
            <CloseIcon size={16} />
            <span>إغلاق شاشة العرض</span>
          </button>
        </div>
      </div>

      <div className="tv-body">
        {/* Main center status / QR / Timer / Announcements */}
        <div className="tv-main">
          {snapshot.stage === 'lobby' && qrDataUrl && (
            <div className="surface-card brass-tint stack-md" style={{ alignItems: 'center', padding: 28 }}>
              <div style={{ backgroundColor: '#ffffff', padding: 14, borderRadius: 16 }}>
                <img
                  src={qrDataUrl}
                  alt="رمز QR للغرفة"
                  style={{ width: 220, height: 220, display: 'block' }}
                />
              </div>
              <div className="heading-xl tabular" dir="ltr" style={{ fontSize: 44 }}>
                {snapshot.roomCode}
              </div>
              <span className="text-secondary" style={{ fontSize: 18 }}>
                امسح الرمز للانضمام من الأندرويد أو الآيفون
              </span>
            </div>
          )}

          {snapshot.stage === 'night' && (
            <div className="surface-card stack-md" style={{ textAlign: 'center', padding: 36 }}>
              <div style={{ color: 'var(--brass)', marginInline: 'auto' }}>
                <MoonIcon size={44} />
              </div>
              <h2 className="heading-xl" style={{ fontSize: 32 }}>
                المدينة نائمة الآن
              </h2>
              <p className="text-secondary" style={{ fontSize: 20, margin: 0 }}>
                {snapshot.narratorCaption || 'أغمضوا أعينكم جميعاً'}
              </p>
            </div>
          )}

          {snapshot.defenseTimer && activeTimerMs !== null && activeTimerMs > 0 && (
            <div className="surface-card accent-tint stack-xs" style={{ textAlign: 'center', padding: 24 }}>
              <span style={{ color: '#f08a8a', fontWeight: 600, fontSize: 18 }}>
                وقت الدفاع: <bdi>{snapshot.defenseTimer.playerName}</bdi>
              </span>
              <div className="heading-xl tabular" dir="ltr" style={{ fontSize: 52 }}>
                {formatMs(activeTimerMs)}
              </div>
            </div>
          )}

          {!snapshot.defenseTimer && snapshot.stage === 'discussion' && activeTimerMs !== null && (
            <div className="surface-card stack-xs" style={{ textAlign: 'center', padding: 24 }}>
              <div className="row-center" style={{ justifyContent: 'center', gap: 12 }}>
                <ClockIcon size={28} />
                <span className="heading-xl tabular" dir="ltr" style={{ fontSize: 52 }}>
                  {formatMs(activeTimerMs)}
                </span>
              </div>
              <span className="text-secondary" style={{ fontSize: 18 }}>
                وقت النقاش النهاري
              </span>
            </div>
          )}

          {snapshot.activeChaosEvent && (
            <div className="surface-card brass-tint" style={{ padding: 20, textAlign: 'center' }}>
              <div style={{ fontWeight: 600, fontSize: 20, color: 'var(--brass)' }}>
                حدث عشوائي: {snapshot.activeChaosEvent.title}
              </div>
              <div className="text-secondary" style={{ fontSize: 16 }}>
                {snapshot.activeChaosEvent.description}
              </div>
            </div>
          )}

          {snapshot.stage === 'night_result' && snapshot.lastNightOutcome && (
            <div className="surface-card accent-tint stack-sm" style={{ textAlign: 'center', padding: 28 }}>
              <h2 className="heading-xl" style={{ fontSize: 30 }}>
                إعلان الصباح
              </h2>
              {snapshot.lastNightOutcome.summaryLines.map((line, i) => (
                <div key={i} style={{ fontSize: 22, fontWeight: 600 }}>
                  {line}
                </div>
              ))}
            </div>
          )}

          {snapshot.stage === 'game_over' && snapshot.winner && (
            <div className="surface-card brass-tint stack-sm" style={{ textAlign: 'center', alignItems: 'center', padding: 32 }}>
              <TrophyIcon size={44} />
              <h2 className="heading-xl" style={{ fontSize: 38 }}>
                {snapshot.winner.title}
              </h2>
              <p className="text-secondary" style={{ fontSize: 20, margin: 0 }}>
                {snapshot.winner.reason}
              </p>
            </div>
          )}

          {revealedWills.length > 0 && (
            <div className="surface-card stack-xs" style={{ padding: 18 }}>
              <span className="section-label" style={{ color: 'var(--brass)' }}>
                الوصايا الأخيرة المكشوفة
              </span>
              {revealedWills.map((p) => (
                <div key={p.id} style={{ fontSize: 16 }}>
                  <strong><bdi>{p.name}</bdi>:</strong> «{p.revealedLastWill}»
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Public Players Grid (Alive / Dead / Muted ONLY) */}
        <div className="tv-players">
          <h3 className="section-label" style={{ fontSize: 18, marginBottom: 12 }}>
            اللاعبون ({snapshot.players.length})
          </h3>
          <div className="tv-players-grid">
            {snapshot.players.map((p) => {
              const isMuted = snapshot.mutedPlayerIdToday === p.id && p.alive;
              return (
                <div
                  key={p.id}
                  className={`player-row ${p.alive ? '' : 'dead'}`}
                  style={{ minHeight: 56, paddingInline: 14 }}
                >
                  <div className="player-row-start">
                    <span className="seat-badge">{p.seatNumber}</span>
                    <span className="player-name" style={{ fontSize: 18 }}>
                      <bdi>{p.name}</bdi>
                    </span>
                  </div>
                  <div className="row-center">
                    {isMuted && (
                      <span className="team-tag neutral">مُخرَس</span>
                    )}
                    {!p.alive && <SkullIcon size={18} />}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

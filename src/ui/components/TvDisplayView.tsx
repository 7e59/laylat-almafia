import React, { useEffect, useState } from 'react';
import { unlockNarratorAudio } from '../../audio/narrator';
import { APP_CONFIG } from '../../config/app';
import { ROLES } from '../../engine/roles';
import type { PublicTvState, RoomPublicSnapshot } from '../../network/roomProtocol';
import { buildPublicTvState } from '../../services/roomComms';
import { releaseScreenWakeLock, requestScreenWakeLock } from '../../utils/wakeLock';
import {
  ClockIcon,
  CloseIcon,
  MoonIcon,
  RoleCrest,
  SkullIcon,
  SunIcon,
  SunriseIcon,
  TrophyIcon,
  VolumeOffIcon,
  VolumeOnIcon,
} from '../icons/Icons';

interface TvDisplayViewProps {
  tvState?: PublicTvState;
  snapshot?: RoomPublicSnapshot;
  qrDataUrl: string | null;
  nowTs: number;
  isStandaloneTv?: boolean;
  tvMuted?: boolean;
  onToggleTvMute?: () => void;
  connectionLost?: boolean;
  onCloseTvMode: () => void;
}

function formatMs(ms: number): string {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * Dedicated 16:9 Cinema TV / Projector Display — STRICTLY PUBLIC INFORMATION ONLY.
 * Never receives or renders living players' secret roles, live night targets, or private chats.
 */
export const TvDisplayView: React.FC<TvDisplayViewProps> = ({
  tvState,
  snapshot,
  qrDataUrl,
  nowTs,
  isStandaloneTv = false,
  tvMuted = false,
  onToggleTvMute,
  connectionLost = false,
  onCloseTvMode,
}) => {
  const [activated, setActivated] = useState(!isStandaloneTv);

  useEffect(() => {
    if (!activated) return;
    void requestScreenWakeLock();
    return () => {
      void releaseScreenWakeLock();
    };
  }, [activated]);

  const state: PublicTvState | null = tvState
    ? tvState
    : snapshot
    ? buildPublicTvState({
        snapshot,
        joinUrl: `https://7e59.github.io/laylat-almafia/?room=${snapshot.roomCode}`,
      })
    : null;

  if (!state) return null;

  const handleActivateTv = async () => {
    unlockNarratorAudio();
    void requestScreenWakeLock();
    try {
      if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // ignore if fullscreen is blocked by browser
    }
    setActivated(true);
  };

  const stageLabel: Record<PublicTvState['stage'], string> = {
    lobby: 'بانتظار انضمام اللاعبين',
    role_reveal: 'توزيع الأدوار السرية',
    night: `الليلة ${state.round}`,
    dawn: `تقرير الفجر • الليلة ${state.round}`,
    discussion: `النقاش النهاري • اليوم ${state.round}`,
    voting: `التصويت السري • اليوم ${state.round}`,
    defense: `وقت الدفاع • اليوم ${state.round}`,
    vote_result: `نتيجة التصويت • اليوم ${state.round}`,
    hunter_revenge: 'انتقام الصياد',
    gameover: 'نهاية اللعبة',
  };

  const activeTimerMs = state.defenseTimer
    ? state.defenseTimer.endsAt - nowTs
    : state.stage === 'discussion' && state.discussionEndsAt
    ? state.discussionEndsAt - nowTs
    : null;

  const isNight = state.stage === 'night';
  const isDefense = state.stage === 'defense' && state.defenseTimer;
  const isGameOver = state.stage === 'gameover';

  return (
    <div
      className="tv-overlay"
      style={
        isNight
          ? { backgroundColor: '#050507', transition: 'background-color 0.4s ease' }
          : undefined
      }
    >
      {/* 1-tap activation overlay for standalone TV (unlocks audio + fullscreen + wake lock) */}
      {!activated && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 130,
            background: 'rgba(6, 6, 8, 0.94)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 18,
            padding: 24,
            textAlign: 'center',
          }}
        >
          <span className="heading-xl" style={{ color: 'var(--brass)', fontSize: 34 }}>
            {APP_CONFIG.name} — شاشة العرض
          </span>
          <p className="text-secondary" style={{ maxWidth: 460, fontSize: 18, margin: 0 }}>
            متصلة بالغرفة <strong dir="ltr">{state.roomCode}</strong>. اضغط أدناه لتشغيل صوت الراوي على سماعات الشاشة وملء الشاشة بالكامل.
          </p>
          <button
            type="button"
            className="btn btn-primary"
            style={{ minHeight: 54, paddingInline: 32, fontSize: 18 }}
            onClick={() => void handleActivateTv()}
          >
            تفعيل الصوت وملء الشاشة
          </button>
        </div>
      )}

      {/* Top Cinema Header */}
      <div className="tv-header" style={isNight ? { opacity: 0.72 } : undefined}>
        <div className="row-center" style={{ gap: 14 }}>
          <span className="heading-lg" style={{ color: 'var(--brass)' }}>
            {APP_CONFIG.name}
          </span>
          <span className={`phase-badge ${isNight ? 'night' : ''}`}>
            {isNight ? (
              <MoonIcon size={16} />
            ) : state.stage === 'dawn' ? (
              <SunriseIcon size={16} />
            ) : (
              <SunIcon size={16} />
            )}
            <span>{stageLabel[state.stage]}</span>
          </span>
          {connectionLost && (
            <span className="team-tag mafia" style={{ fontSize: 12 }}>
              جاري إعادة الاتصال…
            </span>
          )}
        </div>

        <div className="row-center" style={{ gap: 10 }}>
          <span className="text-secondary tabular" style={{ fontSize: 18 }}>
            الغرفة:{' '}
            <strong style={{ color: 'var(--text-primary)' }} dir="ltr">
              {state.roomCode}
            </strong>
          </span>
          {isStandaloneTv && onToggleTvMute && (
            <button
              type="button"
              className="icon-btn"
              onClick={onToggleTvMute}
              aria-label={tvMuted ? 'تشغيل صوت الراوي' : 'كتم صوت الراوي'}
              title={tvMuted ? 'تشغيل الصوت' : 'كتم الصوت'}
            >
              {tvMuted ? <VolumeOffIcon size={18} /> : <VolumeOnIcon size={18} />}
            </button>
          )}
          <button
            type="button"
            className="btn btn-secondary"
            style={{ minHeight: 38, paddingInline: 12, fontSize: 13 }}
            onClick={onCloseTvMode}
          >
            <CloseIcon size={15} />
            <span>خروج</span>
          </button>
        </div>
      </div>

      {/* Ultra-Dark Calm Night Scene (low glare for closed-eye players) */}
      {isNight ? (
        <div
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            textAlign: 'center',
            gap: 18,
            padding: 24,
          }}
        >
          <div style={{ color: 'var(--brass)', opacity: 0.78 }}>
            <MoonIcon size={58} />
          </div>
          <div className="text-muted tabular" style={{ fontSize: 18, letterSpacing: '0.06em' }}>
            الليلة {String(state.round).padStart(2, '0')}
          </div>
          <h2 className="heading-xl" style={{ fontSize: 38, color: 'rgba(244, 240, 232, 0.9)', margin: 0 }}>
            {state.nightLabel || 'حلّ الليل على المدينة… أغمضوا أعينكم جميعاً'}
          </h2>
          <p className="text-muted" style={{ fontSize: 16, margin: 0, opacity: 0.7 }}>
            لا أحد يفتح عينيه إلا عند سماع دوره
          </p>
        </div>
      ) : isDefense && state.defenseTimer ? (
        /* Spotlight 20s Defense Scene */
        <div
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
          }}
        >
          <div
            className="surface-card accent-tint stack-md"
            style={{
              width: 'min(92%, 680px)',
              textAlign: 'center',
              alignItems: 'center',
              padding: '40px 32px',
            }}
          >
            <span className="section-label" style={{ color: '#f08a8a', fontSize: 18 }}>
              وقت الدفاع — الصمت للجميع
            </span>
            <h1 className="heading-xl" style={{ fontSize: 48, margin: 0 }}>
              <bdi>{state.defenseTimer.playerName}</bdi>
            </h1>
            <div
              className="heading-xl tabular"
              dir="ltr"
              style={{ fontSize: 72, color: 'var(--brass)', lineHeight: 1 }}
            >
              {activeTimerMs !== null ? formatMs(activeTimerMs) : '00:00'}
            </div>
          </div>
        </div>
      ) : (
        /* Standard 2-Column 16:9 Cinema Layout (Lobby / Dawn / Discussion / Voting / GameOver) */
        <div className="tv-body">
          <div className="tv-main">
            {state.stage === 'lobby' && qrDataUrl && (
              <div className="surface-card brass-tint tv-qr-card">
                <div className="tv-qr-frame">
                  <img src={qrDataUrl} alt="رمز QR للغرفة" className="tv-qr-img" />
                </div>
                <div className="tv-room-code tabular" dir="ltr">
                  {state.roomCode}
                </div>
                <span className="tv-qr-hint text-secondary">
                  امسح الرمز للانضمام من الأندرويد أو الآيفون
                </span>
              </div>
            )}

            {state.stage === 'role_reveal' && (
              <div className="surface-card brass-tint stack-sm" style={{ textAlign: 'center', padding: 32 }}>
                <h2 className="heading-xl" style={{ fontSize: 32 }}>
                  توزيع الأدوار السرية
                </h2>
                <p className="text-secondary" style={{ fontSize: 20, margin: 0 }}>
                  كل لاعب يتفقد دوره على جواله بصمت
                </p>
                <div className="heading-lg tabular" style={{ color: 'var(--brass)', fontSize: 26 }}>
                  جاهز: {state.readyCount} من {state.players.length}
                </div>
              </div>
            )}

            {state.stage === 'dawn' && (
              <div className="stack-md" style={{ width: '100%' }}>
                <div className="surface-card accent-tint stack-sm" style={{ textAlign: 'center', padding: 30 }}>
                  <div className="dossier-masthead" style={{ justifyContent: 'center' }}>
                    <SunriseIcon size={18} />
                    <span>تقرير الفجر • الليلة {String(state.round).padStart(2, '0')}</span>
                  </div>
                  {state.dawnSummaryLines.map((line, i) => (
                    <div key={i} className="heading-lg" style={{ fontSize: 24 }}>
                      {line}
                    </div>
                  ))}
                </div>
                {state.dawnKilledWills.length > 0 && (
                  <div className="surface-card brass-tint stack-xs" style={{ padding: 20 }}>
                    <span className="section-label" style={{ color: 'var(--brass)', fontSize: 15 }}>
                      وصيتي الأخيرة
                    </span>
                    {state.dawnKilledWills.map((w, idx) => (
                      <div key={idx} style={{ fontSize: 20, lineHeight: 1.5 }}>
                        <strong><bdi>{w.name}</bdi>:</strong> «{w.will}»
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {state.stage === 'discussion' && (
              <div className="surface-card stack-xs tv-stage-card" style={{ textAlign: 'center', padding: 28 }}>
                {activeTimerMs !== null ? (
                  <div className="row-center" style={{ justifyContent: 'center', gap: 14 }}>
                    <ClockIcon size={34} />
                    <span className="heading-xl tabular tv-giant-timer" dir="ltr">
                      {formatMs(activeTimerMs)}
                    </span>
                  </div>
                ) : (
                  <h2 className="heading-xl" style={{ fontSize: 32 }}>
                    النقاش مفتوح
                  </h2>
                )}
                <span className="text-secondary" style={{ fontSize: 19 }}>
                  وقت النقاش النهاري — اليوم {state.round}
                </span>
              </div>
            )}

            {state.stage === 'voting' && (
              <div className="surface-card brass-tint stack-xs" style={{ textAlign: 'center', padding: 28 }}>
                <h2 className="heading-xl" style={{ fontSize: 32 }}>
                  التصويت السري جارٍ الآن
                </h2>
                <div className="heading-lg tabular" style={{ color: 'var(--brass)', fontSize: 26 }}>
                  صوّت {state.votedCount} من {state.players.filter((p) => p.isAlive).length}
                </div>
              </div>
            )}

            {state.stage === 'vote_result' && state.voteSummaryLine && (
              <div className="surface-card accent-tint stack-xs" style={{ textAlign: 'center', padding: 28 }}>
                <span className="section-label">نتيجة التصويت</span>
                <h2 className="heading-xl" style={{ fontSize: 30 }}>
                  {state.voteSummaryLine}
                </h2>
              </div>
            )}

            {state.stage === 'hunter_revenge' && (
              <div className="surface-card accent-tint stack-xs" style={{ textAlign: 'center', padding: 28 }}>
                <h2 className="heading-xl" style={{ fontSize: 32 }}>
                  انتقام الصياد
                </h2>
                <p className="text-secondary" style={{ fontSize: 19, margin: 0 }}>
                  الصياد يختار هدفه الأخير…
                </p>
              </div>
            )}

            {state.activeChaosEvent && !isGameOver && (
              <div className="surface-card brass-tint" style={{ padding: 18, textAlign: 'center' }}>
                <div style={{ fontWeight: 600, fontSize: 18, color: 'var(--brass)' }}>
                  حدث عشوائي: {state.activeChaosEvent.title}
                </div>
                <div className="text-secondary" style={{ fontSize: 15 }}>
                  {state.activeChaosEvent.description}
                </div>
              </div>
            )}

            {isGameOver && state.winner && (
              <div className="stack-md" style={{ width: '100%' }}>
                <div className="surface-card brass-tint stack-sm" style={{ textAlign: 'center', alignItems: 'center', padding: 28 }}>
                  <TrophyIcon size={46} />
                  <h2 className="heading-xl" style={{ fontSize: 38, margin: 0 }}>
                    {state.winner.title}
                  </h2>
                  <p className="text-secondary" style={{ fontSize: 19, margin: 0 }}>
                    {state.winner.reason}
                  </p>
                </div>
                {state.awards.length > 0 && (
                  <div className="surface-card stack-xs" style={{ padding: 16 }}>
                    <span className="section-label" style={{ color: 'var(--brass)' }}>
                      ألقاب الجولة
                    </span>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
                      {state.awards.map((a, idx) => (
                        <div
                          key={idx}
                          style={{
                            padding: '10px 12px',
                            borderRadius: 10,
                            background: 'var(--bg-elevated)',
                            border: '1px solid var(--border-subtle)',
                          }}
                        >
                          <div style={{ fontSize: 13, color: 'var(--brass)', fontWeight: 600 }}>
                            {a.title}
                          </div>
                          <div style={{ fontSize: 16, fontWeight: 700 }}>
                            <bdi>{a.playerName}</bdi>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Public Players Grid (Strict Public Data + Roles ONLY on GameOver) */}
          <div className="tv-players">
            <h3 className="section-label" style={{ fontSize: 16, marginBottom: 10, flexShrink: 0 }}>
              اللاعبون ({state.players.length})
            </h3>
            <div className="tv-players-grid">
              {state.players.map((p) => {
                const roleDef = p.revealedRole ? ROLES[p.revealedRole] : null;
                return (
                  <div
                    key={p.id}
                    className={`player-row ${p.isAlive ? '' : 'dead tv-dead-row'}`}
                    style={{ minHeight: 54, paddingInline: 14, paddingBlock: 8 }}
                  >
                    <div className="player-row-start">
                      {isGameOver && p.revealedRole ? (
                        <div className="role-crest-box" style={{ width: 32, height: 32 }}>
                          <RoleCrest role={p.revealedRole} size={16} />
                        </div>
                      ) : (
                        <span className="seat-badge" style={{ width: 32, height: 32, fontSize: 14 }}>
                          {p.seatNumber}
                        </span>
                      )}
                      <span className="player-name" style={{ fontSize: 16.5 }}>
                        <bdi>{p.name}</bdi>
                      </span>
                    </div>
                    <div className="row-center" style={{ gap: 6 }}>
                      {state.stage === 'voting' && p.isAlive && p.voteCount > 0 && (
                        <span className="team-tag mafia tabular" style={{ fontSize: 12 }}>
                          {p.voteCount} صوت
                        </span>
                      )}
                      {p.isSilenced && (
                        <span className="team-tag neutral" style={{ fontSize: 11.5 }}>
                          مُخرَس
                        </span>
                      )}
                      {roleDef && (
                        <span className={`team-tag ${roleDef.team}`} style={{ fontSize: 11.5 }}>
                          {roleDef.name}
                        </span>
                      )}
                      {!p.isAlive && !isGameOver && (
                        <span className="row-center text-muted" style={{ gap: 4, fontSize: 11.5 }}>
                          <SkullIcon size={14} />
                          <span>مُقصى</span>
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

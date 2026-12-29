import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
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
 * Dedicated 16:9 Cinema TV / Projector Display (readable from 3–4m at 100% zoom).
 * Mounted via Portal directly into document.body so it NEVER inherits narrow container max-widths.
 * STRICTLY PUBLIC INFORMATION ONLY — never renders living players' secret roles or night targets.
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

  const content = (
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
            background: 'rgba(6, 6, 8, 0.95)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 24,
            padding: 32,
            textAlign: 'center',
          }}
        >
          <span
            className="heading-xl"
            style={{ color: 'var(--brass)', fontSize: 'clamp(2.2rem, 4.2vw, 4.2rem)' }}
          >
            {APP_CONFIG.name} — شاشة العرض
          </span>
          <p
            className="text-secondary"
            style={{ maxWidth: 640, fontSize: 'clamp(1.2rem, 1.8vw, 1.85rem)', margin: 0 }}
          >
            متصلة بالغرفة <strong dir="ltr">{state.roomCode}</strong>. اضغط أدناه لتفعيل صوت الراوي على سماعات الشاشة وملء الشاشة بالكامل.
          </p>
          <button
            type="button"
            className="btn btn-primary"
            style={{
              minHeight: 62,
              paddingInline: 40,
              fontSize: 'clamp(1.15rem, 1.6vw, 1.6rem)',
            }}
            onClick={() => void handleActivateTv()}
          >
            تفعيل الصوت وملء الشاشة
          </button>
        </div>
      )}

      {/* Cinema Header */}
      <header className="tv-header" style={isNight ? { opacity: 0.72 } : undefined}>
        <div className="row-center" style={{ gap: 'clamp(12px, 1.6vw, 24px)' }}>
          <span className="tv-header-brand">{APP_CONFIG.name}</span>
          <span className={`phase-badge tv-header-badge ${isNight ? 'night' : ''}`}>
            {isNight ? (
              <MoonIcon size={20} />
            ) : state.stage === 'dawn' ? (
              <SunriseIcon size={20} />
            ) : (
              <SunIcon size={20} />
            )}
            <span>{stageLabel[state.stage]}</span>
          </span>
          {connectionLost && (
            <span className="team-tag mafia" style={{ fontSize: 'clamp(0.85rem, 1.1vw, 1.15rem)' }}>
              جاري إعادة الاتصال…
            </span>
          )}
        </div>

        <div className="row-center" style={{ gap: 'clamp(12px, 1.5vw, 22px)' }}>
          <span className="text-secondary tabular tv-header-room">
            الغرفة:{' '}
            <strong style={{ color: 'var(--text-primary)' }} dir="ltr">
              {state.roomCode}
            </strong>
          </span>
          {isStandaloneTv && onToggleTvMute && (
            <button
              type="button"
              className="icon-btn"
              style={{ width: 52, height: 52 }}
              onClick={onToggleTvMute}
              aria-label={tvMuted ? 'تشغيل صوت الراوي' : 'كتم صوت الراوي'}
              title={tvMuted ? 'تشغيل الصوت' : 'كتم الصوت'}
            >
              {tvMuted ? <VolumeOffIcon size={24} /> : <VolumeOnIcon size={24} />}
            </button>
          )}
          <button
            type="button"
            className="btn btn-secondary"
            style={{
              minHeight: 52,
              paddingInline: 22,
              fontSize: 'clamp(1.05rem, 1.35vw, 1.4rem)',
            }}
            onClick={onCloseTvMode}
          >
            <CloseIcon size={20} />
            <span>خروج</span>
          </button>
        </div>
      </header>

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
            gap: 'clamp(18px, 2.8dvh, 36px)',
            padding: 32,
          }}
        >
          <div style={{ color: 'var(--brass)', opacity: 0.78 }}>
            <MoonIcon size={82} />
          </div>
          <div
            className="text-muted tabular"
            style={{ fontSize: 'clamp(1.3rem, 2vw, 2.2rem)', letterSpacing: '0.08em' }}
          >
            الليلة {String(state.round).padStart(2, '0')}
          </div>
          <h2
            className="heading-xl"
            style={{
              fontSize: 'clamp(2.4rem, 4.4vw, 5rem)',
              color: 'rgba(244, 240, 232, 0.92)',
              margin: 0,
              lineHeight: 1.2,
            }}
          >
            {state.nightLabel || 'حلّ الليل على المدينة… أغمضوا أعينكم جميعاً'}
          </h2>
          <p
            className="text-muted"
            style={{ fontSize: 'clamp(1.1rem, 1.6vw, 1.65rem)', margin: 0, opacity: 0.72 }}
          >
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
              width: 'min(92%, 940px)',
              textAlign: 'center',
              alignItems: 'center',
              padding: 'clamp(36px, 5dvh, 64px) clamp(28px, 4vw, 56px)',
              gap: 'clamp(16px, 2.6dvh, 32px)',
            }}
          >
            <span
              className="section-label"
              style={{ color: '#f08a8a', fontSize: 'clamp(1.3rem, 2vw, 2.2rem)' }}
            >
              وقت الدفاع — الصمت للجميع
            </span>
            <h1
              className="heading-xl"
              style={{ fontSize: 'clamp(2.8rem, 5.4vw, 6rem)', margin: 0, lineHeight: 1.15 }}
            >
              <bdi>{state.defenseTimer.playerName}</bdi>
            </h1>
            <div
              className="heading-xl tabular"
              dir="ltr"
              style={{
                fontSize: 'clamp(4.8rem, 9.5vw, 10.5rem)',
                fontWeight: 900,
                color: 'var(--brass)',
                lineHeight: 1,
              }}
            >
              {activeTimerMs !== null ? formatMs(activeTimerMs) : '00:00'}
            </div>
          </div>
        </div>
      ) : (
        /* Balanced 12-Column 16:9 Cinema Layout (5 cols Right Main + 7 cols Left Players Panel) */
        <div className="tv-body">
          {/* Right 5 Columns: QR / Timer / Dawn / GameOver */}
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
              <div className="surface-card brass-tint tv-stage-card stack-md" style={{ textAlign: 'center' }}>
                <h2 className="heading-xl" style={{ fontSize: 'clamp(2rem, 3.2vw, 3.6rem)', margin: 0 }}>
                  توزيع الأدوار السرية
                </h2>
                <p className="text-secondary" style={{ fontSize: 'clamp(1.2rem, 1.8vw, 1.9rem)', margin: 0 }}>
                  كل لاعب يتفقد دوره على جواله بصمت
                </p>
                <div
                  className="heading-lg tabular"
                  style={{ color: 'var(--brass)', fontSize: 'clamp(1.8rem, 2.8vw, 3rem)' }}
                >
                  جاهز: {state.readyCount} من {state.players.length}
                </div>
              </div>
            )}

            {state.stage === 'dawn' && (
              <div className="stack-md" style={{ width: '100%' }}>
                <div className="surface-card accent-tint tv-stage-card stack-sm" style={{ textAlign: 'center' }}>
                  <div
                    className="dossier-masthead"
                    style={{ justifyContent: 'center', fontSize: 'clamp(1rem, 1.4vw, 1.5rem)' }}
                  >
                    <SunriseIcon size={22} />
                    <span>تقرير الفجر • الليلة {String(state.round).padStart(2, '0')}</span>
                  </div>
                  {state.dawnSummaryLines.map((line, i) => (
                    <div
                      key={i}
                      className="heading-lg"
                      style={{ fontSize: 'clamp(1.5rem, 2.4vw, 2.7rem)', lineHeight: 1.35 }}
                    >
                      {line}
                    </div>
                  ))}
                </div>
                {state.dawnKilledWills.length > 0 && (
                  <div className="surface-card brass-tint stack-xs" style={{ padding: 'clamp(18px, 2.2dvh, 28px)' }}>
                    <span
                      className="section-label"
                      style={{ color: 'var(--brass)', fontSize: 'clamp(1rem, 1.4vw, 1.45rem)' }}
                    >
                      وصيتي الأخيرة
                    </span>
                    {state.dawnKilledWills.map((w, idx) => (
                      <div key={idx} style={{ fontSize: 'clamp(1.25rem, 1.8vw, 1.9rem)', lineHeight: 1.5 }}>
                        <strong><bdi>{w.name}</bdi>:</strong> «{w.will}»
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {state.stage === 'discussion' && (
              <div className="surface-card tv-stage-card stack-sm" style={{ textAlign: 'center' }}>
                {activeTimerMs !== null ? (
                  <div className="row-center" style={{ justifyContent: 'center', gap: 18 }}>
                    <ClockIcon size={44} />
                    <span className="heading-xl tabular tv-giant-timer" dir="ltr">
                      {formatMs(activeTimerMs)}
                    </span>
                  </div>
                ) : (
                  <h2 className="heading-xl" style={{ fontSize: 'clamp(2.2rem, 3.4vw, 3.8rem)', margin: 0 }}>
                    النقاش مفتوح
                  </h2>
                )}
                <span className="text-secondary" style={{ fontSize: 'clamp(1.2rem, 1.8vw, 1.9rem)' }}>
                  وقت النقاش النهاري — اليوم {state.round}
                </span>
              </div>
            )}

            {state.stage === 'voting' && (
              <div className="surface-card brass-tint tv-stage-card stack-sm" style={{ textAlign: 'center' }}>
                <h2 className="heading-xl" style={{ fontSize: 'clamp(2rem, 3.2vw, 3.6rem)', margin: 0 }}>
                  التصويت السري جارٍ الآن
                </h2>
                <div
                  className="heading-lg tabular"
                  style={{ color: 'var(--brass)', fontSize: 'clamp(1.8rem, 2.8vw, 3.2rem)' }}
                >
                  صوّت {state.votedCount} من {state.players.filter((p) => p.isAlive).length}
                </div>
              </div>
            )}

            {state.stage === 'vote_result' && state.voteSummaryLine && (
              <div className="surface-card accent-tint tv-stage-card stack-sm" style={{ textAlign: 'center' }}>
                <span className="section-label" style={{ fontSize: 'clamp(1rem, 1.4vw, 1.5rem)' }}>
                  نتيجة التصويت
                </span>
                <h2 className="heading-xl" style={{ fontSize: 'clamp(1.9rem, 3vw, 3.4rem)', margin: 0 }}>
                  {state.voteSummaryLine}
                </h2>
              </div>
            )}

            {state.stage === 'hunter_revenge' && (
              <div className="surface-card accent-tint tv-stage-card stack-sm" style={{ textAlign: 'center' }}>
                <h2 className="heading-xl" style={{ fontSize: 'clamp(2.2rem, 3.4vw, 3.8rem)', margin: 0 }}>
                  انتقام الصياد
                </h2>
                <p className="text-secondary" style={{ fontSize: 'clamp(1.2rem, 1.8vw, 1.9rem)', margin: 0 }}>
                  الصياد يختار هدفه الأخير…
                </p>
              </div>
            )}

            {state.activeChaosEvent && !isGameOver && (
              <div className="surface-card brass-tint" style={{ width: '100%', padding: 'clamp(16px, 2dvh, 24px)', textAlign: 'center' }}>
                <div style={{ fontWeight: 700, fontSize: 'clamp(1.2rem, 1.7vw, 1.85rem)', color: 'var(--brass)' }}>
                  حدث عشوائي: {state.activeChaosEvent.title}
                </div>
                <div className="text-secondary" style={{ fontSize: 'clamp(1rem, 1.35vw, 1.4rem)' }}>
                  {state.activeChaosEvent.description}
                </div>
              </div>
            )}

            {isGameOver && state.winner && (
              <div className="stack-md" style={{ width: '100%' }}>
                <div
                  className="surface-card brass-tint tv-stage-card stack-sm"
                  style={{ textAlign: 'center', alignItems: 'center' }}
                >
                  <TrophyIcon size={58} />
                  <h2 className="heading-xl" style={{ fontSize: 'clamp(2.4rem, 4vw, 4.6rem)', margin: 0 }}>
                    {state.winner.title}
                  </h2>
                  <p className="text-secondary" style={{ fontSize: 'clamp(1.2rem, 1.7vw, 1.85rem)', margin: 0 }}>
                    {state.winner.reason}
                  </p>
                </div>
                {state.awards.length > 0 && (
                  <div className="surface-card stack-sm" style={{ padding: 'clamp(16px, 2dvh, 24px)' }}>
                    <span className="section-label" style={{ color: 'var(--brass)', fontSize: 'clamp(1rem, 1.35vw, 1.45rem)' }}>
                      ألقاب الجولة
                    </span>
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                        gap: 12,
                      }}
                    >
                      {state.awards.map((a, idx) => (
                        <div
                          key={idx}
                          style={{
                            padding: '12px 14px',
                            borderRadius: 12,
                            background: 'var(--bg-elevated)',
                            border: '1px solid var(--border-subtle)',
                          }}
                        >
                          <div style={{ fontSize: 'clamp(0.9rem, 1.15vw, 1.2rem)', color: 'var(--brass)', fontWeight: 600 }}>
                            {a.title}
                          </div>
                          <div style={{ fontSize: 'clamp(1.15rem, 1.55vw, 1.65rem)', fontWeight: 700 }}>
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

          {/* Left 7 Columns: Framed Balanced Players Panel */}
          <section className="surface-card tv-players">
            <div className="row-between" style={{ flexShrink: 0 }}>
              <h3 className="tv-players-title" style={{ margin: 0 }}>
                {state.stage === 'lobby'
                  ? `اللاعبون المنضمون (${state.players.length})`
                  : `اللاعبون (${state.players.length})`}
              </h3>
              {state.stage === 'lobby' && (
                <span className="text-muted tabular" style={{ fontSize: 'clamp(0.95rem, 1.25vw, 1.35rem)' }}>
                  الحد الأدنى للبدء: 4 لاعبين
                </span>
              )}
            </div>

            <div className={`tv-players-grid ${state.players.length > 6 ? 'tv-grid-dense' : ''}`}>
              {state.players.map((p) => {
                const roleDef = p.revealedRole ? ROLES[p.revealedRole] : null;
                return (
                  <div
                    key={p.id}
                    className={`player-row tv-player-card ${p.isAlive ? '' : 'dead tv-dead-row'}`}
                  >
                    <div className="player-row-start" style={{ gap: 'clamp(10px, 1.1vw, 16px)' }}>
                      {isGameOver && p.revealedRole ? (
                        <div className="role-crest-box tv-player-seat">
                          <RoleCrest role={p.revealedRole} size={22} />
                        </div>
                      ) : (
                        <span className="seat-badge tv-player-seat">{p.seatNumber}</span>
                      )}
                      <div className="stack-xs" style={{ gap: 2, minWidth: 0 }}>
                        <span className="player-name tv-player-name">
                          <bdi>{p.name}</bdi>
                        </span>
                        <span
                          className="row-center text-muted"
                          style={{ gap: 6, fontSize: 'clamp(0.8rem, 1vw, 1.05rem)' }}
                        >
                          <span
                            style={{
                              width: 8,
                              height: 8,
                              borderRadius: 4,
                              backgroundColor: p.isConnected ? 'var(--success)' : 'var(--border-strong)',
                            }}
                          />
                          <span>{p.isConnected ? 'متصل' : 'يعيد الاتصال…'}</span>
                        </span>
                      </div>
                    </div>

                    <div className="row-center" style={{ gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end', flexShrink: 0 }}>
                      {state.stage === 'vote_result' && p.voteCount > 0 && (
                        <span
                          className="team-tag mafia tabular"
                          style={{ fontSize: 'clamp(0.9rem, 1.15vw, 1.25rem)', padding: '4px 10px' }}
                        >
                          {p.voteCount} صوت
                        </span>
                      )}
                      {p.isSilenced && (
                        <span
                          className="team-tag neutral"
                          style={{ fontSize: 'clamp(0.85rem, 1.1vw, 1.2rem)', padding: '4px 10px' }}
                        >
                          مُخرَس
                        </span>
                      )}
                      {roleDef && (
                        <span
                          className={`team-tag ${roleDef.team}`}
                          style={{ fontSize: 'clamp(0.9rem, 1.15vw, 1.25rem)', padding: '4px 10px' }}
                        >
                          {roleDef.name}
                        </span>
                      )}
                      {!p.isAlive && !isGameOver && (
                        <span
                          className="row-center text-muted"
                          style={{ gap: 5, fontSize: 'clamp(0.9rem, 1.1vw, 1.2rem)' }}
                        >
                          <SkullIcon size={17} />
                          <span>مُقصى</span>
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {state.stage === 'lobby' && state.players.length < 4 && (
              <div
                className="text-muted"
                style={{
                  textAlign: 'center',
                  fontSize: 'clamp(1rem, 1.35vw, 1.4rem)',
                  paddingTop: 10,
                  borderTop: '1px solid var(--border-subtle)',
                  flexShrink: 0,
                }}
              >
                في انتظار بقية اللاعبين للانضمام…
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
};

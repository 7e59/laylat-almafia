import React, { useEffect, useState } from 'react';
import { playConfirm, playVictory } from '../../audio/soundEngine';
import { APP_CONFIG } from '../../config/app';
import { computeRoundAwards } from '../../engine/awards';
import { ROLES } from '../../engine/roles';
import type { Player, RoundLog, WinnerInfo } from '../../engine/types';
import type { GroupStatsMap } from '../../storage/persistence';
import { computeCumulativeTitles } from '../../storage/persistence';
import { KOFI_URL, openExternalUrl } from '../../utils/externalLinks';
import { shareOrDownloadRecapCard } from '../../utils/recapCard';
import { CumulativeTitlesModal } from '../components/CumulativeTitlesModal';
import { TopBar } from '../components/TopBar';
import { ChevronDownIcon, CoffeeIcon, RoleCrest, ShareIcon, SkullIcon, TrophyIcon } from '../icons/Icons';

interface GameOverScreenProps {
  winner: WinnerInfo;
  players: Player[];
  roundsPlayed: number;
  history: RoundLog[];
  groupStats: GroupStatsMap;
  onResetGroupStats: () => void;
  onPlayAgainSameNames: () => void;
  onEditSettings: () => void;
}

export const GameOverScreen: React.FC<GameOverScreenProps> = ({
  winner,
  players,
  roundsPlayed,
  history,
  groupStats,
  onResetGroupStats,
  onPlayAgainSameNames,
  onEditSettings,
}) => {
  const [copied, setCopied] = useState(false);
  const [sharingCard, setSharingCard] = useState(false);
  const [shareStatus, setShareStatus] = useState<string | null>(null);
  const [titlesOpen, setTitlesOpen] = useState(false);
  const [timelineOpen, setTimelineOpen] = useState(false);

  useEffect(() => {
    playVictory();
  }, [winner.title]);

  const awards = computeRoundAwards(players, winner, history);

  const handleShareCard = async () => {
    if (sharingCard) return;
    setSharingCard(true);
    setShareStatus('جاري تجهيز الصورة…');
    try {
      const result = await shareOrDownloadRecapCard({
        winner,
        players,
        roundsPlayed,
        awards,
      });
      if (result === 'shared') {
        playConfirm();
        setShareStatus('تمت مشاركة جريدة الفجر');
      } else if (result === 'downloaded') {
        playConfirm();
        setShareStatus('تم حفظ صورة جريدة الفجر');
      } else if (result === 'cancelled') {
        setShareStatus(null);
      } else {
        setShareStatus('تعذّر تجهيز صورة جريدة الفجر — جرّب النسخ النصي');
      }
      if (result !== 'cancelled') {
        window.setTimeout(() => setShareStatus(null), 3200);
      }
    } finally {
      setSharingCard(false);
    }
  };

  const handleCopySummary = async () => {
    const lines: string[] = [
      `${APP_CONFIG.name} — ${winner.title}`,
      winner.reason,
      `عدد الجولات: ${roundsPlayed}`,
      '',
      'الأدوار:',
      ...players.map(
        (p) =>
          `- ${p.name}: ${ROLES[p.role].name} (${p.alive ? 'حي' : `أُقصي جولة ${p.eliminatedRound ?? 1}`})`
      ),
    ];
    if (history.length > 0) {
      lines.push('', 'ملخص الأحداث:');
      for (const h of history) {
        lines.push(`الجولة ${h.round}:`);
        for (const ev of h.events) {
          lines.push(`• ${ev}`);
        }
      }
    }
    const text = lines.join('\n');
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      playConfirm();
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // ignore
    }
  };

  const bannerClass =
    winner.type === 'mafia'
      ? 'accent-tint'
      : winner.type === 'citizens'
      ? 'success-tint'
      : 'brass-tint';

  const cumulativeTitles = computeCumulativeTitles(groupStats);

  return (
    <>
      <TopBar title="نهاية اللعبة" />
      <main className="screen" style={{ paddingTop: 20 }}>
        <div
          className={`surface-card ${bannerClass} stack-sm`}
          style={{ textAlign: 'center', padding: 24, alignItems: 'center' }}
        >
          <div style={{ color: 'var(--brass)' }}>
            <TrophyIcon size={34} />
          </div>
          <h1 className="heading-xl">{winner.title}</h1>
          <p className="text-secondary" style={{ margin: 0 }}>
            {winner.reason}
          </p>
          <span className="text-muted tabular">عدد الجولات: {roundsPlayed}</span>
        </div>

        {/* End-of-Round Awards */}
        {awards.length > 0 && (
          <section className="surface-card brass-tint stack-sm">
            <h2 className="section-label">ألقاب الجولة</h2>
            <div className="stack-xs">
              {awards.map((aw) => (
                <div
                  key={aw.title}
                  className="row-between"
                  style={{
                    paddingBlock: 6,
                    borderBottom: '1px solid var(--border-subtle)',
                  }}
                >
                  <div className="stack-xs" style={{ gap: 2 }}>
                    <span style={{ fontWeight: 600, fontSize: 14, color: 'var(--brass)' }}>
                      {aw.title}
                    </span>
                    <span className="text-muted">{aw.detail}</span>
                  </div>
                  <span style={{ fontWeight: 600, fontSize: 14 }}>
                    <bdi>{aw.playerName}</bdi>
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Full Role Reveal */}
        <section className="stack-sm">
          <h2 className="section-label">كشف جميع الأدوار</h2>
          <div className="stack-xs">
            {players.map((p) => {
              const role = ROLES[p.role];
              const isWinner = winner.winnerPlayerIds.includes(p.id);
              return (
                <div
                  key={p.id}
                  className="player-row"
                  style={
                    isWinner
                      ? { borderColor: 'var(--brass-border)' }
                      : undefined
                  }
                >
                  <div className="player-row-start">
                    <div
                      className="role-crest-box"
                      style={{ width: 38, height: 38, borderRadius: 8 }}
                    >
                      <RoleCrest role={p.role} size={18} />
                    </div>
                    <div className="stack-xs" style={{ gap: 2 }}>
                      <span className="player-name">
                        <bdi>{p.name}</bdi>
                      </span>
                      <span className="text-muted">
                        {p.alive
                          ? 'على قيد الحياة'
                          : `أُقصي في الجولة ${p.eliminatedRound ?? 1}`}
                      </span>
                    </div>
                  </div>

                  <div className="row-center">
                    {!p.alive && (
                      <span className="text-muted" aria-hidden="true">
                        <SkullIcon size={15} />
                      </span>
                    )}
                    <span className={`team-tag ${role.team}`}>{role.name}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Dramatic Round Timeline (Collapsible) */}
        {history.length > 0 && (
          <section className="surface-card stack-sm">
            <button
              type="button"
              className="row-between"
              style={{ width: '100%' }}
              onClick={() => setTimelineOpen((o) => !o)}
            >
              <span className="section-label">ملف القضية — تسلسل الليالي والأيام</span>
              <ChevronDownIcon
                size={18}
                className={timelineOpen ? 'rotated' : undefined}
              />
            </button>
            {timelineOpen && (
              <div className="stack-sm" style={{ paddingTop: 8, borderTop: '1px solid var(--border-subtle)' }}>
                {history.map((log) => (
                  <div
                    key={log.round}
                    className="stack-xs"
                    style={{
                      paddingBottom: 10,
                      borderBottom: '1px solid var(--border-subtle)',
                    }}
                  >
                    <span
                      className="text-muted tabular"
                      style={{ color: 'var(--brass)', fontWeight: 600 }}
                    >
                      ملف الليلة / اليوم {String(log.round).padStart(2, '0')}
                    </span>
                    {log.events.map((ev, idx) => (
                      <span
                        key={idx}
                        className="text-secondary"
                        style={{ fontSize: 14 }}
                      >
                        • {ev}
                      </span>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Cumulative Group Titles (No Points) */}
        {cumulativeTitles.length > 0 && (
          <section className="surface-card stack-sm">
            <div className="row-between">
              <h2 className="section-label">ألقاب الشلة التراكمية</h2>
              <button
                type="button"
                className="text-muted"
                onClick={() => setTitlesOpen(true)}
              >
                التفاصيل والتصفير
              </button>
            </div>
            <div className="stack-xs">
              {cumulativeTitles.map((entry) => (
                <div key={entry.title} className="row-between" style={{ fontSize: 14 }}>
                  <span style={{ fontWeight: 600, color: 'var(--brass)' }}>
                    {entry.title}
                  </span>
                  <span>
                    <bdi>{entry.playerName}</bdi>
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Secondary Actions inside scrollable content to maximize reading space */}
        <section className="stack-xs" style={{ paddingTop: 4 }}>
          <div className="row-between" style={{ gap: 8 }}>
            <button
              type="button"
              className="btn btn-ghost"
              style={{ flex: 1, minHeight: 42, fontSize: 14 }}
              onClick={handleCopySummary}
            >
              {copied ? 'تم النسخ' : 'نسخ نصي'}
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              style={{ flex: 1, minHeight: 42, fontSize: 14 }}
              onClick={onEditSettings}
            >
              تعديل الإعدادات
            </button>
          </div>
          <button
            type="button"
            className="btn btn-ghost"
            style={{
              alignSelf: 'center',
              minHeight: 36,
              paddingInline: 14,
              fontSize: 13,
              color: 'var(--brass)',
              borderColor: 'transparent',
              backgroundColor: 'transparent',
              gap: 6,
            }}
            onClick={() => void openExternalUrl(KOFI_URL)}
          >
            <CoffeeIcon size={15} />
            <span>أعجبتك اللعبة؟ ادعم المطور</span>
          </button>
        </section>

        {/* Compact single-row sticky footer */}
        <div className="screen-footer">
          {shareStatus && !sharingCard && (
            <div
              role="status"
              className="text-muted"
              style={{
                textAlign: 'center',
                fontSize: 12.5,
                color: 'var(--brass)',
                paddingBottom: 2,
              }}
            >
              {shareStatus}
            </div>
          )}
          <div className="row-between" style={{ gap: 8 }}>
            <button
              type="button"
              className="btn btn-primary"
              style={{ flex: 1.25, minHeight: 46, fontSize: 14, paddingInline: 12 }}
              disabled={sharingCard}
              onClick={handleShareCard}
            >
              <ShareIcon size={17} />
              <span>{sharingCard ? 'جاري تجهيز الصورة…' : 'مشاركة جريدة الفجر'}</span>
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ flex: 1, minHeight: 46, fontSize: 14, paddingInline: 12 }}
              onClick={onPlayAgainSameNames}
            >
              جولة جديدة
            </button>
          </div>
        </div>
      </main>

      <CumulativeTitlesModal
        open={titlesOpen}
        stats={groupStats}
        onReset={onResetGroupStats}
        onClose={() => setTitlesOpen(false)}
      />
    </>
  );
};

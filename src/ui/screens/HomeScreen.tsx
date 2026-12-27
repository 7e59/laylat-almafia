import React, { useState } from 'react';
import {
  isAmbienceEnabled,
  isHapticsEnabled,
  isSoundMuted,
  setAmbienceEnabled,
  setHapticsEnabled,
  setSoundMuted,
} from '../../audio/soundEngine';
import { APP_CONFIG } from '../../config/app';
import { ALL_ROLE_ORDER, ROLES } from '../../engine/roles';
import type { RoleId } from '../../engine/types';
import type { AppTheme, GroupStatsMap } from '../../storage/persistence';
import { computeCumulativeTitles } from '../../storage/persistence';
import { BookIcon, CloseIcon, RoleCrest, SettingsIcon, TrophyIcon, UsersIcon } from '../icons/Icons';
import { CumulativeTitlesModal } from '../components/CumulativeTitlesModal';
import { RoleModal } from '../components/RoleModal';
import { TopBar } from '../components/TopBar';

interface HomeScreenProps {
  theme: AppTheme;
  onChangeTheme: (theme: AppTheme) => void;
  groupStats: GroupStatsMap;
  onResetGroupStats: () => void;
  hasResumableGame: boolean;
  onResumeGame: () => void;
  onDiscardResumableGame: () => void;
  onStartSetup: () => void;
  onOpenRooms: () => void;
}

const THEME_OPTIONS: { id: AppTheme; label: string; dot: string }[] = [
  { id: 'crimson', label: 'القرمزي والذهبي', dot: '#c83737' },
  { id: 'moonlight', label: 'ليلة القمر', dot: '#4c7dd6' },
  { id: 'noir', label: 'نوار كلاسيكي', dot: '#ffffff' },
];

export const HomeScreen: React.FC<HomeScreenProps> = ({
  theme,
  onChangeTheme,
  groupStats,
  onResetGroupStats,
  hasResumableGame,
  onResumeGame,
  onDiscardResumableGame,
  onStartSetup,
  onOpenRooms,
}) => {
  const [showGuide, setShowGuide] = useState(false);
  const [selectedRole, setSelectedRole] = useState<RoleId | null>(null);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [titlesOpen, setTitlesOpen] = useState(false);
  const [muted, setMuted] = useState(() => isSoundMuted());
  const [ambienceOn, setAmbienceOn] = useState(() => isAmbienceEnabled());
  const [hapticsOn, setHapticsOn] = useState(() => isHapticsEnabled());

  const cumulativeTitles = computeCumulativeTitles(groupStats).slice(0, 3);

  const toggleSound = () => {
    const next = !muted;
    setSoundMuted(next);
    setMuted(next);
  };

  const toggleAmbience = () => {
    const next = !ambienceOn;
    setAmbienceEnabled(next);
    setAmbienceOn(next);
  };

  const toggleHaptics = () => {
    const next = !hapticsOn;
    setHapticsEnabled(next);
    setHapticsOn(next);
  };

  return (
    <>
      <TopBar
        borderless
        showSoundToggle={false}
        endSlot={
          <button
            type="button"
            className="icon-btn"
            onClick={() => {
              setMuted(isSoundMuted());
              setAmbienceOn(isAmbienceEnabled());
              setHapticsOn(isHapticsEnabled());
              setPrefsOpen(true);
            }}
            aria-label="إعدادات التطبيق"
          >
            <SettingsIcon size={18} />
          </button>
        }
      />
      <main className="screen" style={{ paddingTop: 12, justifyContent: 'space-between' }}>
        <div
          className="stack-md"
          style={{
            alignItems: 'center',
            textAlign: 'center',
            marginBlock: 'auto',
            paddingBlock: 24,
          }}
        >
          <div className="home-emblem-wrap">
            <div
              style={{
                position: 'relative',
                width: 88,
                height: 88,
                borderRadius: 20,
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--brass-border)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--brass)',
              }}
            >
              <svg width="46" height="46" viewBox="0 0 48 48" fill="none" aria-hidden="true">
                <path
                  d="M24 6L40 24L24 42L8 24L24 6Z"
                  stroke="currentColor"
                  strokeWidth="1.5"
                />
                <path
                  d="M15 24h18"
                  stroke="var(--accent)"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
                <circle cx="24" cy="24" r="4" stroke="currentColor" strokeWidth="1.5" />
              </svg>
            </div>
          </div>

          <div className="stack-xs" style={{ alignItems: 'center' }}>
            <h1 className="heading-xl" style={{ fontSize: 30 }}>
              {APP_CONFIG.name}
            </h1>
            <p className="text-secondary" style={{ margin: 0, maxWidth: 300 }}>
              {APP_CONFIG.subtitle}
            </p>
          </div>
        </div>

        {hasResumableGame && !showGuide && (
          <section className="surface-card accent-tint stack-xs" aria-label="استئناف الجولة">
            <span style={{ fontWeight: 600, fontSize: 15 }}>
              لديك جولة غير مكتملة محفوظة
            </span>
            <div className="row-between">
              <button
                type="button"
                className="btn btn-primary"
                style={{ flex: 1, minHeight: 42, fontSize: 14 }}
                onClick={onResumeGame}
              >
                استئناف الجولة الحالية
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ minHeight: 42, paddingInline: 14, fontSize: 13 }}
                onClick={onDiscardResumableGame}
              >
                بدء جديدة
              </button>
            </div>
          </section>
        )}

        {cumulativeTitles.length > 0 && !showGuide && (
          <section className="surface-card stack-sm" aria-label="ألقاب الشلة">
            <div className="row-between">
              <div className="row-center" style={{ color: 'var(--brass)' }}>
                <TrophyIcon size={18} />
                <h2 className="section-label">ألقاب الشلة التراكمية</h2>
              </div>
              <button
                type="button"
                className="text-muted"
                onClick={() => setTitlesOpen(true)}
              >
                عرض الكل
              </button>
            </div>
            <div className="stack-xs">
              {cumulativeTitles.map((entry, idx) => (
                <div
                  key={entry.title}
                  className="row-between"
                  style={{
                    paddingBlock: 6,
                    borderBottom:
                      idx < cumulativeTitles.length - 1
                        ? '1px solid var(--border-subtle)'
                        : 'none',
                  }}
                >
                  <span style={{ fontWeight: 600, color: 'var(--brass)', fontSize: 14 }}>
                    {entry.title}
                  </span>
                  <span style={{ fontWeight: 500, fontSize: 14 }}>
                    <bdi>{entry.playerName}</bdi>
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        {showGuide && (
          <section className="surface-card stack-sm" aria-label="دليل الأدوار">
            <div className="row-between">
              <h2 className="section-label">دليل الأدوار ({ALL_ROLE_ORDER.length})</h2>
              <button
                type="button"
                className="text-muted"
                onClick={() => setShowGuide(false)}
              >
                إخفاء
              </button>
            </div>
            <div className="stack-xs">
              {ALL_ROLE_ORDER.map((roleId) => {
                const role = ROLES[roleId];
                return (
                  <button
                    key={roleId}
                    type="button"
                    className="player-row selectable"
                    onClick={() => setSelectedRole(roleId)}
                  >
                    <div className="player-row-start">
                      <div
                        className="role-crest-box"
                        style={{ width: 36, height: 36, borderRadius: 8 }}
                      >
                        <RoleCrest role={roleId} size={18} />
                      </div>
                      <div className="stack-xs" style={{ gap: 2 }}>
                        <span className="player-name" style={{ fontSize: 15 }}>
                          {role.name}
                        </span>
                        <span className="text-muted">{role.shortDesc}</span>
                      </div>
                    </div>
                    <span className={`team-tag ${role.team}`}>{role.teamLabel}</span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        <div className="screen-footer">
          <button
            type="button"
            className="btn btn-primary btn-full"
            onClick={onStartSetup}
          >
            لعب على جهاز واحد
          </button>

          <button
            type="button"
            className="btn btn-secondary btn-full"
            onClick={onOpenRooms}
          >
            <UsersIcon size={18} />
            <span>غرفة جماعية (كل لاعب بجواله)</span>
          </button>

          <button
            type="button"
            className="btn btn-ghost btn-full"
            onClick={() => setShowGuide((prev) => !prev)}
          >
            <BookIcon size={18} />
            <span>{showGuide ? 'إغلاق دليل الأدوار' : 'دليل الأدوار والقواعد'}</span>
          </button>

          <p
            className="text-muted"
            style={{ textAlign: 'center', margin: '8px 0 0' }}
          >
            نسخة مفتوحة المصدر برخصة MIT — مجانية بالكامل وبلا إعلانات
          </p>
        </div>

        <RoleModal roleId={selectedRole} onClose={() => setSelectedRole(null)} />

        <CumulativeTitlesModal
          open={titlesOpen}
          stats={groupStats}
          onReset={onResetGroupStats}
          onClose={() => setTitlesOpen(false)}
        />

        {prefsOpen && (
          <div
            className="modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-labelledby="app-prefs-title"
            onClick={() => setPrefsOpen(false)}
          >
            <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
              <div className="row-between">
                <h2 id="app-prefs-title" className="heading-lg" style={{ fontSize: 19 }}>
                  إعدادات التطبيق
                </h2>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setPrefsOpen(false)}
                  aria-label="إغلاق"
                >
                  <CloseIcon size={18} />
                </button>
              </div>

              <div className="stack-xs">
                <span className="section-label">مظهر الألوان</span>
                <div className="stack-xs">
                  {THEME_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      className={`player-row selectable ${
                        theme === opt.id ? 'selected' : ''
                      }`}
                      onClick={() => onChangeTheme(opt.id)}
                    >
                      <div className="row-center">
                        <span
                          style={{
                            width: 14,
                            height: 14,
                            borderRadius: 7,
                            backgroundColor: opt.dot,
                            display: 'inline-block',
                          }}
                        />
                        <span style={{ fontWeight: 500 }}>{opt.label}</span>
                      </div>
                      {theme === opt.id && (
                        <span className="text-muted" style={{ color: 'var(--text-primary)' }}>
                          مفعّل
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rule-row">
                <div className="stack-xs" style={{ gap: 2 }}>
                  <span style={{ fontWeight: 500 }}>المؤثرات الصوتية والراوي</span>
                  <span className="text-muted">صوت الراوي ونغمات الأحداث والنتائج</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={!muted}
                  aria-label="المؤثرات الصوتية والراوي"
                  className={`switch ${!muted ? 'checked' : ''}`}
                  onClick={toggleSound}
                >
                  <span className="switch-thumb" />
                </button>
              </div>

              <div className="rule-row">
                <div className="stack-xs" style={{ gap: 2 }}>
                  <span style={{ fontWeight: 500 }}>صوت الخلفية الليلي</span>
                  <span className="text-muted">أجواء ليلية هادئة أثناء طور الليل</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={ambienceOn}
                  aria-label="صوت الخلفية الليلي"
                  className={`switch ${ambienceOn ? 'checked' : ''}`}
                  onClick={toggleAmbience}
                >
                  <span className="switch-thumb" />
                </button>
              </div>

              <div className="rule-row">
                <div className="stack-xs" style={{ gap: 2 }}>
                  <span style={{ fontWeight: 500 }}>الاهتزاز التفاعلي</span>
                  <span className="text-muted">اهتزاز خفيف عند كشف البطاقة والتصويت</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={hapticsOn}
                  aria-label="الاهتزاز التفاعلي"
                  className={`switch ${hapticsOn ? 'checked' : ''}`}
                  onClick={toggleHaptics}
                >
                  <span className="switch-thumb" />
                </button>
              </div>

              <div className="row-between text-muted" style={{ paddingTop: 4 }}>
                <span>الإصدار</span>
                <span className="tabular">
                  <bdi>v{APP_CONFIG.version}</bdi>
                </span>
              </div>
            </div>
          </div>
        )}
      </main>
    </>
  );
};

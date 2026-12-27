import React, { useState } from 'react';
import { isSoundMuted, setSoundMuted } from '../../audio/soundEngine';
import { APP_CONFIG } from '../../config/app';
import { ALL_ROLE_ORDER, ROLES } from '../../engine/roles';
import type { RoleId } from '../../engine/types';
import type { AppTheme, ScoreboardMap } from '../../storage/persistence';
import { BookIcon, CloseIcon, RoleCrest, SettingsIcon, TrophyIcon, UsersIcon } from '../icons/Icons';
import { RoleModal } from '../components/RoleModal';
import { TopBar } from '../components/TopBar';

interface HomeScreenProps {
  theme: AppTheme;
  onChangeTheme: (theme: AppTheme) => void;
  scoreboard: ScoreboardMap;
  onResetScoreboard: () => void;
  onStartSetup: () => void;
  onOpenRooms: () => void;
}

const THEME_OPTIONS: { id: AppTheme; label: string; dot: string }[] = [
  { id: 'crimson', label: 'قرمزي كلاسيكي', dot: '#c83737' },
  { id: 'midnight', label: 'كحلي ليلي', dot: '#3b6fd8' },
  { id: 'emerald', label: 'زمردي داكن', dot: '#2f8f63' },
];

export const HomeScreen: React.FC<HomeScreenProps> = ({
  theme,
  onChangeTheme,
  scoreboard,
  onResetScoreboard,
  onStartSetup,
  onOpenRooms,
}) => {
  const [showGuide, setShowGuide] = useState(false);
  const [selectedRole, setSelectedRole] = useState<RoleId | null>(null);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [muted, setMuted] = useState(() => isSoundMuted());

  const rankedScores = Object.entries(scoreboard)
    .filter(([, wins]) => wins > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6);

  const toggleSound = () => {
    const next = !muted;
    setSoundMuted(next);
    setMuted(next);
  };

  return (
    <>
      <TopBar
        showSoundToggle={false}
        endSlot={
          <button
            type="button"
            className="icon-btn"
            onClick={() => {
              setMuted(isSoundMuted());
              setPrefsOpen(true);
            }}
            aria-label="إعدادات التطبيق"
          >
            <SettingsIcon size={18} />
          </button>
        }
      />
      <main className="screen" style={{ paddingTop: 24, justifyContent: 'space-between' }}>
        <div className="stack-md" style={{ alignItems: 'center', textAlign: 'center', marginTop: 12 }}>
          <div
            style={{
              width: 84,
              height: 84,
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

          <div className="stack-xs" style={{ alignItems: 'center' }}>
            <h1 className="heading-xl" style={{ fontSize: 30 }}>
              {APP_CONFIG.name}
            </h1>
            <p className="text-secondary" style={{ margin: 0, maxWidth: 300 }}>
              {APP_CONFIG.subtitle}
            </p>
          </div>
        </div>

        {rankedScores.length > 0 && !showGuide && (
          <section className="surface-card stack-sm" aria-label="لوحة نقاط الجلسة">
            <div className="row-between">
              <div className="row-center" style={{ color: 'var(--brass)' }}>
                <TrophyIcon size={18} />
                <h2 className="section-label">لوحة نقاط الجلسة</h2>
              </div>
              <button
                type="button"
                className="text-muted"
                onClick={onResetScoreboard}
              >
                تصفير النقاط
              </button>
            </div>
            <div className="stack-xs">
              {rankedScores.map(([name, wins], idx) => (
                <div
                  key={name}
                  className="row-between"
                  style={{
                    paddingBlock: 6,
                    borderBottom:
                      idx < rankedScores.length - 1
                        ? '1px solid var(--border-subtle)'
                        : 'none',
                  }}
                >
                  <div className="row-center">
                    <span className="seat-badge" style={{ width: 28, height: 28, fontSize: 12 }}>
                      {idx + 1}
                    </span>
                    <span style={{ fontWeight: 500 }}>
                      <bdi>{name}</bdi>
                    </span>
                  </div>
                  <span className="text-secondary tabular" style={{ fontSize: 14 }}>
                    {wins} {wins === 1 ? 'فوز' : 'انتصارات'}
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
                  <span style={{ fontWeight: 500 }}>المؤثرات الصوتية</span>
                  <span className="text-muted">نغمات خفيفة أثناء اللعب والنتائج</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={!muted}
                  aria-label="المؤثرات الصوتية"
                  className={`switch ${!muted ? 'checked' : ''}`}
                  onClick={toggleSound}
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

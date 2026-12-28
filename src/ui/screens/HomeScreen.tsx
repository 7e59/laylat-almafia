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
import { GITHUB_ISSUES_URL, KOFI_URL, openExternalUrl } from '../../utils/externalLinks';
import { ALL_ROLE_ORDER, ROLES } from '../../engine/roles';
import type { RoleId } from '../../engine/types';
import type { AppTheme, GroupStatsMap } from '../../storage/persistence';
import { computeCumulativeTitles } from '../../storage/persistence';
import { BookIcon, CloseIcon, CoffeeIcon, RoleCrest, SettingsIcon, TrophyIcon, UsersIcon } from '../icons/Icons';
import { CumulativeTitlesModal } from '../components/CumulativeTitlesModal';
import { HowToPlayModal } from '../components/HowToPlayModal';
import { IosInstallHint } from '../components/IosInstallHint';
import { ModalPortal } from '../components/ModalPortal';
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
  const [howToPlayOpen, setHowToPlayOpen] = useState(false);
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
              <svg width="52" height="52" viewBox="0 0 48 48" fill="none" aria-hidden="true">
                {/* Fedora crown */}
                <path
                  d="M15.5 22L18 11.5C18.5 9.8 20.5 9.2 22.2 10.2L24 11.3L25.8 10.2C27.5 9.2 29.5 9.8 30 11.5L32.5 22"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {/* Accent hat band */}
                <path
                  d="M16.1 19.6H31.9"
                  stroke="var(--accent)"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
                {/* Fedora brim */}
                <path
                  d="M8.5 23.2C14.5 21.4 33.5 21.4 39.5 23.2"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                />
                {/* Shadowed face & suit collar */}
                <path
                  d="M15 38L19.5 29.5L24 35.5L28.5 29.5L33 38"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M24 35.5V39"
                  stroke="var(--accent)"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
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

        {hasResumableGame && (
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

        {cumulativeTitles.length > 0 && (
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

        <IosInstallHint />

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

          <div className="row-between" style={{ gap: 8 }}>
            <button
              type="button"
              className="btn btn-ghost"
              style={{ flex: 1, fontSize: 14, paddingInline: 12 }}
              onClick={() => setShowGuide(true)}
            >
              <BookIcon size={17} />
              <span>دليل الأدوار ({ALL_ROLE_ORDER.length})</span>
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              style={{ flex: 1, fontSize: 14, paddingInline: 12 }}
              onClick={() => setHowToPlayOpen(true)}
            >
              <span>كيف تلعب؟</span>
            </button>
          </div>

          <button
            type="button"
            className="btn btn-ghost btn-full"
            style={{
              minHeight: 40,
              fontSize: 13,
              color: 'var(--brass)',
              borderColor: 'var(--brass-border)',
              backgroundColor: 'var(--brass-soft)',
            }}
            onClick={() => void openExternalUrl(KOFI_URL)}
          >
            <CoffeeIcon size={16} />
            <span>ادعم المطور عبر Ko-fi</span>
          </button>

          <p
            className="text-muted"
            style={{ textAlign: 'center', margin: '8px 0 0' }}
          >
            نسخة مفتوحة المصدر برخصة MIT — مجانية بالكامل وبلا إعلانات
          </p>
        </div>

        <ModalPortal
          open={showGuide}
          onClose={() => setShowGuide(false)}
          labelledBy="roles-guide-title"
        >
          <div className="row-between">
            <h2 id="roles-guide-title" className="heading-lg" style={{ fontSize: 19 }}>
              دليل الأدوار ({ALL_ROLE_ORDER.length})
            </h2>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setShowGuide(false)}
              aria-label="إغلاق"
            >
              <CloseIcon size={18} />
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
        </ModalPortal>

        <HowToPlayModal
          open={howToPlayOpen}
          onClose={() => setHowToPlayOpen(false)}
        />

        <RoleModal roleId={selectedRole} onClose={() => setSelectedRole(null)} />

        <CumulativeTitlesModal
          open={titlesOpen}
          stats={groupStats}
          onReset={onResetGroupStats}
          onClose={() => setTitlesOpen(false)}
        />

        <ModalPortal
          open={prefsOpen}
          onClose={() => setPrefsOpen(false)}
          labelledBy="app-prefs-title"
        >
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

          <button
            type="button"
            className="rule-row"
            style={{
              width: '100%',
              backgroundColor: 'var(--brass-soft)',
              borderColor: 'var(--brass-border)',
            }}
            onClick={() => void openExternalUrl(KOFI_URL)}
          >
            <div className="stack-xs" style={{ gap: 2, textAlign: 'start' }}>
              <span className="row-center" style={{ fontWeight: 600, color: 'var(--text-primary)', gap: 6 }}>
                <CoffeeIcon size={16} />
                <span>ادعم المطور</span>
              </span>
              <span className="text-muted">
                اللعبة مجانية بالكامل وبدون إعلانات — دعمك يساعد على استمرار تطويرها
              </span>
            </div>
            <span
              className="team-tag neutral"
              style={{ flexShrink: 0, fontSize: 12 }}
            >
              Ko-fi
            </span>
          </button>

          <button
            type="button"
            className="rule-row"
            style={{ width: '100%' }}
            onClick={() => void openExternalUrl(GITHUB_ISSUES_URL)}
          >
            <div className="stack-xs" style={{ gap: 2, textAlign: 'start' }}>
              <span style={{ fontWeight: 500 }}>الإبلاغ عن مشكلة أو اقتراح</span>
              <span className="text-muted">افتح صفحة GitHub Issues لإرسال ملاحظتك</span>
            </div>
            <span className="text-muted" style={{ fontSize: 13 }}>
              فتح
            </span>
          </button>

          <div className="row-between text-muted" style={{ paddingTop: 4 }}>
            <span>الإصدار</span>
            <span className="tabular">
              <bdi>v{APP_CONFIG.version}</bdi>
            </span>
          </div>
        </ModalPortal>
      </main>
    </>
  );
};

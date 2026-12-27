import React, { useState } from 'react';
import { playNarratorClip, unlockNarratorAudio } from '../../audio/narrator';
import { APP_CONFIG } from '../../config/app';
import {
  countRoleSlots,
  GAME_PRESETS,
  getMaxMafiaForPlayers,
  getRoleSeatCost,
  sanitizeSettings,
} from '../../engine/gameEngine';
import { isMafiaTeam, ROLES, SPECIAL_ROLE_ORDER } from '../../engine/roles';
import type { GameSettings, RoleId, SpecialRoleId } from '../../engine/types';
import { RoleModal } from '../components/RoleModal';
import { TopBar } from '../components/TopBar';
import {
  BallotIcon,
  ChevronDownIcon,
  ClockIcon,
  EyeIcon,
  InfoIcon,
  MicIcon,
  RoleCrest,
} from '../icons/Icons';

interface SetupScreenProps {
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onBack: () => void;
  onContinue: () => void;
}

const DISCUSSION_OPTIONS = [
  { label: 'بلا مؤقّت', seconds: 0 },
  { label: 'دقيقتان', seconds: 120 },
  { label: '3 دقائق', seconds: 180 },
  { label: '5 دقائق', seconds: 300 },
];

export const SetupScreen: React.FC<SetupScreenProps> = ({
  settings,
  onChange,
  onBack,
  onContinue,
}) => {
  const [showMorePlayers, setShowMorePlayers] = useState(
    settings.playerCount > APP_CONFIG.quickMaxPlayers
  );
  const [infoRole, setInfoRole] = useState<RoleId | null>(null);

  const maxMafia = getMaxMafiaForPlayers(settings.playerCount);
  const slots = countRoleSlots(settings);

  const playerNumbers = Array.from(
    {
      length:
        (showMorePlayers ? APP_CONFIG.maxPlayers : APP_CONFIG.quickMaxPlayers) -
        APP_CONFIG.minPlayers +
        1,
    },
    (_, i) => APP_CONFIG.minPlayers + i
  );

  const update = (patch: Partial<GameSettings>) => {
    onChange(sanitizeSettings({ ...settings, ...patch }));
  };

  const toggleSpecialRole = (roleId: SpecialRoleId) => {
    const currentlyOn = settings.specialRoles[roleId];
    if (!currentlyOn) {
      const mafiaRole = isMafiaTeam(roleId);
      const seatCost = getRoleSeatCost(roleId);
      if (mafiaRole && slots.mafiaSpecials >= settings.mafiaCount) {
        return;
      }
      if (!mafiaRole && slots.citizensRemaining < seatCost) {
        return;
      }
    }
    onChange(
      sanitizeSettings({
        ...settings,
        specialRoles: {
          ...settings.specialRoles,
          [roleId]: !currentlyOn,
        },
      })
    );
  };

  return (
    <>
      <TopBar title="إعدادات اللعبة" onBack={onBack} />
      <main className="screen" style={{ paddingTop: 20 }}>
        {/* Quick Presets */}
        <section className="stack-sm">
          <h2 className="section-label">قوالب جاهزة سريعة</h2>
          <div className="stack-xs">
            {GAME_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className="player-row selectable"
                onClick={() => onChange(preset.apply(settings))}
              >
                <div className="stack-xs" style={{ gap: 2 }}>
                  <span style={{ fontWeight: 600, fontSize: 15 }}>
                    {preset.label}
                  </span>
                  <span className="text-muted">{preset.summary}</span>
                </div>
                <span className="text-muted" style={{ fontSize: 13 }}>
                  تطبيق
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* Player Count */}
        <section className="stack-sm">
          <div className="row-between">
            <h2 className="section-label">عدد اللاعبين</h2>
            <span className="text-muted tabular">{settings.playerCount} لاعبين</span>
          </div>

          <div className="surface-card stack-sm">
            <div className="pill-grid">
              {playerNumbers.map((num) => (
                <button
                  key={num}
                  type="button"
                  className={`num-pill ${settings.playerCount === num ? 'active' : ''}`}
                  onClick={() => update({ playerCount: num })}
                  aria-pressed={settings.playerCount === num}
                >
                  {num}
                </button>
              ))}
            </div>

            <button
              type="button"
              className="btn btn-ghost"
              style={{ minHeight: 36, fontSize: 14, alignSelf: 'center' }}
              onClick={() => setShowMorePlayers((p) => !p)}
            >
              <span>{showMorePlayers ? 'عرض أقل' : 'إظهار المزيد'}</span>
              <ChevronDownIcon
                size={16}
                className={showMorePlayers ? 'rotated' : undefined}
              />
            </button>
          </div>
        </section>

        {/* Mafia Count */}
        <section className="stack-sm">
          <div className="row-between">
            <h2 className="section-label">عدد المافيا</h2>
            <span className="text-muted tabular">
              المواطنون المتبقون: {slots.citizensRemaining}
            </span>
          </div>
          <div className="segment-row">
            {[1, 2, 3].map((count) => {
              const disabled = count > maxMafia;
              return (
                <button
                  key={count}
                  type="button"
                  disabled={disabled}
                  className={`segment-btn ${settings.mafiaCount === count ? 'active' : ''}`}
                  onClick={() => update({ mafiaCount: count })}
                  aria-pressed={settings.mafiaCount === count}
                >
                  {count}
                </button>
              );
            })}
          </div>
        </section>

        {/* Kills per Night */}
        <section className="stack-sm">
          <div className="row-between">
            <h2 className="section-label">عدد القتل في الليلة</h2>
            {settings.mafiaCount < 2 || settings.playerCount < 7 ? (
              <span className="text-muted">يتطلب 7 لاعبين ومافيا 2 فأكثر</span>
            ) : null}
          </div>
          <div className="segment-row">
            {([1, 2] as const).map((kills) => {
              const disabled =
                kills === 2 &&
                (settings.mafiaCount < 2 || settings.playerCount < 7);
              return (
                <button
                  key={kills}
                  type="button"
                  disabled={disabled}
                  className={`segment-btn ${settings.killsPerNight === kills ? 'active' : ''}`}
                  onClick={() => update({ killsPerNight: kills })}
                  aria-pressed={settings.killsPerNight === kills}
                >
                  {kills}
                </button>
              );
            })}
          </div>
        </section>

        {/* Special Roles */}
        <section className="stack-sm">
          <h2 className="section-label">الأدوار الخاصة</h2>
          <div className="roles-grid">
            {SPECIAL_ROLE_ORDER.map((roleId) => {
              const role = ROLES[roleId];
              const isOn = settings.specialRoles[roleId];
              const mafiaRole = isMafiaTeam(roleId);
              const seatCost = getRoleSeatCost(roleId);
              const disabled =
                !isOn &&
                ((mafiaRole && slots.mafiaSpecials >= settings.mafiaCount) ||
                  (!mafiaRole && slots.citizensRemaining < seatCost));

              return (
                <div
                  key={roleId}
                  className={`role-card ${isOn ? 'active' : ''}`}
                  style={disabled ? { opacity: 0.45 } : undefined}
                >
                  <button
                    type="button"
                    className="role-card-info"
                    onClick={() => setInfoRole(roleId)}
                    aria-label={`شرح دور ${role.name}`}
                  >
                    <InfoIcon size={16} />
                  </button>

                  <div className="role-crest-box">
                    <RoleCrest role={roleId} size={24} />
                  </div>

                  <h3 className="role-card-name">{role.name}</h3>
                  <p className="role-card-desc">{role.shortDesc}</p>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={isOn}
                    aria-label={`تفعيل دور ${role.name}`}
                    disabled={disabled}
                    className={`switch ${isOn ? 'checked' : ''}`}
                    onClick={() => toggleSpecialRole(roleId)}
                  >
                    <span className="switch-thumb" />
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* Night & Voting Modes */}
        <section className="stack-sm">
          <h2 className="section-label">أسلوب إدارة الجولة</h2>

          <div className="surface-card stack-sm">
            <div className="row-center">
              <MicIcon size={18} />
              <span style={{ fontWeight: 500 }}>نظام مرحلة الليل</span>
            </div>
            <div className="segment-row">
              <button
                type="button"
                className={`segment-btn ${settings.nightMode === 'pass' ? 'active' : ''}`}
                style={{ fontSize: 12 }}
                onClick={() => update({ nightMode: 'pass' })}
              >
                تمرير الجهاز
              </button>
              <button
                type="button"
                className={`segment-btn ${settings.nightMode === 'voice_auto' ? 'active' : ''}`}
                style={{ fontSize: 12 }}
                onClick={() => {
                  unlockNarratorAudio();
                  update({ nightMode: 'voice_auto' });
                }}
              >
                راوي صوتي خليجي
              </button>
              <button
                type="button"
                className={`segment-btn ${settings.nightMode === 'moderator' ? 'active' : ''}`}
                style={{ fontSize: 12 }}
                onClick={() => update({ nightMode: 'moderator' })}
              >
                وضع الراوي
              </button>
            </div>
            <span className="text-muted">
              {settings.nightMode === 'voice_auto'
                ? 'ينادي التطبيق الأدوار تلقائياً بالصوت الخليجي (افتح عينك / غمّض عينك) دون الحاجة لراوٍ بشري'
                : settings.nightMode === 'moderator'
                ? 'شخص واحد يقرأ نصوص الليل ويسجل اختيارات الأدوار النشطة بسرعة دون تمرير الجهاز'
                : 'يمرّر الجهاز على جميع اللاعبين الأحياء بسرية تامة دون الحاجة إلى راوٍ'}
            </span>
            {settings.nightMode === 'voice_auto' && (
              <button
                type="button"
                className="btn btn-ghost btn-full"
                style={{ minHeight: 38, fontSize: 13 }}
                onClick={() => {
                  unlockNarratorAudio();
                  playNarratorClip('night_start');
                }}
              >
                تجربة صوت الراوي الخليجي الآن
              </button>
            )}
          </div>

          <div className="surface-card stack-sm">
            <div className="row-center">
              <BallotIcon size={18} />
              <span style={{ fontWeight: 500 }}>نظام التصويت النهاري</span>
            </div>
            <div className="segment-row">
              <button
                type="button"
                className={`segment-btn ${settings.votingMode === 'secret' ? 'active' : ''}`}
                style={{ fontSize: 13 }}
                onClick={() => update({ votingMode: 'secret' })}
              >
                سري بالتمرير
              </button>
              <button
                type="button"
                className={`segment-btn ${settings.votingMode === 'quick' ? 'active' : ''}`}
                style={{ fontSize: 13 }}
                onClick={() => update({ votingMode: 'quick' })}
              >
                سريع برفع الأيدي
              </button>
            </div>
          </div>
        </section>

        {/* Game Rules */}
        <section className="stack-sm">
          <h2 className="section-label">قواعد اللعبة</h2>

          <div className="rule-row">
            <div className="rule-row-meta">
              <div className="rule-icon-box">
                <EyeIcon size={18} />
              </div>
              <div className="stack-xs" style={{ gap: 2 }}>
                <span style={{ fontWeight: 500 }}>كشف دور المُقصى</span>
                <span className="text-muted">
                  عرض دور اللاعب عند إقصائه بالتصويت
                </span>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.revealEliminatedRole}
              aria-label="كشف دور المُقصى"
              className={`switch ${settings.revealEliminatedRole ? 'checked' : ''}`}
              onClick={() =>
                update({ revealEliminatedRole: !settings.revealEliminatedRole })
              }
            >
              <span className="switch-thumb" />
            </button>
          </div>

          {settings.votingMode === 'secret' && (
            <div className="rule-row">
              <div className="rule-row-meta">
                <div className="rule-icon-box">
                  <BallotIcon size={18} />
                </div>
                <div className="stack-xs" style={{ gap: 2 }}>
                  <span style={{ fontWeight: 500 }}>إظهار التصويتات</span>
                  <span className="text-muted">
                    عرض تفاصيل من صوّت لمن بعد التصويت
                  </span>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.showVotes}
                aria-label="إظهار التصويتات"
                className={`switch ${settings.showVotes ? 'checked' : ''}`}
                onClick={() => update({ showVotes: !settings.showVotes })}
              >
                <span className="switch-thumb" />
              </button>
            </div>
          )}

          <div className="rule-row">
            <div className="rule-row-meta">
              <div className="rule-icon-box">
                <RoleCrest role="doctor" size={18} />
              </div>
              <div className="stack-xs" style={{ gap: 2 }}>
                <span style={{ fontWeight: 500 }}>منع تكرار حماية الطبيب</span>
                <span className="text-muted">
                  لا يحمي الطبيب نفس اللاعب ليلتين متتاليتين
                </span>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.preventConsecutiveDoctorSave}
              aria-label="منع تكرار حماية الطبيب"
              className={`switch ${settings.preventConsecutiveDoctorSave ? 'checked' : ''}`}
              onClick={() =>
                update({
                  preventConsecutiveDoctorSave:
                    !settings.preventConsecutiveDoctorSave,
                })
              }
            >
              <span className="switch-thumb" />
            </button>
          </div>

          <div className="surface-card stack-sm">
            <div className="row-center">
              <ClockIcon size={18} />
              <span style={{ fontWeight: 500 }}>مؤقّت مرحلة النقاش</span>
            </div>
            <div className="segment-row">
              {DISCUSSION_OPTIONS.map((opt) => (
                <button
                  key={opt.seconds}
                  type="button"
                  className={`segment-btn ${
                    settings.discussionSeconds === opt.seconds ? 'active' : ''
                  }`}
                  style={{ fontSize: 13 }}
                  onClick={() => update({ discussionSeconds: opt.seconds })}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        <div className="screen-footer">
          <button
            type="button"
            className="btn btn-primary btn-full"
            onClick={onContinue}
          >
            إدخال أسماء اللاعبين
          </button>
        </div>
      </main>

      <RoleModal roleId={infoRole} onClose={() => setInfoRole(null)} />
    </>
  );
};

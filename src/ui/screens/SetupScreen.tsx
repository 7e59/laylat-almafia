import React, { useState } from 'react';
import { APP_CONFIG } from '../../config/app';
import {
  countRoleSlots,
  getMaxMafiaForPlayers,
  sanitizeSettings,
} from '../../engine/gameEngine';
import { ROLES, SPECIAL_ROLE_ORDER } from '../../engine/roles';
import type { GameSettings, RoleId, SpecialRoleId } from '../../engine/types';
import { RoleModal } from '../components/RoleModal';
import { TopBar } from '../components/TopBar';
import {
  BallotIcon,
  ChevronDownIcon,
  ClockIcon,
  EyeIcon,
  InfoIcon,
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
      const isMafiaRole = roleId === 'godfather' || roleId === 'spy';
      if (isMafiaRole && slots.mafiaSpecials >= settings.mafiaCount) {
        return;
      }
      if (!isMafiaRole && slots.citizensRemaining <= 0) {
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
              المواطنون الأساسيون المتبقون: {slots.citizensRemaining}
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
              const isMafiaRole = roleId === 'godfather' || roleId === 'spy';
              const disabled =
                !isOn &&
                ((isMafiaRole && slots.mafiaSpecials >= settings.mafiaCount) ||
                  (!isMafiaRole && slots.citizensRemaining <= 0));

              return (
                <div
                  key={roleId}
                  className={`role-card ${isOn ? 'active' : ''}`}
                  style={disabled ? { opacity: 0.5 } : undefined}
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

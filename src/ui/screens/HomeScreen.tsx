import React, { useState } from 'react';
import { APP_CONFIG } from '../../config/app';
import { ALL_ROLE_ORDER, ROLES } from '../../engine/roles';
import type { RoleId } from '../../engine/types';
import { BookIcon, RoleCrest } from '../icons/Icons';
import { RoleModal } from '../components/RoleModal';

interface HomeScreenProps {
  onStartSetup: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({ onStartSetup }) => {
  const [showGuide, setShowGuide] = useState(false);
  const [selectedRole, setSelectedRole] = useState<RoleId | null>(null);

  return (
    <main className="screen" style={{ paddingTop: 40, justifyContent: 'space-between' }}>
      <div className="stack-md" style={{ alignItems: 'center', textAlign: 'center', marginTop: 24 }}>
        {/* Original geometric emblem */}
        <div
          style={{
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
          <svg width="48" height="48" viewBox="0 0 48 48" fill="none" aria-hidden="true">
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
          <h1 className="heading-xl" style={{ fontSize: 32 }}>
            {APP_CONFIG.name}
          </h1>
          <p className="text-secondary" style={{ margin: 0, maxWidth: 300 }}>
            {APP_CONFIG.subtitle}
          </p>
        </div>
      </div>

      {showGuide && (
        <section className="surface-card stack-sm" aria-label="دليل الأدوار">
          <div className="row-between">
            <h2 className="section-label">دليل الأدوار العشرة</h2>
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
          بدء لعبة جديدة
        </button>

        <button
          type="button"
          className="btn btn-secondary btn-full"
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
    </main>
  );
};

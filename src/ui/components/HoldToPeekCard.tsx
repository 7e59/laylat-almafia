import React, { useState } from 'react';
import { playCardPeek } from '../../audio/soundEngine';
import { ROLES } from '../../engine/roles';
import type { RoleId } from '../../engine/types';
import { EyeIcon, RoleCrest } from '../icons/Icons';

interface HoldToPeekCardProps {
  roleId: RoleId;
  playerName: string;
  teammates?: { id: string; name: string; role: RoleId }[];
  loverPartnerName?: string;
  isSilencedToday?: boolean;
  isMayorRevealed?: boolean;
  sniperShotUsed?: boolean;
  compact?: boolean;
}

const NOIR_ICON_SRC =
  typeof window !== 'undefined'
    ? new URL('icon-192.png', window.location.href).href
    : './icon-192.png';

/**
 * Secret Role Card with smooth 3D Hold-to-Peek flip.
 * Stays face-down by default and ONLY flips open while the player holds down their finger/pointer.
 */
export const HoldToPeekCard: React.FC<HoldToPeekCardProps> = ({
  roleId,
  playerName,
  teammates = [],
  loverPartnerName,
  isSilencedToday = false,
  isMayorRevealed = false,
  sniperShotUsed = false,
  compact = false,
}) => {
  const [peeking, setPeeking] = useState(false);
  const role = ROLES[roleId];

  const startPeek = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore synthetic events
    }
    if (!peeking) {
      playCardPeek();
      setPeeking(true);
    }
  };

  const endPeek = (e: React.PointerEvent<HTMLDivElement>) => {
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    setPeeking(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (!peeking) {
        playCardPeek();
        setPeeking(true);
      }
    }
  };

  const handleKeyUp = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setPeeking(false);
    }
  };

  return (
    <div
      className={`hold-peek-scene ${compact ? 'compact' : ''}`}
      onPointerDown={startPeek}
      onPointerUp={endPeek}
      onPointerLeave={endPeek}
      onPointerCancel={endPeek}
      onKeyDown={handleKeyDown}
      onKeyUp={handleKeyUp}
      onBlur={() => setPeeking(false)}
      onContextMenu={(e) => e.preventDefault()}
      role="button"
      tabIndex={0}
      aria-label="اضغط مطولاً لكشف بطاقة دورك السرية"
      aria-pressed={peeking}
    >
      <div className={`hold-peek-card ${peeking ? 'is-flipped' : ''}`}>
        {/* Front (Hidden Noir Cover) */}
        <div className="hold-peek-face hold-peek-front">
          <div className="peek-inner-frame" />
          <div className="row-center" style={{ gap: 12 }}>
            <img
              src={NOIR_ICON_SRC}
              alt="ليلة المافيا"
              width={compact ? 42 : 52}
              height={compact ? 42 : 52}
              draggable={false}
              style={{
                borderRadius: 12,
                objectFit: 'cover',
                flexShrink: 0,
                border: '1px solid var(--brass-border)',
              }}
            />
            <div className="stack-xs" style={{ gap: 2, textAlign: 'start' }}>
              <span className="text-muted" style={{ fontSize: 12 }}>
                بطاقة <bdi>{playerName}</bdi> السرية
              </span>
              <span className="row-center" style={{ gap: 6, color: 'var(--brass)', fontWeight: 600, fontSize: 14 }}>
                <EyeIcon size={16} />
                <span>اضغط مطولاً لكشف دورك</span>
              </span>
            </div>
          </div>
          {isSilencedToday && (
            <span className="team-tag mafia" style={{ fontSize: 11.5 }}>
              مُخرَس اليوم
            </span>
          )}
        </div>

        {/* Back (Revealed Secret Role) */}
        <div className="hold-peek-face hold-peek-back">
          <div className="peek-inner-frame" />
          <div className="row-between" style={{ width: '100%', gap: 10 }}>
            <div className="row-center" style={{ gap: 10 }}>
              <div
                className="role-crest-box"
                style={{
                  width: 40,
                  height: 40,
                  borderColor: 'var(--brass-border)',
                  backgroundColor: 'var(--brass-soft)',
                }}
              >
                <RoleCrest role={roleId} size={20} />
              </div>
              <div className="stack-xs" style={{ gap: 2, textAlign: 'start' }}>
                <span className="heading-lg" style={{ fontSize: 18 }}>
                  {role.name}
                </span>
                <span className={`team-tag ${role.team}`} style={{ alignSelf: 'flex-start' }}>
                  {role.teamLabel}
                </span>
              </div>
            </div>
            <span className="text-muted" style={{ fontSize: 11.5 }}>
              ارفع إصبعك للإخفاء
            </span>
          </div>

          <p className="text-secondary" style={{ margin: '6px 0 0', fontSize: 13, lineHeight: 1.55, textAlign: 'start' }}>
            {role.shortDesc}
          </p>

          {roleId === 'sniper' && (
            <span className="text-muted" style={{ fontSize: 12, color: sniperShotUsed ? 'var(--text-muted)' : 'var(--brass)' }}>
              {sniperShotUsed ? 'تم استخدام رصاصتك الوحيدة' : 'لديك رصاصة واحدة متاحة ليلاً'}
            </span>
          )}

          {roleId === 'mayor' && isMayorRevealed && (
            <span className="text-muted" style={{ fontSize: 12, color: 'var(--brass)' }}>
              تم كشف هويتك كعمدة — صوتك يُحسب بصوتين
            </span>
          )}

          {teammates.length > 0 && (
            <div className="text-secondary" style={{ fontSize: 12.5, color: '#f08a8a', textAlign: 'start' }}>
              فريقك:{' '}
              {teammates.map((t, i) => (
                <span key={t.id}>
                  {i > 0 ? '، ' : ''}
                  <bdi>{t.name}</bdi> ({ROLES[t.role].name})
                </span>
              ))}
            </div>
          )}

          {loverPartnerName && (
            <div className="text-secondary" style={{ fontSize: 12.5, color: 'var(--brass)', textAlign: 'start' }}>
              شريكك (العفوين): <bdi>{loverPartnerName}</bdi>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

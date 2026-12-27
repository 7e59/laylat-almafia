import React, { useRef, useState } from 'react';
import { ROLES } from '../../engine/roles';
import type { Player } from '../../engine/types';
import { RoleCrest, SwipeUpIcon } from '../icons/Icons';

interface PeekCardProps {
  player: Player;
  teammates: Player[];
  onPeeked: () => void;
}

const MAX_DRAG = 260;
const PEEK_THRESHOLD = 90;

export const PeekCard: React.FC<PeekCardProps> = ({
  player,
  teammates,
  onPeeked,
}) => {
  const [offsetY, setOffsetY] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startYRef = useRef<number | null>(null);
  const notifiedRef = useRef(false);

  const role = ROLES[player.role];

  const markPeeked = () => {
    if (!notifiedRef.current) {
      notifiedRef.current = true;
      onPeeked();
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    startYRef.current = e.clientY;
    setDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || startYRef.current === null) return;
    const delta = startYRef.current - e.clientY; // positive when dragging up
    const clamped = Math.max(0, Math.min(MAX_DRAG, delta));
    setOffsetY(clamped);
    if (clamped >= PEEK_THRESHOLD) {
      markPeeked();
    }
  };

  const handlePointerUp = () => {
    setDragging(false);
    startYRef.current = null;
    setOffsetY(0);
  };

  const handleHoldStart = () => {
    setDragging(true);
    setOffsetY(MAX_DRAG);
    markPeeked();
  };

  const handleHoldEnd = () => {
    setDragging(false);
    setOffsetY(0);
  };

  return (
    <div className="stack-sm" style={{ alignItems: 'center' }}>
      <div className="peek-stage">
        {/* Revealed role layer underneath */}
        <div className="peek-under">
          <div
            className="role-crest-box"
            style={{
              width: 64,
              height: 64,
              borderColor: 'var(--brass-border)',
              backgroundColor: 'var(--brass-soft)',
            }}
          >
            <RoleCrest role={player.role} size={32} />
          </div>

          <span className={`team-tag ${role.team}`}>{role.teamLabel}</span>

          <h2 className="heading-xl" style={{ fontSize: 26 }}>
            {role.name}
          </h2>

          <p className="text-secondary" style={{ margin: 0, fontSize: 15 }}>
            {role.fullDesc}
          </p>

          {teammates.length > 0 && (
            <div
              className="surface-card accent-tint"
              style={{ width: '100%', padding: '10px 12px', marginTop: 4 }}
            >
              <div className="text-muted" style={{ color: '#e46b6b', marginBottom: 4 }}>
                فريقك في المافيا
              </div>
              <div style={{ fontSize: 14, color: 'var(--text-primary)' }}>
                {teammates.map((t, idx) => (
                  <span key={t.id}>
                    {idx > 0 ? '، ' : ''}
                    <bdi>{t.name}</bdi> ({ROLES[t.role].name})
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Draggable cardstock cover */}
        <div
          className="peek-cover"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          style={{
            transform: `translateY(${-offsetY}px)`,
            transition: dragging
              ? 'none'
              : 'transform 220ms cubic-bezier(0.2, 0.8, 0.2, 1)',
          }}
        >
          {/* Original geometric cardstock corner marks */}
          <div className="row-between" style={{ width: '100%', color: 'var(--brass)', opacity: 0.7 }}>
            <span className="tabular" style={{ fontSize: 13, fontWeight: 600 }}>
              {player.seatNumber}
            </span>
            <span className="text-muted" style={{ fontSize: 12 }}>
              بطاقة سرية
            </span>
          </div>

          {/* Center geometric emblem */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 16,
            }}
          >
            <svg
              width="128"
              height="128"
              viewBox="0 0 128 128"
              fill="none"
              aria-hidden="true"
            >
              <rect
                x="14"
                y="14"
                width="100"
                height="100"
                rx="16"
                stroke="rgba(198, 159, 89, 0.28)"
                strokeWidth="1.5"
              />
              <rect
                x="26"
                y="26"
                width="76"
                height="76"
                rx="10"
                stroke="rgba(198, 159, 89, 0.16)"
                strokeWidth="1"
                strokeDasharray="4 4"
              />
              <path
                d="M64 38L84 64L64 90L44 64L64 38Z"
                stroke="rgba(198, 159, 89, 0.55)"
                strokeWidth="1.5"
              />
              <circle
                cx="64"
                cy="64"
                r="8"
                stroke="rgba(200, 55, 55, 0.7)"
                strokeWidth="1.5"
              />
            </svg>
            <div style={{ textAlign: 'center' }}>
              <div className="text-muted" style={{ marginBottom: 4 }}>
                دور اللاعب
              </div>
              <div className="heading-lg">
                <bdi>{player.name}</bdi>
              </div>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <div className="row-center text-secondary" style={{ fontSize: 14 }}>
              <SwipeUpIcon size={16} />
              <span>اسحب البطاقة للأعلى لكشف دورك</span>
            </div>
            <div className="peek-handle" />
          </div>
        </div>
      </div>

      {/* Accessible hold-to-peek alternative */}
      <button
        type="button"
        className="btn btn-ghost"
        style={{ minHeight: 40, fontSize: 14 }}
        onPointerDown={handleHoldStart}
        onPointerUp={handleHoldEnd}
        onPointerLeave={handleHoldEnd}
        onPointerCancel={handleHoldEnd}
      >
        أو اضغط مطولاً لمعاينة الدور
      </button>
    </div>
  );
};

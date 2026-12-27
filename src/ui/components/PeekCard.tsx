import React, { useRef, useState } from 'react';
import { playCardPeek } from '../../audio/soundEngine';
import { ROLES } from '../../engine/roles';
import type { Player } from '../../engine/types';
import { RoleCrest, SwipeUpIcon } from '../icons/Icons';

interface PeekCardProps {
  player: Player;
  teammates: Player[];
  loverPartner?: Player | null;
  onPeeked: () => void;
}

const MAX_DRAG = 370;
const PEEK_THRESHOLD = 85;

export const PeekCard: React.FC<PeekCardProps> = ({
  player,
  teammates,
  loverPartner,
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
      playCardPeek();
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
    const delta = startYRef.current - e.clientY;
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
    <div className="stack-md" style={{ alignItems: 'center', width: '100%' }}>
      <div className="peek-stage">
        <div className="peek-under">
          <div className="peek-inner-frame" />
          <div
            className="role-crest-box"
            style={{
              width: 52,
              height: 52,
              borderColor: 'var(--brass-border)',
              backgroundColor: 'var(--brass-soft)',
            }}
          >
            <RoleCrest role={player.role} size={26} />
          </div>

          <span className={`team-tag ${role.team}`}>{role.teamLabel}</span>

          <h2 className="heading-xl" style={{ fontSize: 28 }}>
            {role.name}
          </h2>

          <p className="text-secondary" style={{ margin: 0, fontSize: 14, lineHeight: 1.6 }}>
            {role.fullDesc}
          </p>

          {teammates.length > 0 && (
            <div
              className="surface-card accent-tint"
              style={{ width: '100%', padding: '8px 12px', marginTop: 2 }}
            >
              <div className="text-muted" style={{ color: '#e46b6b', marginBottom: 2 }}>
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

          {loverPartner && (
            <div
              className="surface-card brass-tint"
              style={{ width: '100%', padding: '8px 12px', marginTop: 2 }}
            >
              <div className="text-muted" style={{ color: 'var(--brass)', marginBottom: 2 }}>
                شريكك (العفوين)
              </div>
              <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-primary)' }}>
                <bdi>{loverPartner.name}</bdi>
              </div>
            </div>
          )}
        </div>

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
          <div className="peek-inner-frame" />
          <div className="row-between" style={{ width: '100%', color: 'var(--brass)', opacity: 0.78 }}>
            <span className="tabular" style={{ fontSize: 13, fontWeight: 600 }}>
              مقعد {player.seatNumber}
            </span>
            <span className="text-muted" style={{ fontSize: 12 }}>
              بطاقة سرية
            </span>
          </div>

          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 16,
            }}
          >
            <svg
              width="92"
              height="92"
              viewBox="0 0 48 48"
              fill="none"
              aria-hidden="true"
              style={{ color: 'var(--brass)' }}
            >
              <path
                d="M15.5 22L18 11.5C18.5 9.8 20.5 9.2 22.2 10.2L24 11.3L25.8 10.2C27.5 9.2 29.5 9.8 30 11.5L32.5 22"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M16.1 19.6H31.9"
                stroke="var(--accent)"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <path
                d="M8.5 23.2C14.5 21.4 33.5 21.4 39.5 23.2"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
              <path
                d="M15 38L19.5 29.5L24 35.5L28.5 29.5L33 38"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M24 35.5V39"
                stroke="var(--accent)"
                strokeWidth="1.4"
                strokeLinecap="round"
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

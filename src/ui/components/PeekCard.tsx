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

const MAX_DRAG = 444;
const PEEK_THRESHOLD = 40;
const NOIR_ICON_SRC =
  typeof window !== 'undefined'
    ? new URL('icon-192.png', window.location.href).href
    : './icon-192.png';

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
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore synthetic pointer events
    }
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

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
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
      <div className="peek-stage" style={{ overflow: 'hidden' }}>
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
            opacity: offsetY > 260 ? Math.max(0, 1 - (offsetY - 260) / 140) : 1,
            transition: dragging
              ? 'none'
              : 'transform 220ms cubic-bezier(0.2, 0.8, 0.2, 1), opacity 180ms ease-out',
          }}
        >
          <div className="peek-inner-frame" />
          <div
            className="row-between"
            style={{
              width: '100%',
              color: 'var(--brass)',
              opacity: Math.max(0, 0.78 * (1 - offsetY / 40)),
              transition: dragging ? 'none' : 'opacity 160ms ease-out',
            }}
          >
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
            <img
              src={NOIR_ICON_SRC}
              alt="ليلة المافيا"
              width={96}
              height={96}
              loading="eager"
              decoding="sync"
              draggable={false}
              style={{
                display: 'block',
                width: 96,
                height: 96,
                borderRadius: 22,
                objectFit: 'cover',
                opacity: Math.max(0, 1 - offsetY / 180),
                transition: dragging ? 'none' : 'opacity 180ms ease-out',
              }}
            />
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

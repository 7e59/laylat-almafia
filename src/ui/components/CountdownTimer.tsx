import React, { useEffect, useState } from 'react';
import { playReactionPop } from '../../audio/soundEngine';
import { LIVE_REACTION_LABELS, type LiveReactionId } from '../../network/roomProtocol';
import { ClockIcon } from '../icons/Icons';

/**
 * Computes remaining whole seconds from a target timestamp.
 */
export function getRemainingSeconds(endsAt: number, now = Date.now()): number {
  return Math.max(0, Math.ceil((endsAt - now) / 1000));
}

export function formatMmSs(totalSec: number): string {
  const safe = Math.max(0, totalSec);
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * Self-contained 1-second countdown timer so parent screens (like RoomScreen)
 * do NOT re-render every second.
 */
export const CountdownBadge: React.FC<{
  endsAt: number;
  suffix?: string;
  className?: string;
  style?: React.CSSProperties;
}> = ({ endsAt, suffix = 'ث', className = 'tabular', style }) => {
  const [rem, setRem] = useState(() => getRemainingSeconds(endsAt));

  useEffect(() => {
    setRem(getRemainingSeconds(endsAt));
    const id = window.setInterval(() => {
      const next = getRemainingSeconds(endsAt);
      setRem(next);
      if (next <= 0) {
        window.clearInterval(id);
      }
    }, 500);
    return () => window.clearInterval(id);
  }, [endsAt]);

  return (
    <span className={className} style={style}>
      {rem} {suffix}
    </span>
  );
};

export const DiscussionCountdownBox: React.FC<{
  endsAt: number;
  isHost: boolean;
  onExtend: () => void;
}> = ({ endsAt, isHost, onExtend }) => {
  const [rem, setRem] = useState(() => getRemainingSeconds(endsAt));

  useEffect(() => {
    setRem(getRemainingSeconds(endsAt));
    const id = window.setInterval(() => {
      const next = getRemainingSeconds(endsAt);
      setRem(next);
      if (next <= 0) window.clearInterval(id);
    }, 500);
    return () => window.clearInterval(id);
  }, [endsAt]);

  return (
    <div
      className="timer-box"
      style={
        rem > 0 && rem <= 10
          ? {
              borderColor: 'var(--accent-border)',
              backgroundColor: 'var(--accent-soft)',
            }
          : undefined
      }
    >
      <div className="row-center">
        <ClockIcon size={18} />
        <span className={`timer-value ${rem <= 10 ? 'low' : ''}`} dir="ltr">
          {formatMmSs(rem)}
        </span>
      </div>
      {isHost && (
        <button
          type="button"
          className="btn btn-ghost"
          style={{ minHeight: 44, paddingInline: 12, fontSize: 13 }}
          onClick={onExtend}
        >
          +30 ث
        </button>
      )}
    </div>
  );
};

export const DefenseCountdownCard: React.FC<{
  playerName: string;
  endsAt: number;
  isHost: boolean;
  onStop: () => void;
}> = ({ playerName, endsAt, isHost, onStop }) => {
  const [rem, setRem] = useState(() => getRemainingSeconds(endsAt));

  useEffect(() => {
    setRem(getRemainingSeconds(endsAt));
    const id = window.setInterval(() => {
      const next = getRemainingSeconds(endsAt);
      setRem(next);
      if (next <= 0) window.clearInterval(id);
    }, 500);
    return () => window.clearInterval(id);
  }, [endsAt]);

  return (
    <div className="surface-card accent-tint row-between" style={{ padding: '12px 14px' }}>
      <div className="stack-xs" style={{ gap: 2 }}>
        <span style={{ fontWeight: 600, fontSize: 14, color: '#f08a8a' }}>
          وقت دفاع: <bdi>{playerName}</bdi>
        </span>
        <span className="text-muted">
          {rem > 0 ? 'يتحدث المتهم وحده للدفاع عن نفسه' : 'انتهى وقت الدفاع'}
        </span>
      </div>
      <div className="row-center" style={{ gap: 8 }}>
        <span className="heading-lg tabular">{rem} ث</span>
        {isHost && (
          <button
            type="button"
            className="btn btn-ghost"
            style={{ minHeight: 44, paddingInline: 12, fontSize: 12.5 }}
            onClick={onStop}
          >
            إنهاء
          </button>
        )}
      </div>
    </div>
  );
};

/**
 * Self-contained Live Reactions bar with its own 3-second cooldown timer.
 * Works reliably even when discussionEndsAt === null (no discussion timer).
 */
export const LiveReactionsBar: React.FC<{
  onSend: (reactionId: LiveReactionId) => void;
  cooldownMs?: number;
}> = ({ onSend, cooldownMs = 3000 }) => {
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [remSec, setRemSec] = useState(0);

  useEffect(() => {
    if (cooldownUntil <= Date.now()) {
      setRemSec(0);
      return;
    }
    setRemSec(getRemainingSeconds(cooldownUntil));
    const id = window.setInterval(() => {
      const next = getRemainingSeconds(cooldownUntil);
      setRemSec(next);
      if (next <= 0) {
        window.clearInterval(id);
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [cooldownUntil]);

  const cooling = remSec > 0;

  return (
    <div className="surface-card stack-xs" style={{ padding: '10px 12px' }}>
      <div className="row-between">
        <span className="text-muted" style={{ fontSize: 12 }}>
          رد فعل سريع لشاشة التلفزيون (مجهول الهوية)
        </span>
        {cooling && (
          <span className="text-muted tabular" style={{ fontSize: 11.5 }}>
            {remSec}ث
          </span>
        )}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
        {(['suspect', 'acting', 'strong_defense', 'liar'] as LiveReactionId[]).map((rxId) => (
          <button
            key={rxId}
            type="button"
            className="btn btn-secondary"
            disabled={cooling}
            style={{
              minHeight: 44,
              paddingInline: 8,
              fontSize: 13,
              borderColor: 'var(--brass-border)',
              opacity: cooling ? 0.55 : 1,
            }}
            onClick={() => {
              if (Date.now() < cooldownUntil) return;
              playReactionPop();
              setCooldownUntil(Date.now() + cooldownMs);
              onSend(rxId);
            }}
          >
            {LIVE_REACTION_LABELS[rxId]}
          </button>
        ))}
      </div>
    </div>
  );
};

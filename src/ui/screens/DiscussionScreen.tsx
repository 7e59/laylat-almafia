import React, { useEffect, useRef, useState } from 'react';
import {
  playAlert,
  playConfirm,
  playCountdownTick,
  playHeartbeatTick,
  triggerHeartbeatHaptic,
} from '../../audio/soundEngine';
import type { ChaosEvent, Player } from '../../engine/types';
import { TopBar } from '../components/TopBar';
import { ChatIcon, ClockIcon, SkullIcon, SunIcon } from '../icons/Icons';

interface DiscussionScreenProps {
  round: number;
  players: Player[];
  mutedPlayerIdToday: string | null;
  chaosEvent: ChaosEvent | null;
  discussionSeconds: number;
  onStartVoting: () => void;
  onExit: () => void;
}

function formatSeconds(total: number): string {
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

type SuspicionMark = 'none' | 'suspect' | 'clear';

export const DiscussionScreen: React.FC<DiscussionScreenProps> = ({
  round,
  players,
  mutedPlayerIdToday,
  chaosEvent,
  discussionSeconds,
  onStartVoting,
  onExit,
}) => {
  const effectiveInitialSec =
    chaosEvent?.id === 'quick_trial' && discussionSeconds > 0
      ? Math.max(30, Math.floor(discussionSeconds / 2))
      : discussionSeconds;

  const [remaining, setRemaining] = useState(effectiveInitialSec);
  const [running, setRunning] = useState(effectiveInitialSec > 0);
  const [marks, setMarks] = useState<Record<string, SuspicionMark>>({});
  const [defenseTarget, setDefenseTarget] = useState<Player | null>(null);
  const [defenseRemaining, setDefenseRemaining] = useState(0);
  const wasRunningBeforeDefenseRef = useRef(false);

  const startDefense = (player: Player) => {
    playConfirm();
    triggerHeartbeatHaptic();
    if (!defenseTarget) {
      wasRunningBeforeDefenseRef.current = running;
      if (running) setRunning(false);
    }
    setDefenseTarget(player);
    setDefenseRemaining(20);
  };

  const endDefense = () => {
    setDefenseTarget(null);
    setDefenseRemaining(0);
    if (wasRunningBeforeDefenseRef.current && remaining > 0) {
      setRunning(true);
    }
    wasRunningBeforeDefenseRef.current = false;
  };

  useEffect(() => {
    if (!defenseTarget || defenseRemaining <= 0) return;
    const id = window.setInterval(() => {
      setDefenseRemaining((prev) => {
        if (prev <= 1) {
          playAlert();
          if (wasRunningBeforeDefenseRef.current) {
            setRunning(true);
            wasRunningBeforeDefenseRef.current = false;
          }
          return 0;
        }
        if (prev <= 10) {
          playHeartbeatTick(prev);
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [defenseTarget, defenseRemaining]);

  const cycleMark = (playerId: string) => {
    setMarks((prev) => {
      const cur = prev[playerId] ?? 'none';
      const next: SuspicionMark =
        cur === 'none' ? 'suspect' : cur === 'suspect' ? 'clear' : 'none';
      return { ...prev, [playerId]: next };
    });
  };

  useEffect(() => {
    if (!running || remaining <= 0) return;
    const id = window.setInterval(() => {
      setRemaining((prev) => {
        if (prev <= 1) {
          setRunning(false);
          playAlert();
          return 0;
        }
        const next = prev - 1;
        if (next <= 10 && next > 0) {
          playCountdownTick();
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, remaining]);

  const aliveCount = players.filter((p) => p.alive).length;

  return (
    <>
      <TopBar
        startSlot={<span className="text-secondary tabular">الجولة {round}</span>}
        endSlot={
          <span className="phase-badge">
            <SunIcon size={15} />
            <span>مرحلة النقاش</span>
          </span>
        }
        onExit={onExit}
      />

      <main className="screen" style={{ paddingTop: 16 }}>
        <div
          className="stack-xs"
          style={{ alignItems: 'center', textAlign: 'center' }}
        >
          <div style={{ color: 'var(--text-secondary)' }}>
            <ChatIcon size={28} />
          </div>
          <h1 className="heading-xl">ناقشوا فيما بينكم</h1>
          <p className="text-secondary" style={{ margin: 0 }}>
            من تعتقدون أنه المافيا؟ ({aliveCount} {aliveCount >= 11 ? 'لاعباً حياً' : 'لاعبين أحياء'})
          </p>
        </div>

        {chaosEvent && (
          <div className="surface-card brass-tint" style={{ padding: '10px 14px' }}>
            <div style={{ fontWeight: 600, fontSize: 14, color: 'var(--brass)' }}>
              حدث اليوم: {chaosEvent.title}
            </div>
            <span className="text-muted">{chaosEvent.description}</span>
          </div>
        )}

        {defenseTarget && (
          <div className="surface-card accent-tint row-between" style={{ padding: '12px 14px' }}>
            <div className="stack-xs" style={{ gap: 2 }}>
              <span style={{ fontWeight: 600, fontSize: 14, color: '#f08a8a' }}>
                وقت الدفاع: <bdi>{defenseTarget.name}</bdi>
              </span>
              <span className="text-muted">
                {defenseRemaining > 0 ? 'يتكلم وحده الآن' : 'انتهى وقت الدفاع'}
              </span>
            </div>
            <div className="row-center">
              <span className="timer-value low tabular" style={{ fontSize: 22 }}>
                {defenseRemaining} ث
              </span>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ minHeight: 34, paddingInline: 10, fontSize: 12 }}
                onClick={endDefense}
              >
                إنهاء
              </button>
            </div>
          </div>
        )}

        {effectiveInitialSec > 0 && (
          <div
            className="timer-box"
            style={
              remaining > 0 && remaining <= 10
                ? { borderColor: 'var(--accent-border)', backgroundColor: 'var(--accent-soft)' }
                : undefined
            }
          >
            <div className="row-center">
              <ClockIcon size={18} />
              <span
                className={`timer-value ${remaining <= 10 ? 'low' : ''}`}
                dir="ltr"
              >
                {formatSeconds(remaining)}
              </span>
            </div>
            <div className="row-center">
              <button
                type="button"
                className="btn btn-ghost"
                style={{ minHeight: 36, paddingInline: 10, fontSize: 13 }}
                onClick={() => {
                  playConfirm();
                  setRemaining((prev) => prev + 30);
                  setRunning(true);
                }}
              >
                +30 ث
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ minHeight: 36, paddingInline: 10, fontSize: 13 }}
                onClick={() => setRunning((r) => !r)}
                disabled={remaining === 0}
              >
                {running ? 'إيقاف' : 'استئناف'}
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ minHeight: 36, paddingInline: 10, fontSize: 13 }}
                onClick={() => {
                  setRemaining(discussionSeconds);
                  setRunning(true);
                }}
              >
                إعادة
              </button>
            </div>
          </div>
        )}

        <div className="stack-xs">
          <span className="text-muted" style={{ textAlign: 'center' }}>
            المس اسم أي لاعب لوضع علامة نقاش (مشتبه به / بريء)
          </span>
          {players.map((p) => {
            const mark = marks[p.id] ?? 'none';
            const isMutedToday = mutedPlayerIdToday === p.id && p.alive;
            if (!p.alive) {
              return (
                <div key={p.id} className="player-row dead">
                  <div className="player-row-start">
                    <span className="seat-badge" style={{ width: 32, height: 32, fontSize: 13 }}>
                      {p.seatNumber}
                    </span>
                    <span className="player-name">
                      <bdi>{p.name}</bdi>
                    </span>
                  </div>
                  <span className="row-center text-muted" aria-label="مُقصى">
                    <SkullIcon size={16} />
                  </span>
                </div>
              );
            }
            return (
              <button
                key={p.id}
                type="button"
                className="player-row selectable"
                style={isMutedToday ? { borderColor: 'var(--brass-border)' } : undefined}
                onClick={() => cycleMark(p.id)}
              >
                <div className="player-row-start">
                  <span className="seat-badge" style={{ width: 32, height: 32, fontSize: 13 }}>
                    {p.seatNumber}
                  </span>
                  <span className="player-name">
                    <bdi>{p.name}</bdi>
                  </span>
                </div>
                <div className="row-center">
                  {isMutedToday && (
                    <span className="team-tag neutral">مُخرَس هذا النهار</span>
                  )}
                  {mark === 'suspect' && (
                    <span className="team-tag mafia">مشتبه به</span>
                  )}
                  {mark === 'clear' && (
                    <span className="team-tag citizens">بريء</span>
                  )}
                  {!isMutedToday && (
                    <span
                      role="button"
                      tabIndex={0}
                      className="btn btn-ghost"
                      style={{ minHeight: 30, paddingInline: 8, fontSize: 11 }}
                      onClick={(e) => {
                        e.stopPropagation();
                        startDefense(p);
                      }}
                    >
                      دفاع 20ث
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        <div className="screen-footer">
          <button
            type="button"
            className="btn btn-primary btn-full"
            onClick={onStartVoting}
          >
            ابدأ التصويت
          </button>
        </div>
      </main>
    </>
  );
};

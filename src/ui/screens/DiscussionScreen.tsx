import React, { useEffect, useState } from 'react';
import { playAlert } from '../../audio/soundEngine';
import type { Player } from '../../engine/types';
import { TopBar } from '../components/TopBar';
import { ChatIcon, ClockIcon, SkullIcon, SunIcon } from '../icons/Icons';

interface DiscussionScreenProps {
  round: number;
  players: Player[];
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
  discussionSeconds,
  onStartVoting,
  onExit,
}) => {
  const [remaining, setRemaining] = useState(discussionSeconds);
  const [running, setRunning] = useState(discussionSeconds > 0);
  const [marks, setMarks] = useState<Record<string, SuspicionMark>>({});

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
        return prev - 1;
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
            من تعتقدون أنه المافيا؟ ({aliveCount} لاعبين أحياء)
          </p>
        </div>

        {discussionSeconds > 0 && (
          <div className="timer-box">
            <div className="row-center">
              <ClockIcon size={18} />
              <span
                className={`timer-value ${remaining <= 20 ? 'low' : ''}`}
                dir="ltr"
              >
                {formatSeconds(remaining)}
              </span>
            </div>
            <div className="row-center">
              <button
                type="button"
                className="btn btn-ghost"
                style={{ minHeight: 36, paddingInline: 12, fontSize: 13 }}
                onClick={() => setRunning((r) => !r)}
                disabled={remaining === 0}
              >
                {running ? 'إيقاف مؤقت' : 'استئناف'}
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ minHeight: 36, paddingInline: 12, fontSize: 13 }}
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
                {mark === 'suspect' && (
                  <span className="team-tag mafia">مشتبه به</span>
                )}
                {mark === 'clear' && (
                  <span className="team-tag citizens">بريء</span>
                )}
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

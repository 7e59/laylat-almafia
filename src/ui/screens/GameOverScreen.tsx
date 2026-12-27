import React from 'react';
import { ROLES } from '../../engine/roles';
import type { Player, WinnerInfo } from '../../engine/types';
import { TopBar } from '../components/TopBar';
import { RoleCrest, SkullIcon, TrophyIcon } from '../icons/Icons';

interface GameOverScreenProps {
  winner: WinnerInfo;
  players: Player[];
  roundsPlayed: number;
  onPlayAgainSameNames: () => void;
  onEditSettings: () => void;
}

export const GameOverScreen: React.FC<GameOverScreenProps> = ({
  winner,
  players,
  roundsPlayed,
  onPlayAgainSameNames,
  onEditSettings,
}) => {
  const bannerClass =
    winner.type === 'mafia'
      ? 'accent-tint'
      : winner.type === 'citizens'
      ? 'success-tint'
      : 'brass-tint';

  return (
    <>
      <TopBar title="نهاية اللعبة" />
      <main className="screen" style={{ paddingTop: 20 }}>
        <div
          className={`surface-card ${bannerClass} stack-sm`}
          style={{ textAlign: 'center', padding: 24, alignItems: 'center' }}
        >
          <div style={{ color: 'var(--brass)' }}>
            <TrophyIcon size={34} />
          </div>
          <h1 className="heading-xl">{winner.title}</h1>
          <p className="text-secondary" style={{ margin: 0 }}>
            {winner.reason}
          </p>
          <span className="text-muted tabular">
            عدد الجولات: {roundsPlayed}
          </span>
        </div>

        <section className="stack-sm">
          <h2 className="section-label">كشف جميع الأدوار</h2>
          <div className="stack-xs">
            {players.map((p) => {
              const role = ROLES[p.role];
              const isWinner = winner.winnerPlayerIds.includes(p.id);
              return (
                <div
                  key={p.id}
                  className="player-row"
                  style={
                    isWinner
                      ? { borderColor: 'var(--brass-border)' }
                      : undefined
                  }
                >
                  <div className="player-row-start">
                    <div
                      className="role-crest-box"
                      style={{ width: 38, height: 38, borderRadius: 8 }}
                    >
                      <RoleCrest role={p.role} size={18} />
                    </div>
                    <div className="stack-xs" style={{ gap: 2 }}>
                      <span className="player-name">
                        <bdi>{p.name}</bdi>
                      </span>
                      <span className="text-muted">
                        {p.alive ? 'على قيد الحياة' : `أُقصي في الجولة ${p.eliminatedRound ?? 1}`}
                      </span>
                    </div>
                  </div>

                  <div className="row-center">
                    {!p.alive && (
                      <span className="text-muted" aria-hidden="true">
                        <SkullIcon size={15} />
                      </span>
                    )}
                    <span className={`team-tag ${role.team}`}>{role.name}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <div className="screen-footer">
          <button
            type="button"
            className="btn btn-primary btn-full"
            onClick={onPlayAgainSameNames}
          >
            لعب جولة جديدة بنفس الأسماء
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-full"
            onClick={onEditSettings}
          >
            تعديل الإعدادات
          </button>
        </div>
      </main>
    </>
  );
};

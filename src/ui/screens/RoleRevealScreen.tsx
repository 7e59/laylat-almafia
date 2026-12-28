import React, { useEffect, useState } from 'react';
import { playConfirm } from '../../audio/soundEngine';
import { getLoverPartner, getMafiaTeammates } from '../../engine/gameEngine';
import type { Player } from '../../engine/types';
import { PeekCard } from '../components/PeekCard';
import { TopBar } from '../components/TopBar';

interface RoleRevealScreenProps {
  players: Player[];
  currentIndex: number;
  onNext: () => void;
  onExit: () => void;
}

export function canAdvanceRoleReveal(hasPeeked: boolean): boolean {
  return hasPeeked;
}

export const RoleRevealScreen: React.FC<RoleRevealScreenProps> = ({
  players,
  currentIndex,
  onNext,
  onExit,
}) => {
  const [hasPeeked, setHasPeeked] = useState(false);
  const player = players[currentIndex];
  const teammates = getMafiaTeammates(players, player.id);
  const loverPartner = getLoverPartner(players, player.id);
  const isLast = currentIndex === players.length - 1;

  useEffect(() => {
    setHasPeeked(false);
  }, [player.id, currentIndex]);

  const handleNext = () => {
    if (!canAdvanceRoleReveal(hasPeeked)) return;
    playConfirm();
    setHasPeeked(false);
    onNext();
  };

  return (
    <>
      <TopBar
        title="كشف الأدوار"
        startSlot={
          <span className="text-muted tabular">
            {currentIndex + 1} من {players.length}
          </span>
        }
        onExit={onExit}
      />

      <main className="screen" style={{ paddingTop: 16 }}>
        <div style={{ textAlign: 'center' }}>
          <span className="text-secondary">
            مرّر الجهاز إلى{' '}
            <strong style={{ color: 'var(--text-primary)' }}>
              <bdi>{player.name}</bdi>
            </strong>
          </span>
        </div>

        <div style={{ marginBlock: 'auto', position: 'relative', zIndex: 1 }}>
          <PeekCard
            key={`${player.id}-${currentIndex}`}
            player={player}
            teammates={teammates}
            loverPartner={loverPartner}
            onPeeked={() => setHasPeeked(true)}
          />
        </div>

        <div className="screen-footer" style={{ zIndex: 25 }}>
          <button
            type="button"
            className={`btn btn-full ${hasPeeked ? 'btn-primary' : 'btn-secondary'}`}
            style={{ touchAction: 'manipulation' }}
            disabled={!hasPeeked}
            onClick={handleNext}
          >
            {isLast ? 'بدء الليلة الأولى' : 'التالي'}
          </button>
        </div>
      </main>
    </>
  );
};

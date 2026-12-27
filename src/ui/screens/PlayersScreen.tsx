import React from 'react';
import { TopBar } from '../components/TopBar';

interface PlayersScreenProps {
  names: string[];
  onChangeName: (index: number, value: string) => void;
  onBack: () => void;
  onStartGame: () => void;
}

export const PlayersScreen: React.FC<PlayersScreenProps> = ({
  names,
  onChangeName,
  onBack,
  onStartGame,
}) => {
  const filledCount = names.filter((n) => n.trim().length > 0).length;
  const allFilled = filledCount === names.length;

  return (
    <>
      <TopBar title="اللاعبون" onBack={onBack} />
      <main className="screen" style={{ paddingTop: 16 }}>
        <div style={{ textAlign: 'center' }}>
          <span className="text-secondary tabular">
            {filledCount} / {names.length} لاعب
          </span>
        </div>

        <div className="stack-sm">
          {names.map((name, index) => (
            <div key={index} className="player-input-row">
              <span className="seat-badge">{index + 1}</span>
              <input
                type="text"
                className="text-input"
                value={name}
                maxLength={24}
                placeholder={`اسم اللاعب ${index + 1}`}
                aria-label={`اسم اللاعب ${index + 1}`}
                onChange={(e) => onChangeName(index, e.target.value)}
              />
            </div>
          ))}
        </div>

        <div className="screen-footer">
          <button
            type="button"
            className="btn btn-primary btn-full"
            disabled={!allFilled}
            onClick={onStartGame}
          >
            ابدأ اللعبة
          </button>
        </div>
      </main>
    </>
  );
};

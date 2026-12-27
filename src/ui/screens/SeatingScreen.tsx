import React from 'react';
import { unlockNarratorAudio } from '../../audio/narrator';
import type { Player } from '../../engine/types';
import { SeatingRing } from '../components/SeatingRing';
import { TopBar } from '../components/TopBar';
import { UsersIcon } from '../icons/Icons';

interface SeatingScreenProps {
  players: Player[];
  onExit: () => void;
  onStart: () => void;
}

export const SeatingScreen: React.FC<SeatingScreenProps> = ({
  players,
  onExit,
  onStart,
}) => {
  return (
    <>
      <TopBar onExit={onExit} />
      <main className="screen" style={{ paddingTop: 16, alignItems: 'center' }}>
        <div
          className="stack-xs"
          style={{ alignItems: 'center', textAlign: 'center' }}
        >
          <div style={{ color: 'var(--brass)' }}>
            <UsersIcon size={28} />
          </div>
          <h1 className="heading-xl">ترتيب الجلسة</h1>
          <p className="text-secondary" style={{ margin: 0, maxWidth: 300 }}>
            اجلسوا بشكل دائري بهذا الترتيب لتسهيل تمرير الجهاز بينكم
          </p>
        </div>

        <div style={{ marginBlock: 'auto', paddingBlock: 12, width: '100%' }}>
          <SeatingRing players={players} />
        </div>

        <div className="screen-footer" style={{ width: '100%' }}>
          <button
            type="button"
            className="btn btn-primary btn-full"
            onClick={() => {
              unlockNarratorAudio();
              onStart();
            }}
          >
            ابدأ توزيع الأدوار
          </button>
        </div>
      </main>
    </>
  );
};

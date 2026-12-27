import React, { useEffect } from 'react';
import { playAlert, playMorning } from '../../audio/soundEngine';
import type { NightOutcome, Player } from '../../engine/types';
import { TopBar } from '../components/TopBar';
import { CheckIcon, SkullIcon, SunriseIcon } from '../icons/Icons';

interface NightResultScreenProps {
  outcome: NightOutcome;
  players: Player[];
  onContinue: () => void;
  onExit: () => void;
}

export const NightResultScreen: React.FC<NightResultScreenProps> = ({
  outcome,
  players,
  onContinue,
  onExit,
}) => {
  const hasKills = outcome.killedPlayerIds.length > 0;

  useEffect(() => {
    if (hasKills) {
      playAlert();
    } else {
      playMorning();
    }
  }, [hasKills, outcome.round]);

  return (
    <>
      <TopBar
        startSlot={<span className="text-secondary tabular">الجولة {outcome.round}</span>}
        onExit={onExit}
      />

      <main
        className="screen"
        style={{ justifyContent: 'center', alignItems: 'center', textAlign: 'center' }}
      >
        <div
          className="role-crest-box"
          style={{
            width: 68,
            height: 68,
            borderRadius: 16,
            borderColor: 'var(--brass-border)',
            backgroundColor: 'var(--brass-soft)',
          }}
        >
          <SunriseIcon size={32} />
        </div>

        <h1 className="heading-xl">نتائج الليلة</h1>

        <div
          className={`surface-card ${hasKills ? 'accent-tint' : 'success-tint'}`}
          style={{ width: '100%', padding: 24 }}
        >
          <div className="stack-sm" style={{ alignItems: 'center' }}>
            <div style={{ color: hasKills ? '#e46b6b' : 'var(--success)' }}>
              {hasKills ? <SkullIcon size={32} /> : <CheckIcon size={32} />}
            </div>

            {hasKills ? (
              outcome.killedPlayerIds.map((id) => {
                const p = players.find((x) => x.id === id);
                if (!p) return null;
                const isSacrifice = id === outcome.sacrificedBodyguardId;
                const isHeartbreak = outcome.heartbrokenLoverIds.includes(id);
                return (
                  <div key={id} className="stack-xs" style={{ gap: 4 }}>
                    <div className="heading-lg" style={{ color: '#f08a8a' }}>
                      {isHeartbreak ? (
                        <>خرج <bdi>{p.name}</bdi></>
                      ) : (
                        <>تم قتل <bdi>{p.name}</bdi></>
                      )}
                    </div>
                    {isSacrifice && (
                      <span className="text-secondary">
                        ضحّى الحارس بنفسه لحماية أحد اللاعبين
                      </span>
                    )}
                    {isHeartbreak && (
                      <span className="text-secondary">
                        خرج حزناً على إقصاء شريكه (العاشقان)
                      </span>
                    )}
                  </div>
                );
              })
            ) : (
              <div className="stack-xs" style={{ gap: 4 }}>
                <div className="heading-lg" style={{ color: 'var(--success)' }}>
                  لم يُقصَ أحد هذه الليلة
                </div>
                <span className="text-secondary">نجا جميع اللاعبين حتى الصباح</span>
              </div>
            )}
          </div>
        </div>

        <button
          type="button"
          className="btn btn-primary btn-full"
          style={{ marginTop: 8 }}
          onClick={onContinue}
        >
          متابعة
        </button>
      </main>
    </>
  );
};

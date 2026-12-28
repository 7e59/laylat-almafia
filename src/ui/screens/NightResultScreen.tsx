import React, { useEffect } from 'react';
import { playNarratorClip, stopNarrator } from '../../audio/narrator';
import { playAlert, playMorning } from '../../audio/soundEngine';
import { ROLES } from '../../engine/roles';
import type { NightOutcome, Player } from '../../engine/types';
import { TopBar } from '../components/TopBar';
import { CheckIcon, SkullIcon, SunriseIcon } from '../icons/Icons';

interface NightResultScreenProps {
  outcome: NightOutcome;
  players: Player[];
  revealNightKilledRole: boolean;
  isVoiceAuto: boolean;
  onContinue: () => void;
  onExit: () => void;
}

export const NightResultScreen: React.FC<NightResultScreenProps> = ({
  outcome,
  players,
  revealNightKilledRole,
  isVoiceAuto,
  onContinue,
  onExit,
}) => {
  const hasKills = outcome.killedPlayerIds.length > 0;
  const mutedPlayer = outcome.mutedPlayerId
    ? players.find((p) => p.id === outcome.mutedPlayerId)
    : null;

  useEffect(() => {
    let cancelled = false;
    if (hasKills) {
      playAlert();
    } else {
      playMorning();
    }
    if (isVoiceAuto) {
      const runDawnVoice = async () => {
        await playNarratorClip('morning_wake');
        if (cancelled) return;
        if (mutedPlayer) {
          await playNarratorClip('morning_muted');
        }
      };
      void runDawnVoice();
    }
    return () => {
      cancelled = true;
      stopNarrator();
    };
  }, [hasKills, outcome.round, mutedPlayer?.id, isVoiceAuto]);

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
        <div className="dossier-masthead">
          <SunriseIcon size={16} />
          <span>تقرير الفجر • الليلة {String(outcome.round).padStart(2, '0')}</span>
        </div>

        <h1 className="dossier-headline">
          {hasKills ? 'سقط ضحية قبل الشروق' : 'أشرقت الشمس بسلام'}
        </h1>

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
                const roleDef = ROLES[p.role];
                return (
                  <div key={id} className="stack-xs" style={{ gap: 4, alignItems: 'center' }}>
                    <div className="heading-lg" style={{ color: '#f08a8a' }}>
                      {isHeartbreak ? (
                        <>خرج <bdi>{p.name}</bdi></>
                      ) : (
                        <>تم قتل <bdi>{p.name}</bdi></>
                      )}
                    </div>
                    {revealNightKilledRole && (
                      <span className={`team-tag ${roleDef.team}`}>
                        دوره كان: {roleDef.name}
                      </span>
                    )}
                    {isSacrifice && (
                      <span className="text-secondary">
                        ضحّى الحارس بنفسه لحماية أحد اللاعبين
                      </span>
                    )}
                    {isHeartbreak && (
                      <span className="text-secondary">
                        خرج مع شريكه بعد إقصائه (العفوين)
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

        {outcome.chaosEvent && (
          <div className="surface-card brass-tint" style={{ width: '100%', padding: 16 }}>
            <div style={{ fontWeight: 600, color: 'var(--brass)', marginBottom: 4 }}>
              حدث عشوائي: {outcome.chaosEvent.title}
            </div>
            <span className="text-secondary" style={{ fontSize: 14 }}>
              {outcome.chaosEvent.description}
            </span>
          </div>
        )}

        {mutedPlayer && (
          <div className="surface-card brass-tint" style={{ width: '100%', padding: 16 }}>
            <div style={{ fontWeight: 600, color: 'var(--brass)', marginBottom: 4 }}>
              تم إخراس <bdi>{mutedPlayer.name}</bdi>
            </div>
            <span className="text-secondary" style={{ fontSize: 14 }}>
              يُمنع من الكلام طوال نقاش هذا النهار (يؤشّر بيده فقط)
            </span>
          </div>
        )}

        <div className="screen-footer" style={{ width: '100%' }}>
          <button
            type="button"
            className="btn btn-primary btn-full"
            onClick={onContinue}
          >
            متابعة
          </button>
        </div>
      </main>
    </>
  );
};

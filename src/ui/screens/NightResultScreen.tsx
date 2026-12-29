import React, { useEffect } from 'react';
import { playNarratorSequence, stopNarrator, type NarratorClipId } from '../../audio/narrator';
import { playAlert, playMorning } from '../../audio/soundEngine';
import { ROLES } from '../../engine/roles';
import type { NightOutcome, Player } from '../../engine/types';
import { buildDawnNewspaperHeadline } from '../../utils/dawnNewspaper';
import { TopBar } from '../components/TopBar';
import { CheckIcon, SkullIcon, SunriseIcon } from '../icons/Icons';
import { NoirAvatar } from '../icons/NoirAvatars';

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
  const newspaper = buildDawnNewspaperHeadline(outcome);

  useEffect(() => {
    if (hasKills) {
      playAlert();
    } else {
      playMorning();
    }
    if (isVoiceAuto) {
      const queue: NarratorClipId[] = mutedPlayer
        ? ['morning_wake', 'morning_muted']
        : ['morning_wake'];
      void playNarratorSequence(queue, 500);
    }
    return () => {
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
        <article className="dawn-newspaper">
          <div className="dawn-newspaper-masthead">
            <span className="row-center" style={{ gap: 6 }}>
              <SunriseIcon size={15} />
              <span>جريدة الفجر</span>
            </span>
            <span className="tabular">{newspaper.issueLabel}</span>
          </div>

          <h1 className="dawn-newspaper-headline">{newspaper.headline}</h1>
          <p className="dawn-newspaper-sub">{newspaper.subheadline}</p>

          <div className="dawn-newspaper-rule" />

          <div
            className={`surface-card ${hasKills ? 'accent-tint' : 'success-tint'}`}
            style={{ width: '100%', padding: 20 }}
          >
            <div className="stack-sm" style={{ alignItems: 'center' }}>
              <div style={{ color: hasKills ? '#e46b6b' : 'var(--success)' }}>
                {hasKills ? <SkullIcon size={30} /> : <CheckIcon size={30} />}
              </div>

              {hasKills ? (
                outcome.killedPlayerIds.map((id) => {
                  const p = players.find((x) => x.id === id);
                  if (!p) return null;
                  const isSacrifice = id === outcome.sacrificedBodyguardId;
                  const isHeartbreak = outcome.heartbrokenLoverIds.includes(id);
                  const isSniperRegret = id === outcome.sniperRegretId;
                  const isSniperKill = id === outcome.sniperKilledId;
                  const roleDef = ROLES[p.role];
                  return (
                    <div key={id} className="stack-xs" style={{ gap: 4, alignItems: 'center' }}>
                      <div className="row-center" style={{ gap: 8 }}>
                        <span className="noir-avatar-chip" style={{ width: 32, height: 32 }}>
                          <NoirAvatar avatarId={p.avatarId} fallbackIndex={p.seatNumber - 1} size={18} />
                        </span>
                        <div className="heading-lg" style={{ color: '#f08a8a' }}>
                          {isHeartbreak ? (
                            <>خرج <bdi>{p.name}</bdi></>
                          ) : isSniperRegret ? (
                            <>خرج القنّاص <bdi>{p.name}</bdi> ندماً</>
                          ) : isSniperKill ? (
                            <>سقط <bdi>{p.name}</bdi> برصاصة قنّاص</>
                          ) : (
                            <>تم قتل <bdi>{p.name}</bdi></>
                          )}
                        </div>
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
                      {isSniperRegret && (
                        <span className="text-secondary">
                          أطلق رصاصته الوحيدة على بريء فأُقصي معه في نفس الليلة
                        </span>
                      )}
                      {p.lastWill && (
                        <div
                          className="surface-card brass-tint"
                          style={{ width: '100%', padding: '10px 12px', marginTop: 4 }}
                        >
                          <div className="text-muted" style={{ fontSize: 11.5, color: 'var(--brass)' }}>
                            وصيتي الأخيرة
                          </div>
                          <div style={{ fontSize: 13.5, fontStyle: 'italic' }}>
                            «{p.lastWill}»
                          </div>
                        </div>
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
        </article>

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

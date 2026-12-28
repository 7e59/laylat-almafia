import React, { useState } from 'react';
import { playConfirm } from '../../audio/soundEngine';
import { getAlivePlayers } from '../../engine/gameEngine';
import { ROLES } from '../../engine/roles';
import type {
  DayVoteOutcome,
  GameSettings,
  Player,
} from '../../engine/types';
import { TopBar } from '../components/TopBar';
import { BallotIcon, CheckIcon, RoleCrest, SkullIcon } from '../icons/Icons';

interface VotingScreenProps {
  mode: 'voting' | 'vote_result' | 'hunter_revenge';
  round: number;
  settings: GameSettings;
  players: Player[];
  currentVoterIndex: number;
  runoffCandidateIds: string[] | null;
  outcome: DayVoteOutcome | null;
  pendingHunterId: string | null;
  hasWinner?: boolean;
  onSubmitVote: (targetId: string | null) => void;
  onSubmitQuickVote: (targetId: string | null) => void;
  onContinueAfterVote: () => void;
  onHunterShoot: (targetId: string) => void;
  onExit: () => void;
}

export const VotingScreen: React.FC<VotingScreenProps> = ({
  mode,
  round,
  settings,
  players,
  currentVoterIndex,
  runoffCandidateIds,
  outcome,
  pendingHunterId,
  hasWinner = false,
  onSubmitVote,
  onSubmitQuickVote,
  onContinueAfterVote,
  onHunterShoot,
  onExit,
}) => {
  const alivePlayers = getAlivePlayers(players);
  const currentVoter = alivePlayers[currentVoterIndex];

  const [unlocked, setUnlocked] = useState(false);
  const [selected, setSelected] = useState<string | 'skip' | null>(null);
  const [hunterTarget, setHunterTarget] = useState<string | null>(null);
  const [confirmedHunterTargetId, setConfirmedHunterTargetId] = useState<string | null>(null);

  if (mode === 'hunter_revenge' && pendingHunterId) {
    const hunter = players.find((p) => p.id === pendingHunterId);
    const shotPlayer = confirmedHunterTargetId
      ? players.find((p) => p.id === confirmedHunterTargetId)
      : null;

    if (shotPlayer) {
      const shotRole = ROLES[shotPlayer.role];
      return (
        <>
          <TopBar title="نتيجة انتقام الصياد" onExit={onExit} />
          <main
            className="screen"
            style={{ justifyContent: 'center', alignItems: 'center', textAlign: 'center' }}
          >
            <div className="surface-card accent-tint stack-sm" style={{ width: '100%', padding: 24, alignItems: 'center' }}>
              <div style={{ color: '#e46b6b' }}>
                <RoleCrest role="hunter" size={34} />
              </div>
              <h1 className="heading-xl" style={{ fontSize: 24 }}>
                انتقم الصياد وأقصى <bdi>{shotPlayer.name}</bdi>
              </h1>
              {settings.revealEliminatedRole && (
                <span className={`team-tag ${shotRole.team}`}>
                  دوره كان: {shotRole.name}
                </span>
              )}
              <p className="text-secondary" style={{ margin: 0 }}>
                أطلق الصياد <bdi>{hunter?.name}</bdi> طلقته الأخيرة قبل مغادرة اللعبة
              </p>
            </div>

            <div className="screen-footer" style={{ width: '100%' }}>
              <button
                type="button"
                className="btn btn-primary btn-full"
                onClick={() => {
                  playConfirm();
                  const target = shotPlayer.id;
                  setConfirmedHunterTargetId(null);
                  setHunterTarget(null);
                  onHunterShoot(target);
                }}
              >
                متابعة لليل التالي
              </button>
            </div>
          </main>
        </>
      );
    }

    return (
      <>
        <TopBar title="انتقام الصياد" onExit={onExit} />
        <main className="screen" style={{ paddingTop: 20 }}>
          <div className="surface-card accent-tint stack-xs" style={{ textAlign: 'center' }}>
            <div style={{ marginInline: 'auto', color: 'var(--brass)' }}>
              <RoleCrest role="hunter" size={32} />
            </div>
            <h2 className="heading-lg">
              أُقصي الصياد <bdi>{hunter?.name}</bdi>
            </h2>
            <p className="text-secondary" style={{ margin: 0 }}>
              اختر لاعباً واحداً ليُقصى معك فوراً
            </p>
          </div>

          <div className="stack-xs">
            {alivePlayers.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`player-row selectable ${
                  hunterTarget === p.id ? 'selected' : ''
                }`}
                onClick={() => setHunterTarget(p.id)}
              >
                <span className="player-name">
                  <bdi>{p.name}</bdi>
                </span>
                {hunterTarget === p.id && <CheckIcon size={18} />}
              </button>
            ))}
          </div>

          <div className="screen-footer">
            <button
              type="button"
              className="btn btn-primary btn-full"
              disabled={!hunterTarget}
              onClick={() => {
                if (hunterTarget) {
                  playConfirm();
                  setConfirmedHunterTargetId(hunterTarget);
                }
              }}
            >
              تأكيد الانتقام
            </button>
          </div>
        </main>
      </>
    );
  }

  if (mode === 'vote_result' && outcome) {
    const eliminated = outcome.eliminatedPlayerId
      ? players.find((p) => p.id === outcome.eliminatedPlayerId)
      : null;

    return (
      <>
        <TopBar
          title="نتيجة التصويت"
          startSlot={<span className="text-secondary tabular">الجولة {round}</span>}
          onExit={onExit}
        />
        <main className="screen" style={{ paddingTop: 20 }}>
          <div
            className={`surface-card ${
              eliminated ? 'accent-tint' : 'elevated'
            } stack-sm`}
            style={{ textAlign: 'center', padding: 24 }}
          >
            <div style={{ marginInline: 'auto', color: eliminated ? '#e46b6b' : 'var(--brass)' }}>
              {eliminated ? <SkullIcon size={32} /> : <BallotIcon size={32} />}
            </div>

            {eliminated ? (
              <>
                <h2 className="heading-xl">
                  تم إقصاء <bdi>{eliminated.name}</bdi>
                </h2>
                {settings.revealEliminatedRole && (
                  <div className="stack-xs" style={{ alignItems: 'center' }}>
                    <span className="text-secondary">دوره كان</span>
                    <span className={`team-tag ${ROLES[eliminated.role].team}`}>
                      {ROLES[eliminated.role].name} — {ROLES[eliminated.role].teamLabel}
                    </span>
                  </div>
                )}
                {outcome.heartbrokenLoverIds.map((loverId) => {
                  const lover = players.find((p) => p.id === loverId);
                  if (!lover) return null;
                  return (
                    <p
                      key={loverId}
                      className="text-secondary"
                      style={{ margin: '6px 0 0', color: '#f08a8a' }}
                    >
                      وخرج معه شريكه <bdi>{lover.name}</bdi> (العفوين)
                    </p>
                  );
                })}
              </>
            ) : (
              <>
                <h2 className="heading-xl">لم يُقصَ أحد</h2>
                <p className="text-secondary" style={{ margin: 0 }}>
                  تساوت الأصوات أو فضّل اللاعبون تخطي الإقصاء في هذه الجولة
                </p>
              </>
            )}
          </div>

          {settings.showVotes && !outcome.wasQuickVote && (
            <section className="surface-card stack-sm">
              <h3 className="section-label">تفاصيل الأصوات</h3>
              <div className="stack-xs">
                {outcome.votes.map((v) => {
                  const voter = players.find((p) => p.id === v.voterId);
                  const target = v.targetId
                    ? players.find((p) => p.id === v.targetId)
                    : null;
                  return (
                    <div
                      key={v.voterId}
                      className="row-between"
                      style={{
                        paddingBlock: 6,
                        borderBottom: '1px solid var(--border-subtle)',
                        fontSize: 14,
                      }}
                    >
                      <span>
                        <bdi>{voter?.name}</bdi>
                        {v.weight > 1 ? ' (×2)' : ''}
                      </span>
                      <span className="text-secondary">
                        {target ? (
                          <>
                            صوّت ضد{' '}
                            <strong style={{ color: 'var(--text-primary)' }}>
                              <bdi>{target.name}</bdi>
                            </strong>
                          </>
                        ) : (
                          'تخطى التصويت'
                        )}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          <div className="screen-footer">
            <button
              type="button"
              className="btn btn-primary btn-full"
              onClick={onContinueAfterVote}
            >
              {hasWinner
                ? 'عرض النتيجة النهائية'
                : outcome.runoffRequired
                ? 'بدء جولة التصويت الفاصلة'
                : outcome.hunterRevengePending
                ? 'تنفيذ انتقام الصياد'
                : 'الانتقال إلى الليلة التالية'}
            </button>
          </div>
        </main>
      </>
    );
  }

  /* Quick Hand-Raise Voting Mode */
  if (settings.votingMode === 'quick') {
    return (
      <>
        <TopBar
          title="التصويت السريع"
          startSlot={<span className="text-secondary tabular">الجولة {round}</span>}
          onExit={onExit}
        />
        <main className="screen" style={{ paddingTop: 20 }}>
          <div className="stack-xs">
            <h2 className="heading-lg">من اتفقتم على إقصائه؟</h2>
            <p className="text-secondary" style={{ margin: 0 }}>
              صوّتوا برفع الأيدي ثم اختر اللاعب الحاصل على أكثر الأصوات (أو تخطي)
            </p>
          </div>

          <div className="stack-xs">
            {alivePlayers.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`player-row selectable ${
                  selected === p.id ? 'selected' : ''
                }`}
                onClick={() => setSelected(p.id)}
              >
                <span className="player-name">
                  <bdi>{p.name}</bdi>
                </span>
                {selected === p.id && <CheckIcon size={18} />}
              </button>
            ))}

            <button
              type="button"
              className={`player-row selectable ${
                selected === 'skip' ? 'selected' : ''
              }`}
              onClick={() => setSelected('skip')}
            >
              <span className="player-name text-secondary">
                لا إقصاء في هذه الجولة (تخطي)
              </span>
              {selected === 'skip' && <CheckIcon size={18} />}
            </button>
          </div>

          <div className="screen-footer">
            <button
              type="button"
              className="btn btn-primary btn-full"
              disabled={selected === null}
              onClick={() => {
                playConfirm();
                const target = selected === 'skip' ? null : selected;
                setSelected(null);
                onSubmitQuickVote(target);
              }}
            >
              تأكيد نتيجة التصويت
            </button>
          </div>
        </main>
      </>
    );
  }

  /* Pass-and-Play Secret Voting Mode */
  return (
    <>
      <TopBar
        title="التصويت"
        startSlot={
          <span className="text-muted tabular">
            {currentVoterIndex + 1} من {alivePlayers.length}
          </span>
        }
        onExit={onExit}
      />

      <main className="screen" style={{ paddingTop: 20 }}>
        {!unlocked ? (
          <div
            className="stack-md"
            style={{
              marginBlock: 'auto',
              alignItems: 'center',
              textAlign: 'center',
            }}
          >
            <div
              className="role-crest-box"
              style={{ width: 68, height: 68, borderRadius: 16 }}
            >
              <BallotIcon size={30} />
            </div>
            <div className="stack-xs">
              <h1 className="heading-xl">
                دور التصويت: <bdi>{currentVoter.name}</bdi>
              </h1>
              <p className="text-secondary" style={{ margin: 0 }}>
                مرّر الجهاز للاعب ليختار المشتبه به بسرية
              </p>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-full"
              style={{ marginTop: 12 }}
              onClick={() => setUnlocked(true)}
            >
              أنا <bdi>{currentVoter.name}</bdi> — ابدأ التصويت
            </button>
          </div>
        ) : (
          <>
            <div className="stack-xs">
              {runoffCandidateIds && (
                <div className="surface-card brass-tint" style={{ padding: '8px 12px', fontSize: 13 }}>
                  جولة تصويت فاصلة بين المتعادلين فقط
                </div>
              )}
              <h2 className="heading-lg">
                من تصوّت لإقصائه يا <bdi>{currentVoter.name}</bdi>؟
              </h2>
              <p className="text-secondary" style={{ margin: 0 }}>
                {currentVoter.role === 'mayor'
                  ? 'أنت العمدة: صوتك يُحسب بصوتين في هذه الجولة'
                  : 'اختر لاعباً واحداً أو تخطّ التصويت'}
              </p>
            </div>

            <div className="stack-xs">
              {alivePlayers
                .filter((p) => {
                  if (p.id === currentVoter.id) return false;
                  if (runoffCandidateIds) return runoffCandidateIds.includes(p.id);
                  return true;
                })
                .map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className={`player-row selectable ${
                      selected === p.id ? 'selected' : ''
                    }`}
                    onClick={() => setSelected(p.id)}
                  >
                    <span className="player-name">
                      <bdi>{p.name}</bdi>
                    </span>
                    {selected === p.id && <CheckIcon size={18} />}
                  </button>
                ))}

              <button
                type="button"
                className={`player-row selectable ${
                  selected === 'skip' ? 'selected' : ''
                }`}
                onClick={() => setSelected('skip')}
              >
                <span className="player-name text-secondary">تخطي التصويت</span>
                {selected === 'skip' && <CheckIcon size={18} />}
              </button>
            </div>

            <div className="screen-footer">
              <button
                type="button"
                className="btn btn-primary btn-full"
                disabled={selected === null}
                onClick={() => {
                  playConfirm();
                  const voteTarget = selected === 'skip' ? null : selected;
                  setSelected(null);
                  setUnlocked(false);
                  onSubmitVote(voteTarget);
                }}
              >
                تأكيد الصوت
              </button>
            </div>
          </>
        )}
      </main>
    </>
  );
};

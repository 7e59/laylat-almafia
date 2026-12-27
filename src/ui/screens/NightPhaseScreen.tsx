import React, { useState } from 'react';
import {
  getAlivePlayers,
  getMafiaTeammates,
  inspectPlayerForDetective,
  inspectPlayerForSpy,
} from '../../engine/gameEngine';
import { isMafiaTeam, ROLES } from '../../engine/roles';
import type {
  GameSettings,
  NightActionState,
  Player,
  SpyNightChoice,
} from '../../engine/types';
import { TopBar } from '../components/TopBar';
import { CheckIcon, MoonIcon, RoleCrest } from '../icons/Icons';

interface NightPhaseScreenProps {
  round: number;
  settings: GameSettings;
  players: Player[];
  currentAliveIndex: number;
  nightActions: NightActionState;
  onCompleteTurn: (
    patch: Partial<NightActionState>,
    gamblerBetTargetId?: string
  ) => void;
  onExit: () => void;
}

export const NightPhaseScreen: React.FC<NightPhaseScreenProps> = ({
  round,
  settings,
  players,
  currentAliveIndex,
  nightActions,
  onCompleteTurn,
  onExit,
}) => {
  const alivePlayers = getAlivePlayers(players);
  const currentPlayer = alivePlayers[currentAliveIndex];
  const role = ROLES[currentPlayer.role];

  const [unlocked, setUnlocked] = useState(false);
  const [selectedTargets, setSelectedTargets] = useState<string[]>(
    isMafiaTeam(currentPlayer.role) ? nightActions.mafiaTargets : []
  );
  const [spyMode, setSpyMode] = useState<SpyNightChoice | null>(null);
  const [singleTarget, setSingleTarget] = useState<string | null>(null);
  const [revealedInfo, setRevealedInfo] = useState<{
    title: string;
    detail: string;
    isAlert?: boolean;
  } | null>(null);

  const resetLocal = () => {
    setUnlocked(false);
    setSelectedTargets([]);
    setSpyMode(null);
    setSingleTarget(null);
    setRevealedInfo(null);
  };

  const finishTurn = (
    patch: Partial<NightActionState>,
    gamblerBetTargetId?: string
  ) => {
    resetLocal();
    onCompleteTurn(patch, gamblerBetTargetId);
  };

  const teammates = getMafiaTeammates(players, currentPlayer.id);
  const nonMafiaAlive = alivePlayers.filter((p) => !isMafiaTeam(p.role));
  const maxKillsAllowed = Math.min(settings.killsPerNight, nonMafiaAlive.length);

  const toggleMafiaTarget = (targetId: string) => {
    setSelectedTargets((prev) => {
      if (prev.includes(targetId)) {
        return prev.filter((id) => id !== targetId);
      }
      if (maxKillsAllowed === 1) {
        return [targetId];
      }
      if (prev.length >= maxKillsAllowed) {
        return [...prev.slice(1), targetId];
      }
      return [...prev, targetId];
    });
  };

  const handleDetectiveInspect = () => {
    if (!singleTarget) return;
    const target = players.find((p) => p.id === singleTarget);
    if (!target) return;
    const result = inspectPlayerForDetective(target);
    setRevealedInfo({
      title: `نتيجة التحقيق: ${result.label}`,
      detail: `اللاعب ${target.name} يظهر لك أنه ${result.label}`,
      isAlert: result.isMafia,
    });
  };

  const handleSpyInspect = () => {
    if (!singleTarget) return;
    const target = players.find((p) => p.id === singleTarget);
    if (!target) return;
    const result = inspectPlayerForSpy(target);
    setRevealedInfo({
      title: `دور ${target.name}: ${result.roleName}`,
      detail: result.teamLabel,
      isAlert: false,
    });
  };

  const needsGamblerBet =
    currentPlayer.role === 'gambler' &&
    round === 1 &&
    !currentPlayer.gamblerTargetId;

  const isPassiveNightRole =
    currentPlayer.role === 'citizen' ||
    currentPlayer.role === 'hunter' ||
    currentPlayer.role === 'jester' ||
    (currentPlayer.role === 'gambler' && !needsGamblerBet);

  return (
    <>
      <TopBar
        startSlot={<span className="text-secondary tabular">الليلة {round}</span>}
        endSlot={
          <span className="phase-badge night">
            <MoonIcon size={15} />
            <span>مرحلة الليل</span>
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
              <MoonIcon size={30} />
            </div>

            <div className="stack-xs">
              <span className="text-muted tabular">
                الدور {currentAliveIndex + 1} من {alivePlayers.length}
              </span>
              <h1 className="heading-xl">
                مرّر الجهاز إلى <bdi>{currentPlayer.name}</bdi>
              </h1>
              <p className="text-secondary" style={{ margin: 0 }}>
                تأكد من عدم نظر الآخرين إلى الشاشة قبل المتابعة
              </p>
            </div>

            <button
              type="button"
              className="btn btn-primary btn-full"
              style={{ marginTop: 16 }}
              onClick={() => {
                setSelectedTargets(
                  isMafiaTeam(currentPlayer.role) ? nightActions.mafiaTargets : []
                );
                setUnlocked(true);
              }}
            >
              أنا <bdi>{currentPlayer.name}</bdi> — متابعة
            </button>
          </div>
        ) : (
          <>
            {/* Role Header */}
            <div className="surface-card row-between">
              <div className="row-center">
                <div className="role-crest-box" style={{ width: 44, height: 44 }}>
                  <RoleCrest role={currentPlayer.role} size={22} />
                </div>
                <div className="stack-xs" style={{ gap: 2 }}>
                  <span style={{ fontWeight: 600 }}>{role.name}</span>
                  <span className="text-muted">
                    <bdi>{currentPlayer.name}</bdi>
                  </span>
                </div>
              </div>
              <span className={`team-tag ${role.team}`}>{role.teamLabel}</span>
            </div>

            {/* Passive roles */}
            {isPassiveNightRole && (
              <div
                className="stack-md"
                style={{
                  marginBlock: 'auto',
                  alignItems: 'center',
                  textAlign: 'center',
                }}
              >
                <h2 className="heading-lg">أنت نائم هذه الليلة</h2>
                <p className="text-secondary" style={{ margin: 0, maxWidth: 300 }}>
                  {currentPlayer.role === 'gambler' && currentPlayer.gamblerTargetId
                    ? `رهانك مسجل على ${
                        players.find((p) => p.id === currentPlayer.gamblerTargetId)
                          ?.name ?? ''
                      }. استعد للنقاش في الصباح.`
                    : 'لا يوجد إجراء مطلوب منك ليلاً. انتظر لحظة ثم اضغط متابعة للحفاظ على سرية الأدوار.'}
                </p>
                <button
                  type="button"
                  className="btn btn-primary btn-full"
                  style={{ marginTop: 12 }}
                  onClick={() => finishTurn({})}
                >
                  إنهاء دوري وتمرير الجهاز
                </button>
              </div>
            )}

            {/* Gambler Round 1 Bet */}
            {needsGamblerBet && (
              <>
                <div className="stack-xs">
                  <h2 className="heading-lg">اختر رهانك</h2>
                  <p className="text-secondary" style={{ margin: 0 }}>
                    اختر لاعباً تراهن على إقصائه بالتصويت النهاري لتفوز وحدك
                  </p>
                </div>

                <div className="stack-xs">
                  {alivePlayers
                    .filter((p) => p.id !== currentPlayer.id)
                    .map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        className={`player-row selectable ${
                          singleTarget === p.id ? 'selected' : ''
                        }`}
                        onClick={() => setSingleTarget(p.id)}
                      >
                        <span className="player-name">
                          <bdi>{p.name}</bdi>
                        </span>
                        {singleTarget === p.id && <CheckIcon size={18} />}
                      </button>
                    ))}
                </div>

                <div className="screen-footer">
                  <button
                    type="button"
                    className="btn btn-primary btn-full"
                    disabled={!singleTarget}
                    onClick={() => finishTurn({}, singleTarget ?? undefined)}
                  >
                    تأكيد الرهان وتمرير الجهاز
                  </button>
                </div>
              </>
            )}

            {/* Mafia & Godfather */}
            {(currentPlayer.role === 'mafia' ||
              currentPlayer.role === 'godfather') && (
              <>
                {teammates.length > 0 && (
                  <div className="surface-card accent-tint" style={{ padding: 12 }}>
                    <span className="text-muted" style={{ color: '#e46b6b' }}>
                      فريقك:{' '}
                    </span>
                    <span style={{ fontSize: 14 }}>
                      {teammates.map((t, i) => (
                        <span key={t.id}>
                          {i > 0 ? '، ' : ''}
                          <bdi>{t.name}</bdi> ({ROLES[t.role].name}
                          {t.alive ? '' : ' — مُقصى'})
                        </span>
                      ))}
                    </span>
                  </div>
                )}

                <div className="stack-xs">
                  <h2 className="heading-lg">
                    {maxKillsAllowed === 2
                      ? 'اختر ضحيتين لهذه الليلة'
                      : 'اختر الضحية لهذه الليلة'}
                  </h2>
                  <p className="text-secondary" style={{ margin: 0 }}>
                    المحدد: {selectedTargets.length} / {maxKillsAllowed}
                  </p>
                </div>

                <div className="stack-xs">
                  {nonMafiaAlive.map((p) => {
                    const active = selectedTargets.includes(p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        className={`player-row selectable ${active ? 'selected' : ''}`}
                        onClick={() => toggleMafiaTarget(p.id)}
                      >
                        <span className="player-name">
                          <bdi>{p.name}</bdi>
                        </span>
                        {active && <CheckIcon size={18} />}
                      </button>
                    );
                  })}
                </div>

                <div className="screen-footer">
                  <button
                    type="button"
                    className="btn btn-primary btn-full"
                    disabled={selectedTargets.length === 0}
                    onClick={() =>
                      finishTurn({ mafiaTargets: selectedTargets })
                    }
                  >
                    تأكيد الاختيار وتمرير الجهاز
                  </button>
                </div>
              </>
            )}

            {/* Spy: choose Kill OR Spy */}
            {currentPlayer.role === 'spy' && (
              <>
                {teammates.length > 0 && (
                  <div className="surface-card accent-tint" style={{ padding: 12 }}>
                    <span className="text-muted" style={{ color: '#e46b6b' }}>
                      فريقك:{' '}
                    </span>
                    <span style={{ fontSize: 14 }}>
                      {teammates.map((t, i) => (
                        <span key={t.id}>
                          {i > 0 ? '، ' : ''}
                          <bdi>{t.name}</bdi> ({ROLES[t.role].name}
                          {t.alive ? '' : ' — مُقصى'})
                        </span>
                      ))}
                    </span>
                  </div>
                )}

                {!spyMode && (
                  <div className="stack-sm" style={{ marginBlock: 'auto' }}>
                    <h2 className="heading-lg">اختر قدرتك لهذه الليلة</h2>
                    <p className="text-secondary" style={{ margin: 0 }}>
                      لا يمكنك الجمع بين القتل والتجسس في الليلة نفسها
                    </p>
                    <button
                      type="button"
                      className="btn btn-primary btn-full"
                      onClick={() => setSpyMode('kill')}
                    >
                      المشاركة في القتل
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-full"
                      onClick={() => setSpyMode('spy')}
                    >
                      التجسس وكشف دور لاعب
                    </button>
                  </div>
                )}

                {spyMode === 'kill' && (
                  <>
                    <div className="row-between">
                      <h2 className="heading-lg">اختر الضحية</h2>
                      <button
                        type="button"
                        className="text-muted"
                        onClick={() => setSpyMode(null)}
                      >
                        تغيير القدرة
                      </button>
                    </div>

                    <div className="stack-xs">
                      {nonMafiaAlive.map((p) => {
                        const active = selectedTargets.includes(p.id);
                        return (
                          <button
                            key={p.id}
                            type="button"
                            className={`player-row selectable ${
                              active ? 'selected' : ''
                            }`}
                            onClick={() => toggleMafiaTarget(p.id)}
                          >
                            <span className="player-name">
                              <bdi>{p.name}</bdi>
                            </span>
                            {active && <CheckIcon size={18} />}
                          </button>
                        );
                      })}
                    </div>

                    <div className="screen-footer">
                      <button
                        type="button"
                        className="btn btn-primary btn-full"
                        disabled={selectedTargets.length === 0}
                        onClick={() =>
                          finishTurn({
                            mafiaTargets: selectedTargets,
                            spyChoice: 'kill',
                          })
                        }
                      >
                        تأكيد القتل وتمرير الجهاز
                      </button>
                    </div>
                  </>
                )}

                {spyMode === 'spy' && !revealedInfo && (
                  <>
                    <div className="row-between">
                      <h2 className="heading-lg">اختر لاعباً للتجسس عليه</h2>
                      <button
                        type="button"
                        className="text-muted"
                        onClick={() => {
                          setSpyMode(null);
                          setSingleTarget(null);
                        }}
                      >
                        تغيير القدرة
                      </button>
                    </div>

                    <div className="stack-xs">
                      {alivePlayers
                        .filter((p) => p.id !== currentPlayer.id)
                        .map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            className={`player-row selectable ${
                              singleTarget === p.id ? 'selected' : ''
                            }`}
                            onClick={() => setSingleTarget(p.id)}
                          >
                            <span className="player-name">
                              <bdi>{p.name}</bdi>
                            </span>
                            {singleTarget === p.id && <CheckIcon size={18} />}
                          </button>
                        ))}
                    </div>

                    <div className="screen-footer">
                      <button
                        type="button"
                        className="btn btn-primary btn-full"
                        disabled={!singleTarget}
                        onClick={handleSpyInspect}
                      >
                        كشف الهوية
                      </button>
                    </div>
                  </>
                )}

                {spyMode === 'spy' && revealedInfo && (
                  <div className="stack-md" style={{ marginBlock: 'auto' }}>
                    <div className="surface-card brass-tint" style={{ textAlign: 'center' }}>
                      <h2 className="heading-lg" style={{ marginBottom: 6 }}>
                        {revealedInfo.title}
                      </h2>
                      <p className="text-secondary" style={{ margin: 0 }}>
                        {revealedInfo.detail}
                      </p>
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary btn-full"
                      onClick={() =>
                        finishTurn({
                          spyChoice: 'spy',
                          spyTargetId: singleTarget ?? undefined,
                        })
                      }
                    >
                      إنهاء دوري وتمرير الجهاز
                    </button>
                  </div>
                )}
              </>
            )}

            {/* Doctor */}
            {currentPlayer.role === 'doctor' && (
              <>
                <div className="stack-xs">
                  <h2 className="heading-lg">اختر لاعباً لحمايته</h2>
                  <p className="text-secondary" style={{ margin: 0 }}>
                    يمكنك حماية نفسك أو أي لاعب آخر على قيد الحياة
                  </p>
                </div>

                <div className="stack-xs">
                  {alivePlayers.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className={`player-row selectable ${
                        singleTarget === p.id ? 'selected' : ''
                      }`}
                      onClick={() => setSingleTarget(p.id)}
                    >
                      <span className="player-name">
                        <bdi>{p.name}</bdi>
                        {p.id === currentPlayer.id ? ' (أنت)' : ''}
                      </span>
                      {singleTarget === p.id && <CheckIcon size={18} />}
                    </button>
                  ))}
                </div>

                <div className="screen-footer">
                  <button
                    type="button"
                    className="btn btn-primary btn-full"
                    disabled={!singleTarget}
                    onClick={() =>
                      finishTurn({ doctorTargetId: singleTarget ?? undefined })
                    }
                  >
                    تأكيد الحماية وتمرير الجهاز
                  </button>
                </div>
              </>
            )}

            {/* Bodyguard */}
            {currentPlayer.role === 'bodyguard' && (
              <>
                <div className="stack-xs">
                  <h2 className="heading-lg">اختر لاعباً لحراسته</h2>
                  <p className="text-secondary" style={{ margin: 0 }}>
                    إذا استهدفته المافيا هذه الليلة ستُقصى بدلاً عنه
                  </p>
                </div>

                <div className="stack-xs">
                  {alivePlayers
                    .filter((p) => p.id !== currentPlayer.id)
                    .map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        className={`player-row selectable ${
                          singleTarget === p.id ? 'selected' : ''
                        }`}
                        onClick={() => setSingleTarget(p.id)}
                      >
                        <span className="player-name">
                          <bdi>{p.name}</bdi>
                        </span>
                        {singleTarget === p.id && <CheckIcon size={18} />}
                      </button>
                    ))}
                </div>

                <div className="screen-footer">
                  <button
                    type="button"
                    className="btn btn-primary btn-full"
                    disabled={!singleTarget}
                    onClick={() =>
                      finishTurn({ bodyguardTargetId: singleTarget ?? undefined })
                    }
                  >
                    تأكيد الحراسة وتمرير الجهاز
                  </button>
                </div>
              </>
            )}

            {/* Detective */}
            {currentPlayer.role === 'detective' && !revealedInfo && (
              <>
                <div className="stack-xs">
                  <h2 className="heading-lg">اختر لاعباً للتحقيق معه</h2>
                  <p className="text-secondary" style={{ margin: 0 }}>
                    ستعرف فوراً إن كان من المافيا أم بريئاً
                  </p>
                </div>

                <div className="stack-xs">
                  {alivePlayers
                    .filter((p) => p.id !== currentPlayer.id)
                    .map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        className={`player-row selectable ${
                          singleTarget === p.id ? 'selected' : ''
                        }`}
                        onClick={() => setSingleTarget(p.id)}
                      >
                        <span className="player-name">
                          <bdi>{p.name}</bdi>
                        </span>
                        {singleTarget === p.id && <CheckIcon size={18} />}
                      </button>
                    ))}
                </div>

                <div className="screen-footer">
                  <button
                    type="button"
                    className="btn btn-primary btn-full"
                    disabled={!singleTarget}
                    onClick={handleDetectiveInspect}
                  >
                    فحص الهوية
                  </button>
                </div>
              </>
            )}

            {currentPlayer.role === 'detective' && revealedInfo && (
              <div className="stack-md" style={{ marginBlock: 'auto' }}>
                <div
                  className={`surface-card ${
                    revealedInfo.isAlert ? 'accent-tint' : 'success-tint'
                  }`}
                  style={{ textAlign: 'center' }}
                >
                  <h2 className="heading-lg" style={{ marginBottom: 6 }}>
                    {revealedInfo.title}
                  </h2>
                  <p className="text-secondary" style={{ margin: 0 }}>
                    {revealedInfo.detail}
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-primary btn-full"
                  onClick={() =>
                    finishTurn({ detectiveTargetId: singleTarget ?? undefined })
                  }
                >
                  إنهاء دوري وتمرير الجهاز
                </button>
              </div>
            )}
          </>
        )}
      </main>
    </>
  );
};

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  playNarratorClip,
  playNarratorSequence,
  stopNarrator,
  type NarratorClipId,
} from '../../audio/narrator';
import {
  playConfirm,
  startNightAmbience,
  stopNightAmbience,
} from '../../audio/soundEngine';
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
  RoleId,
  SpyNightChoice,
} from '../../engine/types';
import { TopBar } from '../components/TopBar';
import { CheckIcon, CloseIcon, EyeIcon, MicIcon, MoonIcon, RoleCrest } from '../icons/Icons';

interface NightPhaseScreenProps {
  round: number;
  settings: GameSettings;
  players: Player[];
  currentAliveIndex: number;
  nightActions: NightActionState;
  lastDoctorTargetId: string | null;
  lastMutedTargetId: string | null;
  onCompleteTurn: (
    patch: Partial<NightActionState>,
    gamblerBetTargetId?: string
  ) => void;
  onCompleteModeratorNight: (
    actions: NightActionState,
    gamblerBetTargetId?: string
  ) => void;
  onExit: () => void;
}

interface ModeratorStep {
  id:
    | 'mafia'
    | 'spy'
    | 'silencer'
    | 'muter'
    | 'serial_killer'
    | 'sniper'
    | 'doctor'
    | 'bodyguard'
    | 'detective'
    | 'gambler';
  roleId: RoleId;
  title: string;
  script: string;
  actorNames: string;
  optional?: boolean;
}

/**
 * Guard helper: prevents confirming a Spy/Detective inspection if already locked
 * for the current night step or while the voice narrator is transitioning.
 */
export function canConfirmModeratorInspect(
  locked: boolean,
  isTransitioning: boolean,
  hasTarget: boolean
): boolean {
  return !locked && !isTransitioning && hasTarget;
}

/**
 * Unified voice transition helper for EVERY night step (including Mafia on step 0):
 * cancels any in-flight intro/wake chain, stops audio cleanly, pauses ~150ms,
 * plays `<stepId>_sleep` completely, then waits a calm post-sleep safety gap
 * (default 1300ms when moving to another night role, 250ms before Dawn) so the
 * tail of the audio is never clipped and players have time to close their eyes.
 */
export async function runNightStepAudioTransition(params: {
  stepId: string;
  isVoiceAuto: boolean;
  isLastStep?: boolean;
  cancelWakeChain: () => void;
  stopAudio: () => void;
  playClip: (clipId: NarratorClipId) => Promise<void>;
  delayMs?: number;
  postSleepGapMs?: number;
}): Promise<void> {
  const {
    stepId,
    isVoiceAuto,
    isLastStep = false,
    cancelWakeChain,
    stopAudio,
    playClip,
    delayMs = 150,
    postSleepGapMs = isLastStep ? 250 : 1350,
  } = params;
  cancelWakeChain();
  stopAudio();
  if (!isVoiceAuto) return;
  if (delayMs > 0) {
    await new Promise<void>((r) => setTimeout(r, delayMs));
  }
  await playClip(`${stepId}_sleep` as NarratorClipId);
  if (postSleepGapMs > 0) {
    await new Promise<void>((r) => setTimeout(r, postSleepGapMs));
  }
}

export const NightPhaseScreen: React.FC<NightPhaseScreenProps> = ({
  round,
  settings,
  players,
  currentAliveIndex,
  nightActions,
  lastDoctorTargetId,
  lastMutedTargetId,
  onCompleteTurn,
  onCompleteModeratorNight,
  onExit,
}) => {
  const alivePlayers = useMemo(() => getAlivePlayers(players), [players]);
  const nonMafiaAlive = useMemo(
    () => alivePlayers.filter((p) => !isMafiaTeam(p.role)),
    [alivePlayers]
  );
  const maxKillsAllowed = Math.min(settings.killsPerNight, nonMafiaAlive.length);

  /* Moderator Mode state */
  const moderatorSteps = useMemo<ModeratorStep[]>(() => {
    const steps: ModeratorStep[] = [];
    const aliveMafia = alivePlayers.filter((p) => isMafiaTeam(p.role));
    if (aliveMafia.length > 0) {
      steps.push({
        id: 'mafia',
        roleId: 'mafia',
        title: 'استيقاظ المافيا',
        script: ROLES.mafia.moderatorScript ?? '',
        actorNames: aliveMafia.map((p) => p.name).join('، '),
      });
    }
    const spy = alivePlayers.find((p) => p.role === 'spy');
    if (spy) {
      steps.push({
        id: 'spy',
        roleId: 'spy',
        title: 'استيقاظ الجاسوس',
        script: ROLES.spy.moderatorScript ?? '',
        actorNames: spy.name,
        optional: true,
      });
    }
    const silencer = alivePlayers.find((p) => p.role === 'silencer');
    if (silencer) {
      steps.push({
        id: 'silencer',
        roleId: 'silencer',
        title: 'استيقاظ المُعطّل',
        script: ROLES.silencer.moderatorScript ?? '',
        actorNames: silencer.name,
        optional: true,
      });
    }
    const muter = alivePlayers.find((p) => p.role === 'muter');
    if (muter) {
      steps.push({
        id: 'muter',
        roleId: 'muter',
        title: 'استيقاظ المُخرِس',
        script: ROLES.muter.moderatorScript ?? '',
        actorNames: muter.name,
        optional: true,
      });
    }
    const sk = alivePlayers.find((p) => p.role === 'serial_killer');
    if (sk) {
      steps.push({
        id: 'serial_killer',
        roleId: 'serial_killer',
        title: 'استيقاظ القاتل المتسلسل',
        script: ROLES.serial_killer.moderatorScript ?? '',
        actorNames: sk.name,
      });
    }
    const sniper = alivePlayers.find((p) => p.role === 'sniper' && !p.sniperShotUsed);
    if (sniper) {
      steps.push({
        id: 'sniper',
        roleId: 'sniper',
        title: 'استيقاظ القنّاص',
        script: ROLES.sniper.moderatorScript ?? '',
        actorNames: sniper.name,
        optional: true,
      });
    }
    const doctor = alivePlayers.find((p) => p.role === 'doctor');
    if (doctor) {
      steps.push({
        id: 'doctor',
        roleId: 'doctor',
        title: 'استيقاظ الطبيب',
        script: ROLES.doctor.moderatorScript ?? '',
        actorNames: doctor.name,
      });
    }
    const bodyguard = alivePlayers.find((p) => p.role === 'bodyguard');
    if (bodyguard) {
      steps.push({
        id: 'bodyguard',
        roleId: 'bodyguard',
        title: 'استيقاظ الحارس',
        script: ROLES.bodyguard.moderatorScript ?? '',
        actorNames: bodyguard.name,
      });
    }
    const detective = alivePlayers.find((p) => p.role === 'detective');
    if (detective) {
      steps.push({
        id: 'detective',
        roleId: 'detective',
        title: 'استيقاظ المحقق',
        script:
          settings.nightMode === 'voice_auto'
            ? 'يستيقظ المحقق ويختار لاعباً للتحقيق في هويته، وتظهر له النتيجة مباشرة على الشاشة إن كان خطراً أم بريئاً.'
            : ROLES.detective.moderatorScript ?? '',
        actorNames: detective.name,
      });
    }
    const gambler = alivePlayers.find(
      (p) => p.role === 'gambler' && round === 1 && !p.gamblerTargetId
    );
    if (gambler) {
      steps.push({
        id: 'gambler',
        roleId: 'gambler',
        title: 'استيقاظ المراهن',
        script: ROLES.gambler.moderatorScript ?? '',
        actorNames: gambler.name,
      });
    }
    return steps;
  }, [alivePlayers, round, settings.nightMode]);

  const [modStepIdx, setModStepIdx] = useState(0);
  const [modActions, setModActions] = useState<NightActionState>({
    mafiaTargets: [],
  });
  const [modGamblerTarget, setModGamblerTarget] = useState<string | undefined>();
  const [modDetectiveHint, setModDetectiveHint] = useState<string | null>(null);
  const [modInspectLocked, setModInspectLocked] = useState(false);
  const [modRolesRefOpen, setModRolesRefOpen] = useState(false);
  const [advancingModStep, setAdvancingModStep] = useState(false);
  const advancingModRef = useRef(false);
  const stepVoiceCancelRef = useRef<(() => void) | null>(null);
  const mountedRef = useRef(true);

  const isVoiceAuto = settings.nightMode === 'voice_auto';
  const safeModStepIdx =
    moderatorSteps.length > 0
      ? Math.min(modStepIdx, moderatorSteps.length - 1)
      : 0;
  const currentModStep = moderatorSteps[safeModStepIdx];

  useEffect(() => {
    mountedRef.current = true;
    startNightAmbience();
    return () => {
      mountedRef.current = false;
      stopNarrator();
      stopNightAmbience();
    };
  }, []);

  // Reset moderator step state cleanly whenever a new round begins
  useEffect(() => {
    setModStepIdx(0);
    setModActions({ mafiaTargets: [] });
    setModDetectiveHint(null);
    setModInspectLocked(false);
    setAdvancingModStep(false);
    advancingModRef.current = false;
  }, [round]);

  // Reset inspect lock & hint ONLY when the active step actually changes (never during audio transition)
  useEffect(() => {
    setModDetectiveHint(null);
    setModInspectLocked(false);
  }, [safeModStepIdx, round]);

  // Auto scroll-to-top whenever the active night step or turn changes
  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    }
  }, [safeModStepIdx, currentAliveIndex, round]);

  // Auto-play Arabic noir voice clips when nightMode === 'voice_auto'
  useEffect(() => {
    if (!isVoiceAuto || !currentModStep) return;
    const cancelChain = () => {
      stopNarrator();
    };
    stepVoiceCancelRef.current = cancelChain;
    const wakeClip = `${currentModStep.id}_wake` as NarratorClipId;
    if (safeModStepIdx === 0) {
      // Every night (Night 1, Night 2, ...): play night_start completely, pause 1.5s, then wake first role
      void playNarratorSequence(['night_start', wakeClip], 1500);
    } else {
      void playNarratorClip(wakeClip);
    }
    return () => {
      if (stepVoiceCancelRef.current === cancelChain) {
        stepVoiceCancelRef.current = null;
      }
      stopNarrator();
    };
  }, [isVoiceAuto, safeModStepIdx, currentModStep?.id, round]);

  /* Pass-and-Play state */
  const currentPlayer = alivePlayers[currentAliveIndex] ?? alivePlayers[0];
  const role = currentPlayer ? ROLES[currentPlayer.role] : ROLES.citizen;

  const [unlocked, setUnlocked] = useState(false);
  const [selectedTargets, setSelectedTargets] = useState<string[]>(
    currentPlayer && isMafiaTeam(currentPlayer.role) ? nightActions.mafiaTargets : []
  );
  const [spyMode, setSpyMode] = useState<SpyNightChoice | null>(null);
  const [singleTarget, setSingleTarget] = useState<string | null>(null);
  const [revealedInfo, setRevealedInfo] = useState<{
    title: string;
    detail: string;
    isAlert?: boolean;
  } | null>(null);
  const [roleTipOpen, setRoleTipOpen] = useState(false);

  // Strict per-player state reset so multi-target selections never leak to single-target roles (e.g. Muter)
  useEffect(() => {
    setUnlocked(false);
    setSelectedTargets([]);
    setSingleTarget(null);
    setSpyMode(null);
    setRevealedInfo(null);
    setRoleTipOpen(false);
  }, [currentAliveIndex, round]);

  /* Moderator & Voice Auto Mode Renderer */
  if (settings.nightMode === 'moderator' || settings.nightMode === 'voice_auto') {
    const step = moderatorSteps[safeModStepIdx];
    const isLastStep = safeModStepIdx >= moderatorSteps.length - 1;

    const toggleModMafiaTarget = (id: string) => {
      setModActions((prev) => {
        const exists = prev.mafiaTargets.includes(id);
        let nextTargets: string[];
        if (exists) {
          nextTargets = prev.mafiaTargets.filter((x) => x !== id);
        } else if (maxKillsAllowed === 1) {
          nextTargets = [id];
        } else if (prev.mafiaTargets.length >= maxKillsAllowed) {
          nextTargets = [...prev.mafiaTargets.slice(1), id];
        } else {
          nextTargets = [...prev.mafiaTargets, id];
        }
        return { ...prev, mafiaTargets: nextTargets };
      });
    };

    const advanceModStep = async () => {
      if (advancingModRef.current) return;
      advancingModRef.current = true;
      setAdvancingModStep(true);
      playConfirm();
      try {
        if (step) {
          await runNightStepAudioTransition({
            stepId: step.id,
            isVoiceAuto,
            isLastStep,
            cancelWakeChain: () => {
              stepVoiceCancelRef.current?.();
              stepVoiceCancelRef.current = null;
            },
            stopAudio: stopNarrator,
            playClip: playNarratorClip,
            delayMs: 150,
            postSleepGapMs: isLastStep ? 250 : 1350,
          });
        }
        if (!mountedRef.current) return;
        if (isLastStep) {
          // Immediately transition to Dawn screen BEFORE playing "morning_wake"
          // so players never open their eyes while the last night role screen is visible
          onCompleteModeratorNight(modActions, modGamblerTarget);
        } else {
          setModStepIdx((i) => Math.min(i + 1, moderatorSteps.length - 1));
        }
      } finally {
        advancingModRef.current = false;
        if (mountedRef.current) {
          setAdvancingModStep(false);
        }
      }
    };

    if (!step) {
      return (
        <>
          <TopBar
            startSlot={<span className="text-secondary tabular">الليلة {round}</span>}
            onExit={onExit}
          />
          <main className="screen" style={{ justifyContent: 'center', alignItems: 'center' }}>
            <button
              type="button"
              className="btn btn-primary btn-full"
              onClick={() => onCompleteModeratorNight(modActions, modGamblerTarget)}
            >
              إنهاء الليلة وإعلان النتائج
            </button>
          </main>
        </>
      );
    }

    const allowTacticalSelfAlly = settings.allowSelfAndAllyTargeting !== false;
    const stepCandidates =
      step.id === 'mafia'
        ? allowTacticalSelfAlly
          ? alivePlayers
          : nonMafiaAlive
        : step.id === 'spy'
        ? nonMafiaAlive
        : step.id === 'detective'
        ? alivePlayers.filter((p) => p.role !== 'detective')
        : step.id === 'muter'
        ? allowTacticalSelfAlly
          ? alivePlayers
          : nonMafiaAlive
        : step.id === 'silencer'
        ? allowTacticalSelfAlly
          ? alivePlayers
          : nonMafiaAlive
        : step.id === 'bodyguard'
        ? alivePlayers.filter((p) => p.role !== 'bodyguard')
        : step.id === 'serial_killer'
        ? allowTacticalSelfAlly
          ? alivePlayers
          : alivePlayers.filter((p) => p.role !== 'serial_killer')
        : step.id === 'sniper'
        ? alivePlayers.filter((p) => p.role !== 'sniper')
        : step.id === 'gambler'
        ? alivePlayers.filter((p) => p.role !== 'gambler')
        : alivePlayers;

    const isInspectStep = step.id === 'spy' || step.id === 'detective';

    const currentSingleSelection =
      step.id === 'spy'
        ? modActions.spyTargetId
        : step.id === 'silencer'
        ? modActions.silencerTargetId
        : step.id === 'muter'
        ? modActions.muterTargetId
        : step.id === 'serial_killer'
        ? modActions.serialKillerTargetId
        : step.id === 'sniper'
        ? modActions.sniperTargetId
        : step.id === 'doctor'
        ? modActions.doctorTargetId
        : step.id === 'bodyguard'
        ? modActions.bodyguardTargetId
        : step.id === 'detective'
        ? modActions.detectiveTargetId
        : step.id === 'gambler'
        ? modGamblerTarget
        : undefined;

    const handleSelectSingleMod = (id: string) => {
      if (advancingModStep || (isInspectStep && modInspectLocked)) return;
      if (step.id === 'spy') {
        setModActions((prev) => ({ ...prev, spyChoice: 'spy', spyTargetId: id }));
      } else if (step.id === 'silencer') {
        setModActions((prev) => ({ ...prev, silencerTargetId: id }));
      } else if (step.id === 'muter') {
        setModActions((prev) => ({ ...prev, muterTargetId: id }));
      } else if (step.id === 'serial_killer') {
        setModActions((prev) => ({ ...prev, serialKillerTargetId: id }));
      } else if (step.id === 'sniper') {
        setModActions((prev) => ({
          ...prev,
          sniperTargetId: prev.sniperTargetId === id ? undefined : id,
        }));
      } else if (step.id === 'doctor') {
        setModActions((prev) => ({ ...prev, doctorTargetId: id }));
      } else if (step.id === 'bodyguard') {
        setModActions((prev) => ({ ...prev, bodyguardTargetId: id }));
      } else if (step.id === 'detective') {
        setModActions((prev) => ({ ...prev, detectiveTargetId: id }));
      } else if (step.id === 'gambler') {
        setModGamblerTarget(id);
      }
    };

    const handleConfirmModInspect = () => {
      if (!canConfirmModeratorInspect(modInspectLocked, advancingModStep, Boolean(currentSingleSelection))) {
        return;
      }
      const target = players.find((p) => p.id === currentSingleSelection);
      if (!target) return;
      playConfirm();
      if (step.id === 'spy') {
        const res = inspectPlayerForSpy(target);
        setModDetectiveHint(`دور ${target.name} للجاسوس: ${res.roleName} (${res.teamLabel})`);
      } else if (step.id === 'detective') {
        const res = inspectPlayerForDetective(target);
        setModDetectiveHint(
          `${isVoiceAuto ? 'نتيجة الفحص' : 'نتيجة الفحص للراوي'}: ${target.name} ← ${res.label}`
        );
      }
      setModInspectLocked(true);
    };

    const canAdvance =
      step.optional ||
      (step.id === 'mafia'
        ? modActions.mafiaTargets.length > 0 || Boolean(modActions.mafiaSkippedKill)
        : isInspectStep
        ? modInspectLocked
        : Boolean(currentSingleSelection));

    return (
      <>
        <TopBar
          startSlot={<span className="text-secondary tabular">الليلة {round}</span>}
          endSlot={
            <span className="phase-badge night">
              <MicIcon size={15} />
              <span>{isVoiceAuto ? 'الراوي الصوتي' : 'وضع الراوي'}</span>
            </span>
          }
          onExit={onExit}
        />

        <main className="screen" style={{ paddingTop: 16 }}>
          <div className="surface-card brass-tint stack-xs">
            <div className="row-between">
              <div className="row-center">
                <RoleCrest role={step.roleId} size={20} />
                <span style={{ fontWeight: 600 }}>{step.title}</span>
              </div>
              <span className="text-muted tabular">
                {safeModStepIdx + 1} من {moderatorSteps.length}
              </span>
            </div>
            <p className="text-secondary" style={{ margin: 0 }}>
              {step.script}
            </p>
            <div className="row-between">
              <div className="text-muted">
                صاحب الدور:{' '}
                <strong style={{ color: 'var(--text-primary)' }}>
                  <bdi>{step.actorNames}</bdi>
                </strong>
              </div>
              {!isVoiceAuto && (
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ minHeight: 32, paddingInline: 10, fontSize: 12 }}
                  onClick={() => setModRolesRefOpen(true)}
                >
                  <EyeIcon size={14} />
                  <span>مرجع الأدوار</span>
                </button>
              )}
            </div>
          </div>

          {modDetectiveHint && (
            <div className="surface-card elevated stack-xs" style={{ textAlign: 'center' }}>
              <span style={{ fontWeight: 600 }}>{modDetectiveHint}</span>
              <span className="text-muted" style={{ fontSize: 12 }}>
                تم قفل الفحص لهذه الليلة
              </span>
            </div>
          )}

          <div
            className="stack-xs"
            style={
              advancingModStep
                ? { pointerEvents: 'none', opacity: 0.6 }
                : undefined
            }
          >
            {stepCandidates.map((p) => {
              const isSelected =
                step.id === 'mafia'
                  ? modActions.mafiaTargets.includes(p.id)
                  : currentSingleSelection === p.id;
              const doctorBlocked =
                step.id === 'doctor' &&
                ((settings.preventConsecutiveDoctorSave &&
                  lastDoctorTargetId === p.id) ||
                  (!settings.allowDoctorSelfSave && p.role === 'doctor'));
              const muterBlocked =
                step.id === 'muter' && lastMutedTargetId === p.id;
              const inspectLockedRow = isInspectStep && modInspectLocked;
              const blocked = doctorBlocked || muterBlocked || inspectLockedRow || advancingModStep;
              const isMafiaStepRow =
                (step.id === 'mafia' || step.id === 'muter' || step.id === 'silencer') &&
                isMafiaTeam(p.role);
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={blocked}
                  className={`player-row selectable ${isSelected ? 'selected' : ''}`}
                  style={blocked ? { opacity: 0.45 } : undefined}
                  onClick={() => {
                    if (step.id === 'mafia') {
                      setModActions((prev) => ({ ...prev, mafiaSkippedKill: false }));
                      toggleModMafiaTarget(p.id);
                    } else {
                      handleSelectSingleMod(p.id);
                    }
                  }}
                >
                  <div className="row-center" style={{ gap: 6, flexWrap: 'wrap' }}>
                    <span className="player-name">
                      <bdi>{p.name}</bdi>
                    </span>
                    {isMafiaStepRow && (
                      <span className="team-tag mafia" style={{ fontSize: 11, padding: '2px 7px' }}>
                        فريق المافيا
                      </span>
                    )}
                  </div>
                  {doctorBlocked ? (
                    <span className="text-muted">غير متاح</span>
                  ) : muterBlocked ? (
                    <span className="text-muted">أُخرِس الليلة الماضية</span>
                  ) : (
                    isSelected && <CheckIcon size={18} />
                  )}
                </button>
              );
            })}
          </div>

          <div className="screen-footer stack-xs">
            {step.id === 'mafia' && !modActions.mafiaSkippedKill && (
              <button
                type="button"
                className="btn btn-secondary btn-full"
                disabled={advancingModStep}
                onClick={() =>
                  setModActions((prev) => ({
                    ...prev,
                    mafiaTargets: [],
                    mafiaSkippedKill: true,
                  }))
                }
              >
                تخطي القتل الليلة (تمويه)
              </button>
            )}
            {step.id === 'mafia' && modActions.mafiaSkippedKill && (
              <div
                className="surface-card brass-tint"
                style={{ padding: '10px 12px', fontSize: 13, textAlign: 'center', color: 'var(--brass)' }}
              >
                تم اختيار تخطي القتل هذه الليلة للتمويه — اضغط للمتابعة
              </div>
            )}
            {isInspectStep && !modInspectLocked && (
              <button
                type="button"
                className="btn btn-primary btn-full"
                disabled={!canConfirmModeratorInspect(modInspectLocked, advancingModStep, Boolean(currentSingleSelection))}
                onClick={handleConfirmModInspect}
              >
                {step.id === 'spy' ? 'تأكيد التجسس وكشف الدور' : 'تأكيد الفحص'}
              </button>
            )}
            <button
              type="button"
              className={`btn ${isInspectStep && !modInspectLocked ? 'btn-secondary' : 'btn-primary'} btn-full`}
              disabled={!canAdvance || advancingModStep}
              onClick={advanceModStep}
            >
              {advancingModStep
                ? 'جاري الانتقال...'
                : isLastStep
                ? 'إنهاء الليلة وإعلان النتائج'
                : 'الدور الليلي التالي'}
            </button>
          </div>
        </main>

        {modRolesRefOpen && (
          <div
            className="modal-backdrop"
            role="dialog"
            aria-modal="true"
            onClick={() => setModRolesRefOpen(false)}
          >
            <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
              <div className="row-between">
                <h2 className="heading-lg" style={{ fontSize: 18 }}>
                  مرجع الأدوار للراوي
                </h2>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setModRolesRefOpen(false)}
                  aria-label="إغلاق"
                >
                  <CloseIcon size={18} />
                </button>
              </div>
              <div className="stack-xs" style={{ maxHeight: '55dvh', overflowY: 'auto' }}>
                {players.map((p) => {
                  const def = ROLES[p.role];
                  return (
                    <div
                      key={p.id}
                      className={`player-row ${p.alive ? '' : 'dead'}`}
                      style={{ minHeight: 44 }}
                    >
                      <span className="player-name" style={{ fontSize: 14 }}>
                        <bdi>{p.name}</bdi>
                      </span>
                      <span className={`team-tag ${def.team}`}>{def.name}</span>
                    </div>
                  );
                })}
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-full"
                onClick={() => setModRolesRefOpen(false)}
              >
                إغلاق
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  /* Pass-and-Play Renderer */
  if (!currentPlayer) {
    return null;
  }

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
    playConfirm();
    resetLocal();
    onCompleteTurn(patch, gamblerBetTargetId);
  };

  const teammates = getMafiaTeammates(players, currentPlayer.id);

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
    playConfirm();
    if (nightActions.silencerTargetId === currentPlayer.id) {
      setRevealedInfo({
        title: 'تم تعطيل قدرتك الليلة',
        detail: 'عطّل المُعطّل تحقيقك هذه الليلة فلا يمكن كشف الهوية',
        isAlert: true,
      });
      return;
    }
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
    playConfirm();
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
    currentPlayer.role === 'mayor' ||
    currentPlayer.role === 'lovers' ||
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
            <button
              type="button"
              className="surface-card stack-xs"
              style={{ width: '100%', textAlign: 'start' }}
              onClick={() => setRoleTipOpen((v) => !v)}
            >
              <div className="row-between" style={{ width: '100%' }}>
                <div className="row-center">
                  <div className="role-crest-box" style={{ width: 44, height: 44 }}>
                    <RoleCrest role={currentPlayer.role} size={22} />
                  </div>
                  <div className="stack-xs" style={{ gap: 2 }}>
                    <span style={{ fontWeight: 600 }}>{role.name}</span>
                    <span className="text-muted">
                      <bdi>{currentPlayer.name}</bdi> • اضغط لتلميح الدور
                    </span>
                  </div>
                </div>
                <span className={`team-tag ${role.team}`}>{role.teamLabel}</span>
              </div>
              {roleTipOpen && (
                <div
                  style={{
                    paddingTop: 8,
                    borderTop: '1px solid var(--border-subtle)',
                    fontSize: 13,
                    lineHeight: 1.5,
                  }}
                >
                  <div className="text-secondary">القدرة: {role.shortDesc}</div>
                  <div className="text-muted">
                    شرط الفوز:{' '}
                    {role.team === 'mafia'
                      ? 'تساوي عدد المافيا مع بقية الأحياء'
                      : role.team === 'citizens'
                      ? 'إقصاء جميع أفراد المافيا والقاتل المتسلسل'
                      : role.id === 'jester'
                      ? 'إقصاؤك بالتصويت النهاري'
                      : role.id === 'serial_killer'
                      ? 'البقاء حياً حتى النهاية وحدك'
                      : 'تحقيق رهانك السري في الجولة'}
                  </div>
                </div>
              )}
            </button>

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
                    المحدد: {selectedTargets.length} من {maxKillsAllowed}
                  </p>
                </div>

                <div className="stack-xs">
                  {(settings.allowSelfAndAllyTargeting !== false ? alivePlayers : nonMafiaAlive).map((p) => {
                    const active = selectedTargets.includes(p.id);
                    const isSelf = p.id === currentPlayer.id;
                    const isAlly = !isSelf && isMafiaTeam(p.role);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        className={`player-row selectable ${active ? 'selected' : ''}`}
                        onClick={() => toggleMafiaTarget(p.id)}
                      >
                        <div className="row-center" style={{ gap: 6, flexWrap: 'wrap' }}>
                          <span className="player-name">
                            <bdi>{p.name}</bdi>
                          </span>
                          {isSelf && (
                            <span className="text-muted" style={{ fontSize: 11, fontWeight: 600 }}>
                              (أنت)
                            </span>
                          )}
                          {isAlly && (
                            <span className="team-tag mafia" style={{ fontSize: 11, padding: '2px 7px' }}>
                              حليف مافيا
                            </span>
                          )}
                        </div>
                        {active && <CheckIcon size={18} />}
                      </button>
                    );
                  })}
                </div>

                {(selectedTargets.includes(currentPlayer.id) ||
                  selectedTargets.some((tid) => {
                    const tp = players.find((x) => x.id === tid);
                    return tp && tp.id !== currentPlayer.id && isMafiaTeam(tp.role);
                  })) && (
                  <div
                    className="surface-card brass-tint"
                    style={{ padding: '10px 12px', fontSize: 13, textAlign: 'center', color: 'var(--brass)' }}
                  >
                    {selectedTargets.includes(currentPlayer.id)
                      ? 'تنبيه تكتيكي: أنت تستهدف نفسك'
                      : 'تنبيه تكتيكي: أنت تستهدف حليفك في المافيا'}
                  </div>
                )}

                <div className="screen-footer stack-xs">
                  <button
                    type="button"
                    className="btn btn-primary btn-full"
                    disabled={selectedTargets.length === 0}
                    onClick={() =>
                      finishTurn({
                        mafiaTargets: selectedTargets,
                        mafiaSkippedKill: false,
                        mafiaActorId: currentPlayer.id,
                      })
                    }
                  >
                    تأكيد الاختيار وتمرير الجهاز
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-full"
                    onClick={() =>
                      finishTurn({
                        mafiaTargets: [],
                        mafiaSkippedKill: true,
                        mafiaActorId: currentPlayer.id,
                      })
                    }
                  >
                    تخطي القتل الليلة (تمويه)
                  </button>
                </div>
              </>
            )}

            {/* Silencer (Mafia team) */}
            {currentPlayer.role === 'silencer' && (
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
                  <h2 className="heading-lg">اختر لاعباً لتعطيل قدرته</h2>
                  <p className="text-secondary" style={{ margin: 0 }}>
                    تتعطل قدرته الليلية (حماية الطبيب أو الحارس أو فحص المحقق) في هذه الليلة
                  </p>
                </div>

                <div className="stack-xs">
                  {nonMafiaAlive.map((p) => (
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
                      finishTurn({
                        silencerTargetId: singleTarget ?? undefined,
                        ...(nightActions.mafiaTargets.length === 0 && singleTarget
                          ? { mafiaTargets: [singleTarget] }
                          : {}),
                      })
                    }
                  >
                    تأكيد التعطيل وتمرير الجهاز
                  </button>
                </div>
              </>
            )}

            {/* Spy */}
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
                      {nonMafiaAlive.map((p) => (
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
                        تأكيد التجسس وكشف الدور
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

            {/* Muter (Mafia team — mutes 1 player during next day) */}
            {currentPlayer.role === 'muter' && (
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
                  <h2 className="heading-lg">اختر لاعباً لإخراسه نهاراً</h2>
                  <p className="text-secondary" style={{ margin: 0 }}>
                    يُمنع من الكلام طوال نقاش النهار التالي (لا يمكن تكرار نفس اللاعب ليلتين متتاليتين)
                  </p>
                </div>

                <div className="stack-xs">
                  {(settings.allowSelfAndAllyTargeting !== false ? alivePlayers : nonMafiaAlive).map((p) => {
                    const blocked = lastMutedTargetId === p.id;
                    const isSelf = p.id === currentPlayer.id;
                    const isAlly = !isSelf && isMafiaTeam(p.role);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        disabled={blocked}
                        className={`player-row selectable ${
                          singleTarget === p.id ? 'selected' : ''
                        }`}
                        style={blocked ? { opacity: 0.45 } : undefined}
                        onClick={() => setSingleTarget(p.id)}
                      >
                        <div className="row-center" style={{ gap: 6, flexWrap: 'wrap' }}>
                          <span className="player-name">
                            <bdi>{p.name}</bdi>
                          </span>
                          {isSelf && (
                            <span className="text-muted" style={{ fontSize: 11, fontWeight: 600 }}>
                              (أنت)
                            </span>
                          )}
                          {isAlly && (
                            <span className="team-tag mafia" style={{ fontSize: 11, padding: '2px 7px' }}>
                              حليف مافيا
                            </span>
                          )}
                        </div>
                        {blocked ? (
                          <span className="text-muted">أُخرِس الليلة الماضية</span>
                        ) : (
                          singleTarget === p.id && <CheckIcon size={18} />
                        )}
                      </button>
                    );
                  })}
                </div>

                {singleTarget &&
                  (singleTarget === currentPlayer.id ||
                    isMafiaTeam(players.find((x) => x.id === singleTarget)?.role ?? 'citizen')) && (
                    <div
                      className="surface-card brass-tint"
                      style={{ padding: '10px 12px', fontSize: 13, textAlign: 'center', color: 'var(--brass)' }}
                    >
                      {singleTarget === currentPlayer.id
                        ? 'تنبيه تكتيكي: أنت تستهدف نفسك'
                        : 'تنبيه تكتيكي: أنت تستهدف حليفك في المافيا'}
                    </div>
                  )}

                <div className="screen-footer">
                  <button
                    type="button"
                    className="btn btn-primary btn-full"
                    disabled={!singleTarget}
                    onClick={() =>
                      finishTurn({
                        muterTargetId: singleTarget ?? undefined,
                        muterActorId: currentPlayer.id,
                        ...(nightActions.mafiaTargets.length === 0 &&
                        !nightActions.mafiaSkippedKill &&
                        singleTarget
                          ? { mafiaTargets: [singleTarget] }
                          : {}),
                      })
                    }
                  >
                    تأكيد الإخراس وتمرير الجهاز
                  </button>
                </div>
              </>
            )}

            {/* Serial Killer (Neutral independent killer) */}
            {currentPlayer.role === 'serial_killer' && (
              <>
                <div className="stack-xs">
                  <h2 className="heading-lg">اختر ضحيتك لهذه الليلة</h2>
                  <p className="text-secondary" style={{ margin: 0 }}>
                    أنت طرف ثالث ضد المافيا والمواطنين معاً — اختر أي لاعب لإقصائه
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
                      finishTurn({
                        serialKillerTargetId: singleTarget ?? undefined,
                      })
                    }
                  >
                    تأكيد القتل وتمرير الجهاز
                  </button>
                </div>
              </>
            )}

            {/* Sniper */}
            {currentPlayer.role === 'sniper' && (
              <>
                <div className="stack-xs">
                  <h2 className="heading-lg">القنّاص — رصاصتك الوحيدة</h2>
                  <p className="text-secondary" style={{ margin: 0 }}>
                    {currentPlayer.sniperShotUsed
                      ? 'لقد استخدمت رصاصتك الوحيدة مسبقاً في هذه الجولة'
                      : 'إن أصبت مافيا يُقصى فوراً، وإن أصبت بريئاً تُقصى معه ندماً في نفس الليلة'}
                  </p>
                </div>

                {!currentPlayer.sniperShotUsed && (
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
                          onClick={() =>
                            setSingleTarget((prev) => (prev === p.id ? null : p.id))
                          }
                        >
                          <span className="player-name">
                            <bdi>{p.name}</bdi>
                          </span>
                          {singleTarget === p.id && <CheckIcon size={18} />}
                        </button>
                      ))}
                  </div>
                )}

                <div className="screen-footer stack-xs">
                  {!currentPlayer.sniperShotUsed && singleTarget && (
                    <button
                      type="button"
                      className="btn btn-primary btn-full"
                      onClick={() =>
                        finishTurn({ sniperTargetId: singleTarget ?? undefined })
                      }
                    >
                      إطلاق الرصاصة وتمرير الجهاز
                    </button>
                  )}
                  <button
                    type="button"
                    className={`btn ${
                      !currentPlayer.sniperShotUsed && singleTarget
                        ? 'btn-secondary'
                        : 'btn-primary'
                    } btn-full`}
                    onClick={() => finishTurn({})}
                  >
                    {currentPlayer.sniperShotUsed
                      ? 'متابعة وتمرير الجهاز'
                      : 'الاحتفاظ بالرصاصة وتمرير الجهاز'}
                  </button>
                </div>
              </>
            )}

            {/* Doctor */}
            {currentPlayer.role === 'doctor' && (
              <>
                <div className="stack-xs">
                  <h2 className="heading-lg">اختر لاعباً لحمايته</h2>
                  <p className="text-secondary" style={{ margin: 0 }}>
                    {!settings.allowDoctorSelfSave
                      ? 'لا يمكنك حماية نفسك حسب قوانين الجلسة'
                      : settings.preventConsecutiveDoctorSave
                      ? 'لا يمكنك حماية نفس اللاعب ليلتين متتاليتين'
                      : 'يمكنك حماية نفسك أو أي لاعب آخر على قيد الحياة'}
                  </p>
                </div>

                <div className="stack-xs">
                  {alivePlayers.map((p) => {
                    const selfBlocked =
                      !settings.allowDoctorSelfSave && p.id === currentPlayer.id;
                    const consecBlocked =
                      settings.preventConsecutiveDoctorSave &&
                      lastDoctorTargetId === p.id;
                    const blocked = selfBlocked || consecBlocked;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        disabled={blocked}
                        className={`player-row selectable ${
                          singleTarget === p.id ? 'selected' : ''
                        }`}
                        style={blocked ? { opacity: 0.45 } : undefined}
                        onClick={() => setSingleTarget(p.id)}
                      >
                        <span className="player-name">
                          <bdi>{p.name}</bdi>
                          {p.id === currentPlayer.id ? ' (أنت)' : ''}
                        </span>
                        {selfBlocked ? (
                          <span className="text-muted">غير مسموح</span>
                        ) : consecBlocked ? (
                          <span className="text-muted">حُمِيَ الليلة الماضية</span>
                        ) : (
                          singleTarget === p.id && <CheckIcon size={18} />
                        )}
                      </button>
                    );
                  })}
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
                    تأكيد الفحص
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

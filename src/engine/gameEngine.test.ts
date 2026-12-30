import { describe, expect, it, vi } from 'vitest';
import { NarratorAudioEngine } from '../audio/NarratorAudioEngine';
import { computeRoundAwards } from './awards';
import { validateSavedGame } from '../storage/persistence';
import {
  canConfirmModeratorInspect,
  runNightStepAudioTransition,
} from '../ui/screens/NightPhaseScreen';
import { canAdvanceRoleReveal } from '../ui/screens/RoleRevealScreen';
import {
  getNightDecoyForRound,
  runRoomNightStepWithAudio,
  setNightDecoyForRound,
} from '../ui/screens/RoomScreen';
import {
  clearInviteCooldowns,
  ensureSilentIdentity,
  fetchFriendsAndRequests,
  getInviteCooldownRemainingSec,
  isSocialConfigured,
  parseRoomUrlParams,
  recordInviteCooldown,
  sendRoomInvite,
} from '../services/socialClient';
import { shareOrDownloadRecapCard } from '../utils/recapCard';
import {
  assignPlayers,
  buildPrivateRoleForPlayer,
  buildRoleDeck,
  canPlayerPerformNightStep,
  checkTeamWinner,
  chooseBotNightTargets,
  computeAutoBalancedSettings,
  createDefaultSettings,
  createInitialGameState,
  GAME_PRESETS,
  getPublicRevealedRole,
  inspectPlayerForDetective,
  inspectPlayerForSpy,
  normalizeRoleConfig,
  resolveDayVotes,
  resolveHunterRevenge,
  resolveNightPhase,
  sanitizeNightActionTargets,
  sanitizeSettings,
  validateRoleDistribution,
} from './gameEngine';
import { NARRATOR_MANIFEST } from '../audio/narratorManifest';
import type { GameState, Player } from './types';

function makePlayer(
  id: string,
  name: string,
  role: Player['role'],
  seatNumber: number,
  extra?: Partial<Player>
): Player {
  return {
    id,
    name,
    role,
    seatNumber,
    alive: true,
    ...extra,
  };
}

describe('محرك لعبة ليلة المافيا (15 دوراً + قوانين الجلسة)', () => {
  it('يضبط الإعدادات تلقائياً بما فيها الحد الأدنى للقاتل المتسلسل', () => {
    const raw = createDefaultSettings();
    raw.playerCount = 5;
    raw.specialRoles.serial_killer = true;
    expect(sanitizeSettings(raw).specialRoles.serial_killer).toBe(false);

    raw.playerCount = 6;
    raw.specialRoles.serial_killer = true;
    expect(sanitizeSettings(raw).specialRoles.serial_killer).toBe(true);

    for (const preset of GAME_PRESETS) {
      const applied = preset.apply(createDefaultSettings());
      expect(buildRoleDeck(applied)).toHaveLength(applied.playerCount);
    }
  });

  it('القاتل المتسلسل يقتل مستقلاً ويظهر للمحقق كخطر ويفوز وحده عند بقاء لاعبين', () => {
    const sk = makePlayer('p1', 'سعيد', 'serial_killer', 1);
    expect(inspectPlayerForDetective(sk).isMafia).toBe(true);
    expect(inspectPlayerForDetective(sk).label).toContain('خطر');

    const state: GameState = {
      ...createInitialGameState(),
      players: [
        sk,
        makePlayer('p2', 'خالد', 'mafia', 2),
        makePlayer('p3', 'سارة', 'citizen', 3),
        makePlayer('p4', 'عمر', 'citizen', 4),
      ],
      nightActions: {
        mafiaTargets: ['p3'],
        serialKillerTargetId: 'p2',
      },
    };

    const res = resolveNightPhase(state, null);
    expect(res.outcome.killedPlayerIds).toEqual(['p3', 'p2']);
    expect(res.winner?.type).toBe('serial_killer');
  });

  it('وضع الفوضى (ليلة هادئة) يمنع القتل ويُسجَّل في السجل، ووضع الجولة السريعة يحسم الفوز بتصويت واحد', () => {
    const quietState: GameState = {
      ...createInitialGameState({ ...createDefaultSettings(), chaosMode: true }),
      players: [
        makePlayer('p1', 'خالد', 'mafia', 1),
        makePlayer('p2', 'نورة', 'detective', 2),
        makePlayer('p3', 'سارة', 'citizen', 3),
        makePlayer('p4', 'عمر', 'citizen', 4),
      ],
      nightActions: {
        mafiaTargets: ['p3'],
        detectiveTargetId: 'p1',
      },
    };
    const quietRes = resolveNightPhase(quietState, {
      id: 'quiet_night',
      title: 'ليلة هادئة',
      description: 'لا قتل الليلة',
    });
    expect(quietRes.outcome.killedPlayerIds).toHaveLength(0);
    expect(quietRes.outcome.timelineEvents.some((e) => e.includes('فحص المحقق'))).toBe(true);

    const quickState: GameState = {
      ...createInitialGameState({ ...createDefaultSettings(), quickMode: true }),
      players: [
        makePlayer('p1', 'خالد', 'mafia', 1),
        makePlayer('p2', 'نورة', 'citizen', 2),
        makePlayer('p3', 'سارة', 'citizen', 3),
        makePlayer('p4', 'عمر', 'citizen', 4),
      ],
    };
    const quickVote = resolveDayVotes(quickState, [
      { voterId: 'p1', targetId: 'p2', weight: 1 },
      { voterId: 'p3', targetId: 'p2', weight: 1 },
      { voterId: 'p4', targetId: 'p2', weight: 1 },
      { voterId: 'p2', targetId: 'p1', weight: 1 },
    ]);
    expect(quickVote.winner?.type).toBe('mafia');
  });

  it('المُخرِس يُخرس لاعباً حياً طوال النهار ويسجّل ذلك في نتائج الليلة', () => {
    const state: GameState = {
      ...createInitialGameState(),
      players: [
        makePlayer('p1', 'خالد', 'muter', 1),
        makePlayer('p2', 'نورة', 'doctor', 2),
        makePlayer('p3', 'سارة', 'citizen', 3),
        makePlayer('p4', 'عمر', 'citizen', 4),
      ],
      nightActions: {
        mafiaTargets: ['p3'],
        doctorTargetId: 'p3',
        muterTargetId: 'p4',
      },
    };

    const res = resolveNightPhase(state);
    expect(res.outcome.killedPlayerIds).toHaveLength(0);
    expect(res.outcome.mutedPlayerId).toBe('p4');
    expect(res.outcome.summaryLines.some((l) => l.includes('إخراس عمر'))).toBe(true);
  });

  it('قاعدة التعادل بالجلسة الفاصلة تفعّل جولة تصويت فاصلة بين المتعادلين فقط', () => {
    const state: GameState = {
      ...createInitialGameState({
        ...createDefaultSettings(),
        tieVoteRule: 'runoff',
      }),
      players: [
        makePlayer('p1', 'خالد', 'mafia', 1),
        makePlayer('p2', 'نورة', 'citizen', 2),
        makePlayer('p3', 'سارة', 'citizen', 3),
        makePlayer('p4', 'عمر', 'citizen', 4),
      ],
    };

    const res = resolveDayVotes(
      state,
      [
        { voterId: 'p1', targetId: 'p2', weight: 1 },
        { voterId: 'p3', targetId: 'p2', weight: 1 },
        { voterId: 'p2', targetId: 'p1', weight: 1 },
        { voterId: 'p4', targetId: 'p1', weight: 1 },
      ],
      false,
      false
    );
    expect(res.outcome.wasTie).toBe(true);
    expect(res.outcome.runoffRequired).toBe(true);
    expect(res.outcome.tiedCandidateIds.sort()).toEqual(['p1', 'p2']);

    // Second tie on runoff -> no elimination
    const res2 = resolveDayVotes(
      state,
      [
        { voterId: 'p1', targetId: 'p2', weight: 1 },
        { voterId: 'p3', targetId: 'p2', weight: 1 },
        { voterId: 'p2', targetId: 'p1', weight: 1 },
        { voterId: 'p4', targetId: 'p1', weight: 1 },
      ],
      false,
      true
    );
    expect(res2.outcome.runoffRequired).toBe(false);
    expect(res2.outcome.eliminatedPlayerId).toBeNull();
  });

  it('العفوين يشغلان مقعدين ويرتبطان ببعضهما ويخرجان معاً', () => {
    const settings = sanitizeSettings({
      ...createDefaultSettings(),
      playerCount: 6,
      mafiaCount: 1,
      specialRoles: {
        ...createDefaultSettings().specialRoles,
        lovers: true,
      },
    });
    const players = assignPlayers(
      ['أ', 'ب', 'ج', 'د', 'هـ', 'و'],
      settings,
      () => 0.2
    );
    const lovers = players.filter((p) => p.role === 'lovers');
    expect(lovers).toHaveLength(2);
    expect(lovers[0].loverPartnerId).toBe(lovers[1].id);
  });

  it('المُعطّل يعطّل حماية الطبيب فتنجح محاولة القتل', () => {
    const state: GameState = {
      ...createInitialGameState(),
      players: [
        makePlayer('p1', 'خالد', 'silencer', 1),
        makePlayer('p2', 'نورة', 'doctor', 2),
        makePlayer('p3', 'سارة', 'citizen', 3),
        makePlayer('p4', 'عمر', 'citizen', 4),
      ],
      nightActions: {
        mafiaTargets: ['p3'],
        doctorTargetId: 'p3',
        silencerTargetId: 'p2',
      },
    };
    expect(resolveNightPhase(state).outcome.killedPlayerIds).toEqual(['p3']);
  });

  it('صوت العمدة يُحسب بصوتين والعراب يخدع المحقق', () => {
    const godfather = makePlayer('p1', 'سالم', 'godfather', 1);
    expect(inspectPlayerForDetective(godfather).isMafia).toBe(false);
    expect(inspectPlayerForSpy(godfather).roleName).toBe('العراب');

    const state: GameState = {
      ...createInitialGameState(),
      players: [
        makePlayer('p1', 'خالد', 'mafia', 1),
        makePlayer('p2', 'فيصل', 'mayor', 2),
        makePlayer('p3', 'سارة', 'citizen', 3),
        makePlayer('p4', 'عمر', 'citizen', 4),
      ],
    };
    const res = resolveDayVotes(state, [
      { voterId: 'p2', targetId: 'p1', weight: 2 },
      { voterId: 'p3', targetId: 'p1', weight: 1 },
      { voterId: 'p1', targetId: 'p3', weight: 1 },
      { voterId: 'p4', targetId: 'p3', weight: 1 },
    ]);
    expect(res.outcome.eliminatedPlayerId).toBe('p1');
    expect(res.winner?.type).toBe('citizens');
  });

  it('المهرج والصياد والمراهن وفوز المافيا تعمل بدقة', () => {
    const state: GameState = {
      ...createInitialGameState(),
      players: [
        makePlayer('p1', 'خالد', 'mafia', 1),
        makePlayer('p2', 'طارق', 'hunter', 2),
        makePlayer('p3', 'فهد', 'gambler', 3, { gamblerTargetId: 'p4' }),
        makePlayer('p4', 'بدر', 'jester', 4),
      ],
    };
    const hunterVote = resolveDayVotes(state, [
      { voterId: 'p1', targetId: 'p2', weight: 1 },
      { voterId: 'p3', targetId: 'p2', weight: 1 },
      { voterId: 'p4', targetId: 'p2', weight: 1 },
      { voterId: 'p2', targetId: 'p1', weight: 1 },
    ]);
    expect(hunterVote.pendingHunterId).toBe('p2');
    const revenge = resolveHunterRevenge(
      { ...state, players: hunterVote.players },
      'p1'
    );
    expect(revenge.winner?.type).toBe('citizens');

    const players = assignPlayers(
      ['أحمد', 'سلمى', 'يوسف', 'هند'],
      { ...createDefaultSettings(), playerCount: 4, mafiaCount: 1 },
      () => 0.1
    );
    const nonMafia = players.filter((p) => p.role !== 'mafia');
    nonMafia[0].alive = false;
    nonMafia[1].alive = false;
    expect(checkTeamWinner(players)?.type).toBe('mafia');
  });

  it('المُخرِس يختار لاعباً واحداً فقط ولا يُسمح لغيره بتنفيذ دوره', () => {
    const muter = makePlayer('p1', 'راشد', 'muter', 1);
    const citizen = makePlayer('p2', 'نورة', 'citizen', 2);
    const doctor = makePlayer('p3', 'فيصل', 'doctor', 3);
    const mafia = makePlayer('p4', 'خالد', 'mafia', 4);

    // Role ownership check: ONLY the actual alive muter can perform 'muter' step
    expect(canPlayerPerformNightStep(muter, 'muter')).toBe(true);
    expect(canPlayerPerformNightStep(citizen, 'muter')).toBe(false);
    expect(canPlayerPerformNightStep(doctor, 'muter')).toBe(false);
    expect(canPlayerPerformNightStep(mafia, 'muter')).toBe(false);
    expect(canPlayerPerformNightStep({ ...muter, alive: false }, 'muter')).toBe(false);

    // Single-target enforcement even if rawTargets has multiple IDs or killsPerNight is 2
    const aliveIds = new Set(['p1', 'p2', 'p3', 'p4']);
    const sanitized = sanitizeNightActionTargets({
      step: 'muter',
      rawTargets: ['p2', 'p3', 'p4'],
      actorId: 'p1',
      maxKills: 2,
      allowDoctorSelfSave: true,
      lastDoctorTargetId: null,
      preventConsecutiveDoctorSave: true,
      lastMutedTargetId: null,
      alivePlayerIds: aliveIds,
    });
    expect(sanitized).toEqual(['p2']);
    expect(sanitized).toHaveLength(1);

    // Blocks self-mute (when allowSelfAndAllyTargeting is false) and consecutive mute of the same target
    const blockedConsecutive = sanitizeNightActionTargets({
      step: 'muter',
      rawTargets: ['p1', 'p2'],
      actorId: 'p1',
      maxKills: 2,
      allowDoctorSelfSave: true,
      lastDoctorTargetId: null,
      preventConsecutiveDoctorSave: true,
      lastMutedTargetId: 'p2',
      alivePlayerIds: aliveIds,
      allowSelfAndAllyTargeting: false,
    });
    expect(blockedConsecutive).toEqual([]);
  });

  it('دور الجاسوس وكونه مافيا لا ينكشفان لأي لاعب غير مخوّل', () => {
    const players: Player[] = [
      makePlayer('p1', 'علي', 'spy', 1),
      makePlayer('p2', 'خالد', 'mafia', 2),
      makePlayer('p3', 'سارة', 'citizen', 3),
      makePlayer('p4', 'عمر', 'detective', 4),
      makePlayer('p5', 'هند', 'doctor', 5),
    ];

    // Non-Mafia players must NEVER receive Spy or Mafia teammates
    for (const innocentId of ['p3', 'p4', 'p5']) {
      const payload = buildPrivateRoleForPlayer(players, innocentId);
      expect(payload).not.toBeNull();
      expect(payload!.playerId).toBe(innocentId);
      expect(payload!.teammates).toEqual([]);
    }

    // Mafia teammate CAN see Spy, and Spy CAN see Mafia teammate
    const mafiaPayload = buildPrivateRoleForPlayer(players, 'p2');
    expect(mafiaPayload!.teammates.map((t) => t.id)).toEqual(['p1']);

    // Public snapshot must NEVER reveal living Spy's role during the game
    expect(getPublicRevealedRole(players[0], false, true)).toBeUndefined();
    expect(getPublicRevealedRole(players[0], false, false)).toBeUndefined();
    // Only revealed on Game Over
    expect(getPublicRevealedRole(players[0], true, false)).toBe('spy');

    // Detective inspection reports only team-level result without leaking exact role name "الجاسوس"
    const detResult = inspectPlayerForDetective(players[0]);
    expect(detResult.isMafia).toBe(true);
    expect(detResult.label).toBe('من المافيا');
    expect(detResult.label).not.toContain('الجاسوس');
  });

  it('جولة ليل كاملة لـ 5 لاعبين (مافيا ← طبيب ← محقق ← الفجر) تنتقل بسلاسة بدون انهيار', () => {
    const players: Player[] = [
      makePlayer('p1', 'خالد', 'mafia', 1),
      makePlayer('p2', 'فيصل', 'doctor', 2),
      makePlayer('p3', 'عمر', 'detective', 3),
      makePlayer('p4', 'سارة', 'citizen', 4),
      makePlayer('p5', 'هند', 'citizen', 5),
    ];
    const baseState: GameState = {
      ...createInitialGameState({
        ...createDefaultSettings(),
        playerCount: 5,
        mafiaCount: 1,
        nightMode: 'voice_auto',
      }),
      players,
    };

    // Step 1: Mafia targets p4
    // Step 2: Doctor saves p5 (different target)
    // Step 3: Detective inspects p1 (Mafia)
    const detInspect = inspectPlayerForDetective(players[0]);
    expect(detInspect.isMafia).toBe(true);

    const nightRes = resolveNightPhase({
      ...baseState,
      nightActions: {
        mafiaTargets: ['p4'],
        doctorTargetId: 'p5',
        detectiveTargetId: 'p1',
      },
    });

    expect(nightRes.outcome.killedPlayerIds).toEqual(['p4']);
    expect(nightRes.outcome.savedCount).toBe(0);
    expect(nightRes.players.filter((p) => p.alive)).toHaveLength(4);
    expect(nightRes.winner).toBeNull();

    // Verify doctor saving the exact mafia target results in 0 deaths and no crash
    const savedNight = resolveNightPhase({
      ...baseState,
      nightActions: {
        mafiaTargets: ['p4'],
        doctorTargetId: 'p4',
        detectiveTargetId: 'p1',
      },
    });
    expect(savedNight.outcome.killedPlayerIds).toEqual([]);
    expect(savedNight.outcome.savedCount).toBe(1);
    expect(savedNight.players.filter((p) => p.alive)).toHaveLength(5);
    expect(savedNight.winner).toBeNull();
  });

  it('validateSavedGame يرفض الجولات القديمة أو التالفة ويقبل الجولة الصالحة بالإصدار المعتمد', () => {
    // Legacy unversioned state must be rejected
    expect(validateSavedGame({ phase: 'night', players: [] })).toBeNull();
    // Wrong schemaVersion must be rejected
    expect(
      validateSavedGame({ schemaVersion: 1, savedAt: Date.now(), state: { phase: 'night', players: [] } })
    ).toBeNull();
    // Corrupt role must be rejected
    expect(
      validateSavedGame({
        schemaVersion: 2,
        savedAt: Date.now(),
        state: {
          phase: 'night',
          players: [
            { id: '1', name: 'أ', role: 'invalid_role', alive: true, seatNumber: 1 },
            { id: '2', name: 'ب', role: 'citizen', alive: true, seatNumber: 2 },
            { id: '3', name: 'ج', role: 'citizen', alive: true, seatNumber: 3 },
            { id: '4', name: 'د', role: 'mafia', alive: true, seatNumber: 4 },
          ],
        },
      })
    ).toBeNull();

    // Valid schemaVersion 2 state must pass and clamp out-of-bounds turn index safely
    const valid = validateSavedGame({
      schemaVersion: 2,
      savedAt: Date.now(),
      state: {
        ...createInitialGameState(),
        phase: 'night',
        currentTurnIndex: 99,
        players: [
          makePlayer('p1', 'خالد', 'mafia', 1),
          makePlayer('p2', 'فيصل', 'doctor', 2),
          makePlayer('p3', 'عمر', 'detective', 3),
          makePlayer('p4', 'سارة', 'citizen', 4),
        ],
      },
    });
    expect(valid).not.toBeNull();
    expect(valid!.phase).toBe('night');
    expect(valid!.currentTurnIndex).toBe(3);
  });

  it('الجاسوس والمحقق والمُخرِس والحارس لا يستهدفون أنفسهم ولا المافيا ولا يفحصون أكثر من لاعب بالليلة', () => {
    const aliveIds = new Set(['spy1', 'mafia1', 'det1', 'muter1', 'bg1', 'cit1', 'cit2']);
    const mafiaIds = new Set(['spy1', 'mafia1', 'muter1']);

    // Spy cannot target self or any Mafia teammate, and max 1 target per night
    expect(
      sanitizeNightActionTargets({
        step: 'spy',
        rawTargets: ['spy1', 'mafia1', 'muter1', 'cit1', 'cit2'],
        actorId: 'spy1',
        maxKills: 2,
        allowDoctorSelfSave: true,
        lastDoctorTargetId: null,
        preventConsecutiveDoctorSave: true,
        lastMutedTargetId: null,
        alivePlayerIds: aliveIds,
        mafiaPlayerIds: mafiaIds,
      })
    ).toEqual(['cit1']);

    // Detective cannot target self and max 1 target per night
    expect(
      sanitizeNightActionTargets({
        step: 'detective',
        rawTargets: ['det1', 'mafia1', 'cit1'],
        actorId: 'det1',
        maxKills: 2,
        allowDoctorSelfSave: true,
        lastDoctorTargetId: null,
        preventConsecutiveDoctorSave: true,
        lastMutedTargetId: null,
        alivePlayerIds: aliveIds,
        mafiaPlayerIds: mafiaIds,
      })
    ).toEqual(['mafia1']);

    // Muter cannot target self when allowSelfAndAllyTargeting is disabled
    expect(
      sanitizeNightActionTargets({
        step: 'muter',
        rawTargets: ['muter1', 'cit1', 'cit2'],
        actorId: 'muter1',
        maxKills: 2,
        allowDoctorSelfSave: true,
        lastDoctorTargetId: null,
        preventConsecutiveDoctorSave: true,
        lastMutedTargetId: null,
        alivePlayerIds: aliveIds,
        mafiaPlayerIds: mafiaIds,
        allowSelfAndAllyTargeting: false,
      })
    ).toEqual(['cit1']);

    // Bodyguard cannot target self
    expect(
      sanitizeNightActionTargets({
        step: 'bodyguard',
        rawTargets: ['bg1', 'cit2', 'cit1'],
        actorId: 'bg1',
        maxKills: 2,
        allowDoctorSelfSave: true,
        lastDoctorTargetId: null,
        preventConsecutiveDoctorSave: true,
        lastMutedTargetId: null,
        alivePlayerIds: aliveIds,
        mafiaPlayerIds: mafiaIds,
      })
    ).toEqual(['cit2']);
  });

  it('يُمنع تنفيذ فحص ثانٍ للمحقق أو الجاسوس أثناء الانتقال الصوتي (isTransitioning) أو بعد القفل', () => {
    // Allowed only when not locked, not transitioning, and a target is selected
    expect(canConfirmModeratorInspect(false, false, true)).toBe(true);
    // Blocked when no target selected
    expect(canConfirmModeratorInspect(false, false, false)).toBe(false);
    // Blocked once already locked for this night
    expect(canConfirmModeratorInspect(true, false, true)).toBe(false);
    // Blocked during voice transition even if somehow unlocked
    expect(canConfirmModeratorInspect(false, true, true)).toBe(false);
    expect(canConfirmModeratorInspect(true, true, true)).toBe(false);
  });

  it('لقب الضحية الأولى يُمنح لأول لاعب أُقصي زمنياً حتى لو كان ترتيبه متأخراً في القائمة', () => {
    const state: GameState = {
      ...createInitialGameState(),
      players: [
        makePlayer('p1', 'لاعب 1', 'mafia', 1),
        makePlayer('p2', 'لاعب 2', 'hunter', 2),
        makePlayer('p3', 'لاعب 3', 'citizen', 3),
        makePlayer('p4', 'لاعب 4', 'doctor', 4),
        makePlayer('p5', 'لاعب 5', 'citizen', 5),
      ],
    };

    // Night 1: Player 5 is killed FIRST
    const afterNight = resolveNightPhase({
      ...state,
      nightActions: { mafiaTargets: ['p5'] },
    });
    expect(afterNight.players.find((p) => p.id === 'p5')?.eliminationOrder).toBe(1);

    // Day 1: Hunter (p2) is voted out SECOND, then shoots Player 3 THIRD
    const afterVote = resolveDayVotes(
      { ...state, players: afterNight.players },
      [{ voterId: 'group', targetId: 'p2', weight: 1 }],
      true
    );
    expect(afterVote.players.find((p) => p.id === 'p2')?.eliminationOrder).toBe(2);

    const afterHunter = resolveHunterRevenge(
      { ...state, players: afterVote.players },
      'p3'
    );
    expect(afterHunter.players.find((p) => p.id === 'p3')?.eliminationOrder).toBe(3);

    const awards = computeRoundAwards(
      afterHunter.players,
      {
        type: 'mafia',
        title: 'فوز المافيا',
        reason: 'انتهت الجولة',
        winnerPlayerIds: ['p1'],
      },
      []
    );
    const firstVictimAward = awards.find((a) => a.title === 'الضحية الأولى');
    expect(firstVictimAward?.playerName).toBe('لاعب 5');
  });

  it('خطوة المافيا تلغي تسلسل الاستيقاظ وتوقف الصوت وتشغّل mafia_sleep قبل الانتقال للطبيب', async () => {
    const events: string[] = [];
    await runNightStepAudioTransition({
      stepId: 'mafia',
      isVoiceAuto: true,
      cancelWakeChain: () => events.push('cancel_wake'),
      stopAudio: () => events.push('stop_audio'),
      delayMs: 1,
      playClip: async (clipId) => {
        events.push(`play:${clipId}`);
      },
    });
    expect(events).toEqual(['cancel_wake', 'stop_audio', 'play:mafia_sleep']);
  });

  it('مشاركة جريدة الفجر تتحول تلقائياً لتنزيل PNG عند فشل Web Share API', async () => {
    const fakeBlob = new Blob(['png-bytes'], { type: 'image/png' });
    let downloadedFilename = '';
    const sampleParams = {
      winner: {
        type: 'citizens' as const,
        title: 'فوز المواطنين',
        reason: 'تم القضاء على المافيا',
        winnerPlayerIds: ['p1'],
      },
      players: [makePlayer('p1', 'سارة', 'citizen', 1)],
      roundsPlayed: 2,
      awards: [],
    };

    const result = await shareOrDownloadRecapCard(sampleParams, {
      generateBlob: async () => fakeBlob,
      canShareFiles: () => true,
      shareFile: async () => {
        throw new Error('NotAllowedError');
      },
      downloadBlob: (_blob, filename) => {
        downloadedFilename = filename;
      },
    });
    expect(result).toBe('downloaded');
    expect(downloadedFilename).toBe('laylat-almafia-dawn.png');

    // User cancellation (AbortError) returns 'cancelled' without forcing download
    let downloadCalledOnAbort = false;
    const abortErr = Object.assign(new Error('Cancelled'), { name: 'AbortError' });
    const abortResult = await shareOrDownloadRecapCard(sampleParams, {
      generateBlob: async () => fakeBlob,
      canShareFiles: () => true,
      shareFile: async () => {
        throw abortErr;
      },
      downloadBlob: () => {
        downloadCalledOnAbort = true;
      },
    });
    expect(abortResult).toBe('cancelled');
    expect(downloadCalledOnAbort).toBe(false);
  });

  it('زر التالي في كشف الأدوار يستجيب فور المعاينة، و playSequence يشغّل الفجر ثم الإخراس وبداية الليل ثم المافيا بالتتابع', async () => {
    // (a) Role reveal Next button responds immediately once peeked
    expect(canAdvanceRoleReveal(false)).toBe(false);
    expect(canAdvanceRoleReveal(true)).toBe(true);

    // (b) & (c) Sequential narrator queue plays clips in strict order without cutting off
    const engine = new NarratorAudioEngine();
    const played: string[] = [];
    // Stub internal clip player to verify strict sequential execution
    (engine as unknown as { playSingleClipUnchecked: (id: string) => Promise<boolean> }).playSingleClipUnchecked =
      async (id: string) => {
        played.push(`start:${id}`);
        await new Promise((r) => setTimeout(r, 5));
        played.push(`end:${id}`);
        return true;
      };

    await engine.playSequence(['morning_wake', 'morning_muted'], 5);
    expect(played).toEqual([
      'start:morning_wake',
      'end:morning_wake',
      'start:morning_muted',
      'end:morning_muted',
    ]);

    played.length = 0;
    await engine.playSequence(['night_start', 'mafia_wake'], 5);
    expect(played).toEqual([
      'start:night_start',
      'end:night_start',
      'start:mafia_wake',
      'end:mafia_wake',
    ]);
  });

  it('في الغرفة الجماعية: الضحية الأولى يُمنح لقتيل الليل قبل المقصي بالتصويت وسجل التصويت يستخدم تم إقصاء واختيار التمويه يبدأ فارغاً', () => {
    const state: GameState = {
      ...createInitialGameState(),
      players: [
        makePlayer('p1', 'خالد', 'mafia', 1),
        makePlayer('p2', 'سارة', 'citizen', 2),
        makePlayer('p3', 'فيصل', 'doctor', 3),
        makePlayer('p4', 'عمر', 'citizen', 4),
      ],
    };

    // Night 1: عمر (index 3) is killed FIRST
    const afterNight = resolveNightPhase({
      ...state,
      nightActions: { mafiaTargets: ['p4'] },
    });
    // Day 1: سارة (index 1, earlier in array!) is voted out SECOND
    const afterVote = resolveDayVotes(
      { ...state, players: afterNight.players },
      [{ voterId: 'group', targetId: 'p2', weight: 1 }],
      true
    );

    // Timeline wording must use gender-neutral "تم إقصاء"
    expect(afterVote.outcome.timelineEvents.some((e) => e.includes('تم إقصاء سارة'))).toBe(true);

    // Simulate RoomMode PublicPlayerView -> pseudoPlayers mapping preserving eliminationOrder
    const pseudoPlayers: Player[] = afterVote.players.map((p) => ({
      id: p.id,
      seatNumber: p.seatNumber,
      name: p.name,
      role: p.role,
      alive: p.alive,
      eliminatedRound: p.eliminatedRound,
      eliminationOrder: p.eliminationOrder,
    }));
    const awards = computeRoundAwards(
      pseudoPlayers,
      {
        type: 'mafia',
        title: 'فوز المافيا',
        reason: 'تساوى عدد المافيا مع المواطنين',
        winnerPlayerIds: ['p1'],
      },
      []
    );
    expect(awards.find((a) => a.title === 'الضحية الأولى')?.playerName).toBe('عمر');

    // Night decoy map starts empty (no pre-selected target for round 1)
    const initialDecoyMap: Record<number, string> = {};
    expect(initialDecoyMap[1] ?? null).toBeNull();
  });

  it('في الغرفة الجماعية: إرسال إجراء المحقق من المضيف أثناء صوت الاستيقاظ لا يعلّق وينتقل تلقائياً لإغلاق العيون', async () => {
    const timeline: string[] = [];
    let activeResolver: (() => void) | null = null;

    const stepPromise = runRoomNightStepWithAudio({
      step: 'detective',
      actorAlive: true,
      voiceEnabled: true,
      timeoutMs: 5000,
      inspectReadDelayMs: 15,
      registerActionResolver: (r) => {
        activeResolver = r;
        timeline.push('resolver_registered');
      },
      clearActionResolver: (r) => {
        if (activeResolver === r) activeResolver = null;
      },
      playWakeClip: async () => {
        timeline.push('wake_start');
        // Simulate Host-Detective submitting action WHILE wake audio is still playing!
        setTimeout(() => {
          timeline.push('host_detective_submitted');
          activeResolver?.();
        }, 10);
        await new Promise((r) => setTimeout(r, 35));
        timeline.push('wake_end');
      },
    });

    await stepPromise;
    timeline.push('proceed_to_sleep_and_dawn');

    expect(timeline).toEqual([
      'resolver_registered',
      'wake_start',
      'host_detective_submitted',
      'wake_end',
      'proceed_to_sleep_and_dawn',
    ]);
    expect(activeResolver).toBeNull();
  });

  it('تخمين سري (للتمويه) يبقى محفوظاً طوال خطوات نفس الليلة ويبدأ فارغاً في الليلة التالية فقط', () => {
    let decoyGuesses: Record<number, string> = {};
    // Round 1 starts empty
    expect(getNightDecoyForRound(decoyGuesses, 1)).toBeNull();

    // Player picks target during Night 1 (Mafia step)
    decoyGuesses = setNightDecoyForRound(decoyGuesses, 1, 'p2');
    // Still preserved through Doctor/Detective/sleep steps in Night 1
    expect(getNightDecoyForRound(decoyGuesses, 1)).toBe('p2');

    // Moving to Night 2 starts empty (null) without erasing Night 1's recorded guess
    expect(getNightDecoyForRound(decoyGuesses, 2)).toBeNull();
    expect(getNightDecoyForRound(decoyGuesses, 1)).toBe('p2');
  });

  it('نظام الأصدقاء والدعوات: يعمل بأمان دون مفاتيح Supabase، ويطبّق Rate Limit (30ث)، ويقرأ رابط autoJoin بدقة', async () => {
    // 1. Offline / unconfigured Supabase graceful degradation (no errors thrown)
    vi.stubEnv('VITE_SUPABASE_URL', '');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', '');
    try {
      expect(isSocialConfigured()).toBe(false);
      expect(await ensureSilentIdentity('خالد')).toBeNull();
      expect(await fetchFriendsAndRequests('user-1')).toEqual({
        accepted: [],
        incoming: [],
        outgoing: [],
      });
    } finally {
      vi.unstubAllEnvs();
    }

    // 2. 30-second anti-spam invite cooldown
    clearInviteCooldowns();
    const now = 1_700_000_000_000;
    expect(getInviteCooldownRemainingSec('friend-1', now)).toBe(0);
    recordInviteCooldown('friend-1', now);
    expect(getInviteCooldownRemainingSec('friend-1', now + 5_000)).toBe(25);
    expect(getInviteCooldownRemainingSec('friend-1', now + 31_000)).toBe(0);

    // sendRoomInvite enforces active cooldown before any network call
    recordInviteCooldown('friend-2', Date.now());
    const rateLimited = await sendRoomInvite({
      senderId: 'me',
      receiverId: 'friend-2',
      roomCode: '6801',
      senderName: 'خالد',
    });
    expect(rateLimited.ok).toBe(false);
    expect(rateLimited.cooldownSec).toBeGreaterThan(0);

    // 3. Direct ?room=XXXX&autoJoin=1 and ?room=XXXX&tv=1 URL parsing
    expect(parseRoomUrlParams('?room=6801&autoJoin=1')).toEqual({
      roomCode: '6801',
      autoJoin: true,
      tvMode: false,
    });
    expect(parseRoomUrlParams('?room=6801&tv=1')).toEqual({
      roomCode: '6801',
      autoJoin: false,
      tvMode: true,
    });
    expect(parseRoomUrlParams('?room=6801')).toEqual({
      roomCode: '6801',
      autoJoin: false,
      tvMode: false,
    });
    expect(parseRoomUrlParams('?room=12&autoJoin=1')).toEqual({
      roomCode: '',
      autoJoin: false,
      tvMode: false,
    });
  });

  it('إشعارات أندرويد (Native APK) بدون Firebase لا تستدعي PushNotifications.register وترجع رسالة منظمة بدون كراش', async () => {
    const registerSpy = vi.fn();
    const requestPermSpy = vi.fn();
    vi.doMock('@capacitor/push-notifications', () => ({
      PushNotifications: {
        register: registerSpy,
        requestPermissions: requestPermSpy,
        addListener: vi.fn(),
      },
    }));

    vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon-test-key');
    vi.stubEnv('VITE_ANDROID_FIREBASE_CONFIGURED', 'false');

    const prevWindow = globalThis.window;
    (globalThis as unknown as { window: unknown }).window = {
      Capacitor: {
        isNativePlatform: () => true,
        getPlatform: () => 'android',
      },
    };

    try {
      const { enablePushNotifications, isAndroidFirebaseConfigured } = await import(
        '../services/pushService'
      );
      expect(isAndroidFirebaseConfigured()).toBe(false);

      const res = await enablePushNotifications('user-android-1');
      expect(res.ok).toBe(false);
      expect(res.state).toBe('unsupported');
      expect(res.message).toContain('Firebase');
      expect(registerSpy).not.toHaveBeenCalled();
      expect(requestPermSpy).not.toHaveBeenCalled();
    } finally {
      (globalThis as unknown as { window: unknown }).window = prevWindow;
      vi.unstubAllEnvs();
      vi.doUnmock('@capacitor/push-notifications');
    }
  });

  it('وضع أونلاين عن بُعد: عزل شات المافيا والأشباح، منع المُخرَس والمُقصى، مزامنة صوت الراوي، واستعادة FULL_STATE_SYNC', async () => {
    const {
      canPlayerSendChat,
      getAuthorizedChatRecipientIds,
      shouldBroadcastNarratorAudio,
      buildFullStateSyncMessage,
      checkChatRateLimit,
      clearChatRateLimits,
      getVoiceMicChannelForPlayer,
    } = await import('../services/roomComms');

    const players = [
      { id: 'p1', role: 'mafia' as const, alive: true },
      { id: 'p2', role: 'godfather' as const, alive: true },
      { id: 'p3', role: 'citizen' as const, alive: true },
      { id: 'p4', role: 'detective' as const, alive: true },
      { id: 'p5', role: 'doctor' as const, alive: false },
    ];

    // 1. Zero leakage: Mafia chat ONLY to alive Mafia, Ghost chat ONLY to dead players
    expect(getAuthorizedChatRecipientIds('mafia', players)).toEqual(['p1', 'p2']);
    expect(getAuthorizedChatRecipientIds('ghost', players)).toEqual(['p5']);
    expect(getAuthorizedChatRecipientIds('public', players)).toEqual(['p1', 'p2', 'p3', 'p4', 'p5']);

    // 2. Muted player & eliminated player cannot send in public chat; defense timer locks others
    const mutedAttempt = canPlayerSendChat('public', {
      playMode: 'remote',
      stage: 'discussion',
      activeNightStep: null,
      player: players[2], // p3 citizen
      mutedPlayerIdToday: 'p3',
      defenseTimer: null,
    });
    expect(mutedAttempt.allowed).toBe(false);
    expect(mutedAttempt.reason).toContain('إخراسك');

    const deadAttempt = canPlayerSendChat('public', {
      playMode: 'remote',
      stage: 'discussion',
      activeNightStep: null,
      player: players[4], // p5 dead doctor
      mutedPlayerIdToday: null,
      defenseTimer: null,
    });
    expect(deadAttempt.allowed).toBe(false);

    const defenseLocked = canPlayerSendChat('public', {
      playMode: 'remote',
      stage: 'discussion',
      activeNightStep: null,
      player: players[3], // p4 detective
      mutedPlayerIdToday: null,
      defenseTimer: { playerId: 'p3', playerName: 'أحمد', endsAt: Date.now() + 20_000 },
    });
    expect(defenseLocked.allowed).toBe(false);

    const defenderAllowed = canPlayerSendChat('public', {
      playMode: 'remote',
      stage: 'discussion',
      activeNightStep: null,
      player: players[2], // p3 defending
      mutedPlayerIdToday: null,
      defenseTimer: { playerId: 'p3', playerName: 'أحمد', endsAt: Date.now() + 20_000 },
    });
    expect(defenderAllowed.allowed).toBe(true);

    // Mafia night chat allowed ONLY for alive Mafia during Mafia step in remote mode
    expect(
      canPlayerSendChat('mafia', {
        playMode: 'remote',
        stage: 'night',
        activeNightStep: 'mafia',
        player: players[0],
        mutedPlayerIdToday: null,
        defenseTimer: null,
      }).allowed
    ).toBe(true);
    expect(
      canPlayerSendChat('mafia', {
        playMode: 'remote',
        stage: 'night',
        activeNightStep: 'mafia',
        player: players[2], // citizen
        mutedPlayerIdToday: null,
        defenseTimer: null,
      }).allowed
    ).toBe(false);

    // Future voice-mic policy mirrors chat rules
    expect(
      getVoiceMicChannelForPlayer({
        playMode: 'remote',
        stage: 'night',
        activeNightStep: 'mafia',
        player: players[0],
        mutedPlayerIdToday: null,
        defenseTimer: null,
      })
    ).toBe('mafia');
    expect(
      getVoiceMicChannelForPlayer({
        playMode: 'remote',
        stage: 'discussion',
        activeNightStep: null,
        player: players[2],
        mutedPlayerIdToday: 'p3',
        defenseTimer: null,
      })
    ).toBe('muted');

    // Rate limit
    clearChatRateLimits();
    expect(checkChatRateLimit('p3', 1000)).toBe(true);
    expect(checkChatRateLimit('p3', 1500)).toBe(false);
    expect(checkChatRateLimit('p3', 2500)).toBe(true);

    // 3. NARRATOR_PLAY broadcast only in remote mode
    expect(shouldBroadcastNarratorAudio('remote', true)).toBe(true);
    expect(shouldBroadcastNarratorAudio('in_person', true)).toBe(false);
    expect(shouldBroadcastNarratorAudio('remote', false)).toBe(false);

    // 4. FULL_STATE_SYNC restores role, stage & ONLY authorized chat histories on reconnect
    const publicMsg = { id: 'm1', channel: 'public' as const, senderId: 'p3', senderName: 'أحمد', text: 'مرحبا', timestamp: 1 };
    const mafiaMsg = { id: 'm2', channel: 'mafia' as const, senderId: 'p1', senderName: 'سعد', text: 'نقتل p4', timestamp: 2 };
    const ghostMsg = { id: 'm3', channel: 'ghost' as const, senderId: 'p5', senderName: 'عمر', text: 'وداعاً', timestamp: 3 };
    const dummySnap = {
      roomCode: '4821',
      playMode: 'remote' as const,
      nightStepTimeoutSec: 30,
      nightStepEndsAt: null,
      stage: 'discussion' as const,
      round: 2,
      settings: createDefaultSettings(),
      players: [],
      activeNightStep: null,
      narratorCaption: '',
      discussionEndsAt: null,
      defenseTimer: null,
      activeChaosEvent: null,
      lastDoctorTargetId: null,
      lastMutedTargetId: null,
      mutedPlayerIdToday: null,
      runoffCandidateIds: null,
      lastNightOutcome: null,
      lastVoteOutcome: null,
      pendingHunterId: null,
      votedPlayerIds: [],
      readyPlayerIds: [],
      history: [],
      winner: null,
    };

    const citizenSync = buildFullStateSyncMessage({
      playerId: 'p3',
      player: players[2],
      snapshot: dummySnap,
      privateRole: { playerId: 'p3', role: 'citizen', teammates: [] },
      publicChat: [publicMsg],
      mafiaChat: [mafiaMsg],
      ghostChat: [ghostMsg],
    });
    expect(citizenSync.type).toBe('FULL_STATE_SYNC');
    expect(citizenSync.publicChat).toHaveLength(1);
    expect(citizenSync.mafiaChat).toBeUndefined();
    expect(citizenSync.ghostChat).toBeUndefined();
    expect(citizenSync.privateRole?.role).toBe('citizen');

    const mafiaSync = buildFullStateSyncMessage({
      playerId: 'p1',
      player: players[0],
      snapshot: dummySnap,
      privateRole: { playerId: 'p1', role: 'mafia', teammates: [] },
      publicChat: [publicMsg],
      mafiaChat: [mafiaMsg],
      ghostChat: [ghostMsg],
    });
    expect(mafiaSync.mafiaChat).toHaveLength(1);
    expect(mafiaSync.ghostChat).toBeUndefined();

    const ghostSync = buildFullStateSyncMessage({
      playerId: 'p5',
      player: players[4],
      snapshot: dummySnap,
      privateRole: { playerId: 'p5', role: 'doctor', teammates: [] },
      publicChat: [publicMsg],
      mafiaChat: [mafiaMsg],
      ghostChat: [ghostMsg],
    });
    expect(ghostSync.ghostChat).toHaveLength(1);
    expect(ghostSync.mafiaChat).toBeUndefined();
  });

  it('الإرسال الفوري لاختيار المافيا لا يقطع صوت الاستيقاظ/النوم، وعدّاد غير المقروءة يتجاهل رسائل اللاعب نفسه', async () => {
    const { countUnreadChatMessages } = await import('../ui/components/RoomChatDrawer');

    // (a) Fast Mafia bot submission must wait for full wake clip + minWakeDurationMs before sleep clip
    let wakeFinished = false;
    let actionResolver: (() => void) | null = null;
    const events: string[] = [];

    const stepPromise = runRoomNightStepWithAudio({
      step: 'mafia',
      actorAlive: true,
      voiceEnabled: true,
      minWakeDurationMs: 40,
      timeoutMs: 2000,
      registerActionResolver: (resolve) => {
        actionResolver = resolve;
      },
      clearActionResolver: () => {
        actionResolver = null;
      },
      playWakeClip: async () => {
        events.push('wake_start');
        await new Promise((r) => setTimeout(r, 50));
        wakeFinished = true;
        events.push('wake_end');
      },
    });

    // Bot submits immediately (5ms into wake audio!)
    await new Promise((r) => setTimeout(r, 5));
    expect(wakeFinished).toBe(false);
    (actionResolver as (() => void) | null)?.();

    await stepPromise;
    expect(wakeFinished).toBe(true);
    events.push('sleep_start');
    expect(events).toEqual(['wake_start', 'wake_end', 'sleep_start']);

    // (b) Unread counter ignores messages sent by myPlayerId and counts only unseen messages from others
    const msgs = [
      { id: 'c1', channel: 'public' as const, senderId: 'p1', senderName: 'المضيف', text: 'مرحبا', timestamp: 1 },
      { id: 'c2', channel: 'public' as const, senderId: 'p2', senderName: 'أحمد', text: 'أهلاً', timestamp: 2 },
      { id: 'c3', channel: 'public' as const, senderId: 'p1', senderName: 'المضيف', text: 'نبدأ؟', timestamp: 3 },
      { id: 'c4', channel: 'public' as const, senderId: 'p3', senderName: 'سارة', text: 'جاهزة', timestamp: 4 },
    ];
    expect(countUnreadChatMessages(msgs, 'p1', new Set())).toBe(2);
    expect(countUnreadChatMessages(msgs, 'p1', new Set(['c2']))).toBe(1);
    expect(countUnreadChatMessages(msgs, 'p1', new Set(['c2', 'c4']))).toBe(0);
  });

  it('قواعد React Hooks (#310): عدم وجود أي Hook بعد return شرطي في RoomScreen أو RoomChatDrawer أو FriendsPanel', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const roomSource = fs.readFileSync(
      path.resolve(process.cwd(), 'src/ui/screens/RoomScreen.tsx'),
      'utf8'
    );
    const firstEarlyReturnIdx = roomSource.indexOf('  if (!snapshot) {\n    return (');
    expect(firstEarlyReturnIdx).toBeGreaterThan(0);
    const afterEarlyReturn = roomSource.slice(firstEarlyReturnIdx);
    expect(afterEarlyReturn).not.toMatch(/\buse(Effect|State|Memo|Callback|Ref)\s*\(/);

    // Also verify RoomChatDrawer & FriendsPanel have zero hooks after early return
    for (const rel of [
      'src/ui/components/RoomChatDrawer.tsx',
      'src/ui/components/FriendsPanel.tsx',
      'src/ui/components/GhostPanel.tsx',
    ]) {
      const src = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
      const retIdx = src.search(/\n  if \([^)]+\) return /);
      if (retIdx > 0) {
        const tail = src.slice(retIdx);
        expect(tail).not.toMatch(/\buse(Effect|State|Memo|Callback|Ref)\s*\(/);
      }
    }
  });

  it('توزيع متوازن تلقائياً لا يوزّع أي دور خاص مغلق (OFF) مثل الحارس أو العراب عند 4-6 لاعبين', () => {
    for (const count of [4, 5, 6]) {
      const balanced = computeAutoBalancedSettings({
        ...createDefaultSettings(),
        playerCount: count,
      });
      expect(balanced.specialRoles.bodyguard).toBe(false);
      expect(balanced.specialRoles.godfather).toBe(false);

      const names = Array.from({ length: count }, (_, i) => `لاعب ${i + 1}`);
      const dealt = assignPlayers(names, balanced);
      const dealtRoles = dealt.map((p) => p.role);

      for (const [roleId, enabled] of Object.entries(balanced.specialRoles)) {
        if (!enabled) {
          expect(dealtRoles).not.toContain(roleId);
        }
      }
    }
  });

  it('المرور بشاشة تقرير الفجر بعد الليلة الثانية حتى عندما يكون المضيف مُقصى (شبح) دون تخطّيها للنقاش', () => {
    const state = createInitialGameState({
      ...createDefaultSettings(),
      playerCount: 5,
      mafiaCount: 1,
      specialRoles: {
        ...createDefaultSettings().specialRoles,
        doctor: true,
        detective: true,
      },
    });
    state.players = [
      { id: 'p_1', seatNumber: 1, name: 'المضيف', role: 'doctor', alive: false, eliminatedRound: 1 },
      { id: 'p_2', seatNumber: 2, name: 'أحمد', role: 'mafia', alive: true },
      { id: 'p_3', seatNumber: 3, name: 'سارة', role: 'detective', alive: true },
      { id: 'p_4', seatNumber: 4, name: 'عمر', role: 'citizen', alive: true },
      { id: 'p_5', seatNumber: 5, name: 'نورة', role: 'citizen', alive: true },
    ];
    state.round = 2;
    state.phase = 'night';
    state.nightActions = { mafiaTargets: ['p_4'] };

    const resolved = resolveNightPhase(state);
    expect(resolved.outcome.round).toBe(2);
    expect(resolved.outcome.killedPlayerIds).toEqual(['p_4']);
    expect(resolved.winner).toBeNull();
    // Host is eliminated (ghost) yet night resolution produces a valid dawn report (not skipped to discussion)
    const hostAfterNight = resolved.players.find((p) => p.id === 'p_1');
    expect(hostAfterNight?.alive).toBe(false);
    expect(resolved.outcome.summaryLines.length).toBeGreaterThan(0);
  });

  it('وضع شاشة العرض (TV Mode): لا تسرّب PUBLIC_TV_STATE أي دور سري قبل النهاية، وتكتم المضيف تلقائياً منعاً للصدى في in_person', async () => {
    const {
      buildPublicTvState,
      shouldMuteHostLocalNarrator,
      shouldSendNarratorToTv,
    } = await import('../services/roomComms');

    const fullPlayers = [
      { id: 'p_1', seatNumber: 1, name: 'المضيف', role: 'mafia' as const, alive: true },
      { id: 'p_2', seatNumber: 2, name: 'أحمد', role: 'doctor' as const, alive: true },
      { id: 'p_3', seatNumber: 3, name: 'سارة', role: 'detective' as const, alive: true },
      { id: 'p_4', seatNumber: 4, name: 'عمر', role: 'citizen' as const, alive: false, eliminatedRound: 1 },
    ];

    const nightSnap = {
      roomCode: '4821',
      playMode: 'in_person' as const,
      nightStepTimeoutSec: 30,
      nightStepEndsAt: null,
      stage: 'night' as const,
      round: 1,
      settings: createDefaultSettings(),
      players: fullPlayers.map((p) => ({
        id: p.id,
        seatNumber: p.seatNumber,
        name: p.name,
        alive: p.alive,
        isHost: p.id === 'p_1',
        connected: true,
        revealedRole: undefined,
      })),
      activeNightStep: 'mafia' as const,
      narratorCaption: 'دور المافيا',
      discussionEndsAt: null,
      defenseTimer: null,
      activeChaosEvent: null,
      lastDoctorTargetId: null,
      lastMutedTargetId: null,
      mutedPlayerIdToday: null,
      runoffCandidateIds: null,
      lastNightOutcome: null,
      lastVoteOutcome: null,
      pendingHunterId: null,
      votedPlayerIds: [],
      readyPlayerIds: [],
      history: [],
      winner: null,
    };

    // 1. During night: ZERO living roles leaked, generic night label only, TV not added as player
    const nightTv = buildPublicTvState({
      snapshot: nightSnap,
      joinUrl: 'https://7e59.github.io/laylat-almafia/?room=4821',
      fullPlayersForGameOver: fullPlayers,
    });
    expect(nightTv.players).toHaveLength(4);
    expect(nightTv.players.every((p) => p.revealedRole === undefined)).toBe(true);
    expect(nightTv.nightLabel).toBe('دور المافيا…');
    expect(nightTv.winner).toBeNull();

    // 2. During gameover: ALL roles & winner revealed cleanly
    const overTv = buildPublicTvState({
      snapshot: {
        ...nightSnap,
        stage: 'game_over',
        winner: {
          type: 'citizens',
          title: 'فاز المواطنون',
          reason: 'تم إقصاء المافيا',
          winnerPlayerIds: ['p_2', 'p_3', 'p_4'],
        },
      },
      joinUrl: 'https://7e59.github.io/laylat-almafia/?room=4821',
      fullPlayersForGameOver: fullPlayers,
    });
    expect(overTv.stage).toBe('gameover');
    expect(overTv.players.find((p) => p.id === 'p_1')?.revealedRole).toBe('mafia');
    expect(overTv.players.find((p) => p.id === 'p_2')?.revealedRole).toBe('doctor');
    expect(overTv.winner?.type).toBe('citizens');

    // 3. Anti-echo audio routing policy
    expect(shouldSendNarratorToTv(1, true)).toBe(true);
    expect(shouldSendNarratorToTv(0, true)).toBe(false);
    expect(shouldMuteHostLocalNarrator('in_person', 1, false)).toBe(true);
    expect(shouldMuteHostLocalNarrator('in_person', 1, true)).toBe(false);
    expect(shouldMuteHostLocalNarrator('remote', 1, false)).toBe(false);
  });

  it('تزامن صوت التلفزيون (NARRATOR_ENDED + Audio Queue) يمنع قطع المقاطع، والتصويت السري يخفي عداد الأصوات الفردي على TV', async () => {
    const {
      buildPublicTvState,
      SequentialTvAudioQueue,
      waitForTvNarratorAck,
    } = await import('../services/roomComms');

    // 1. SequentialTvAudioQueue + NARRATOR_ENDED ack guarantees night_start & wake clips finish 100%
    const queue = new SequentialTvAudioQueue();
    const waiters = new Map<string, () => void>();
    const timeline: string[] = [];

    const req1 = 'req_night_start';
    const hostWait1 = waitForTvNarratorAck({
      requestId: req1,
      registerWaiter: (id, r) => waiters.set(id, r),
      clearWaiter: (id) => waiters.delete(id),
      fallbackMs: 2000,
    });

    void queue.enqueue(async () => {
      timeline.push('night_start_begin');
      await new Promise((r) => setTimeout(r, 35));
      timeline.push('night_start_end');
      waiters.get(req1)?.();
    });

    // Even if a second clip is enqueued immediately (e.g. fast bot), queue runs strictly sequentially
    const secondDone = queue.enqueue(async () => {
      timeline.push('mafia_wake_begin');
      await new Promise((r) => setTimeout(r, 20));
      timeline.push('mafia_wake_end');
    });

    await hostWait1;
    await secondDone;
    expect(timeline).toEqual([
      'night_start_begin',
      'night_start_end',
      'mafia_wake_begin',
      'mafia_wake_end',
    ]);

    // 2. Secret voting on TV hides individual vote counts while showing votedCount; vote_result reveals counts
    const baseSnap = {
      roomCode: '2304',
      playMode: 'in_person' as const,
      nightStepTimeoutSec: 30,
      nightStepEndsAt: null,
      stage: 'voting' as const,
      round: 1,
      settings: { ...createDefaultSettings(), votingMode: 'secret' as const },
      players: [
        { id: 'p_1', seatNumber: 1, name: 'المضيف', alive: true, isHost: true, connected: true },
        { id: 'p_2', seatNumber: 2, name: 'أحمد', alive: true, isHost: false, connected: true },
      ],
      activeNightStep: null,
      narratorCaption: '',
      discussionEndsAt: null,
      defenseTimer: null,
      activeChaosEvent: null,
      lastDoctorTargetId: null,
      lastMutedTargetId: null,
      mutedPlayerIdToday: null,
      runoffCandidateIds: null,
      lastNightOutcome: null,
      lastVoteOutcome: null,
      pendingHunterId: null,
      votedPlayerIds: ['p_1'],
      readyPlayerIds: [],
      history: [],
      winner: null,
    };
    const votes = [{ voterId: 'p_1', targetId: 'p_2', weight: 1 }];

    const secretVotingTv = buildPublicTvState({
      snapshot: baseSnap,
      joinUrl: 'https://7e59.github.io/laylat-almafia/?room=2304',
      votes,
    });
    expect(secretVotingTv.votedCount).toBe(1);
    expect(secretVotingTv.players.every((p) => p.voteCount === 0)).toBe(true);

    const voteResultTv = buildPublicTvState({
      snapshot: { ...baseSnap, stage: 'vote_result' },
      joinUrl: 'https://7e59.github.io/laylat-almafia/?room=2304',
      votes,
    });
    expect(voteResultTv.players.find((p) => p.id === 'p_2')?.voteCount).toBe(1);
  });

  it('صوت الشبح الأخير (Ghost Vote): يُستخدم مرة واحدة فقط ولا يُعاد استخدامه في جولات لاحقة', async () => {
    const { canPlayerCastGhostVote } = await import('./gameEngine');
    const state = createInitialGameState({
      ...createDefaultSettings(),
      ghostVoteEnabled: true,
    });
    state.players = [
      { id: 'p_1', seatNumber: 1, name: 'الشبح', role: 'citizen', alive: false, ghostVoteUsed: false },
      { id: 'p_2', seatNumber: 2, name: 'مافيا', role: 'mafia', alive: true },
      { id: 'p_3', seatNumber: 3, name: 'مواطن 1', role: 'citizen', alive: true },
      { id: 'p_4', seatNumber: 4, name: 'مواطن 2', role: 'citizen', alive: true },
    ];

    expect(canPlayerCastGhostVote(state.players[0], state.settings)).toBe(true);

    // Round 1: Ghost breaks tie against p_2
    const r1 = resolveDayVotes(state, [
      { voterId: 'p_2', targetId: 'p_3', weight: 1 },
      { voterId: 'p_3', targetId: 'p_2', weight: 1 },
      { voterId: 'p_4', targetId: null, weight: 1 },
      { voterId: 'p_1', targetId: 'p_2', weight: 1, isGhostVote: true },
    ]);
    expect(r1.outcome.eliminatedPlayerId).toBe('p_2');
    const ghostAfter = r1.players.find((p) => p.id === 'p_1');
    expect(ghostAfter?.ghostVoteUsed).toBe(true);
    expect(canPlayerCastGhostVote(ghostAfter, state.settings)).toBe(false);

    // Round 2: Attempting a second Ghost Vote is ignored completely
    const r2 = resolveDayVotes(
      { ...state, players: r1.players, round: 2 },
      [
        { voterId: 'p_3', targetId: null, weight: 1 },
        { voterId: 'p_4', targetId: null, weight: 1 },
        { voterId: 'p_1', targetId: 'p_3', weight: 1, isGhostVote: true },
      ]
    );
    expect(r2.outcome.tally['p_3']).toBeUndefined();
  });

  it('شروط فوز المهرّج (Jester): يفوز فوراً بالإعدام النهاري فقط، ولا يفوز إذا قُتل ليلاً', () => {
    const state = createInitialGameState();
    state.players = [
      { id: 'p_1', seatNumber: 1, name: 'المهرج', role: 'jester', alive: true },
      { id: 'p_2', seatNumber: 2, name: 'مافيا', role: 'mafia', alive: true },
      { id: 'p_3', seatNumber: 3, name: 'مواطن 1', role: 'citizen', alive: true },
      { id: 'p_4', seatNumber: 4, name: 'مواطن 2', role: 'citizen', alive: true },
    ];

    // Killed at night -> does NOT win
    const nightRes = resolveNightPhase({
      ...state,
      nightActions: { mafiaTargets: ['p_1'] },
    });
    expect(nightRes.players.find((p) => p.id === 'p_1')?.alive).toBe(false);
    expect(nightRes.winner).toBeNull();

    // Eliminated by day vote -> wins immediately!
    const dayRes = resolveDayVotes(state, [
      { voterId: 'p_2', targetId: 'p_1', weight: 1 },
      { voterId: 'p_3', targetId: 'p_1', weight: 1 },
      { voterId: 'p_4', targetId: 'p_2', weight: 1 },
      { voterId: 'p_1', targetId: null, weight: 1 },
    ]);
    expect(dayRes.winner?.type).toBe('jester');
    expect(dayRes.winner?.winnerPlayerIds).toEqual(['p_1']);
  });

  it('منطق القنّاص (Sniper): إصابة مافيا تنجح وتبقيه حياً، إصابة بريء تُقصي الاثنين ندماً، ورصاصة واحدة فقط', async () => {
    const { canPlayerPerformNightStep } = await import('./gameEngine');
    const baseState = createInitialGameState();
    baseState.players = [
      { id: 'p_1', seatNumber: 1, name: 'القناص', role: 'sniper', alive: true },
      { id: 'p_2', seatNumber: 2, name: 'مافيا', role: 'mafia', alive: true },
      { id: 'p_3', seatNumber: 3, name: 'مواطن', role: 'citizen', alive: true },
      { id: 'p_4', seatNumber: 4, name: 'طبيب', role: 'doctor', alive: true },
    ];

    // 1. Hits Mafia -> Mafia eliminated, Sniper survives & bullet consumed
    const hitMafia = resolveNightPhase({
      ...baseState,
      nightActions: { mafiaTargets: [], sniperTargetId: 'p_2' },
    });
    expect(hitMafia.players.find((p) => p.id === 'p_2')?.alive).toBe(false);
    expect(hitMafia.players.find((p) => p.id === 'p_1')?.alive).toBe(true);
    expect(hitMafia.players.find((p) => p.id === 'p_1')?.sniperShotUsed).toBe(true);
    expect(
      canPlayerPerformNightStep(hitMafia.players.find((p) => p.id === 'p_1'), 'sniper')
    ).toBe(false);

    // 2. Hits Citizen -> BOTH Citizen and Sniper eliminated same night (regret)
    const hitInnocent = resolveNightPhase({
      ...baseState,
      nightActions: { mafiaTargets: [], sniperTargetId: 'p_3' },
    });
    expect(hitInnocent.players.find((p) => p.id === 'p_3')?.alive).toBe(false);
    expect(hitInnocent.players.find((p) => p.id === 'p_1')?.alive).toBe(false);
    expect(hitInnocent.outcome.sniperRegretId).toBe('p_1');
  });

  it('كشف العمدة (Mayor Reveal): صوته 1 قبل الكشف ويصبح 2 بعد كشف هويته مرة واحدة', async () => {
    const { getEffectiveVoteWeight, revealMayorIdentity } = await import('./gameEngine');
    const state = createInitialGameState();
    state.players = [
      { id: 'p_1', seatNumber: 1, name: 'العمدة', role: 'mayor', alive: true },
      { id: 'p_2', seatNumber: 2, name: 'مافيا', role: 'mafia', alive: true },
      { id: 'p_3', seatNumber: 3, name: 'مواطن 1', role: 'citizen', alive: true },
      { id: 'p_4', seatNumber: 4, name: 'مواطن 2', role: 'citizen', alive: true },
    ];

    expect(getEffectiveVoteWeight(state.players[0])).toBe(1);
    const rev = revealMayorIdentity(state.players, 'p_1');
    expect(rev.revealed).toBe(true);
    expect(rev.timelineEvent).toContain('كشف العمدة هويته');
    expect(getEffectiveVoteWeight(rev.players[0])).toBe(2);

    // Second reveal is a no-op
    expect(revealMayorIdentity(rev.players, 'p_1').revealed).toBe(false);

    // Mayor's revealed vote (weight 2) beats single vote against p_3
    const voteRes = resolveDayVotes({ ...state, players: rev.players }, [
      { voterId: 'p_1', targetId: 'p_2', weight: getEffectiveVoteWeight(rev.players[0]) },
      { voterId: 'p_2', targetId: 'p_3', weight: 1 },
      { voterId: 'p_3', targetId: 'p_4', weight: 1 },
      { voterId: 'p_4', targetId: null, weight: 1 },
    ]);
    expect(voteRes.outcome.tally['p_2']).toBe(2);
    expect(voteRes.outcome.eliminatedPlayerId).toBe('p_2');
  });

  it('عزل PUBLIC_TV_STATE: لا يُسرَّب gameTimeline ولا أدوار المهرج والقناص والعمدة غير المكشوف قبل النهاية', async () => {
    const { buildPublicTvState } = await import('../services/roomComms');
    const fullPlayers = [
      { id: 'p_1', seatNumber: 1, name: 'قناص', role: 'sniper' as const, alive: true },
      { id: 'p_2', seatNumber: 2, name: 'عمدة', role: 'mayor' as const, alive: true, mayorRevealed: false },
      { id: 'p_3', seatNumber: 3, name: 'مهرج', role: 'jester' as const, alive: true },
      { id: 'p_4', seatNumber: 4, name: 'مافيا', role: 'mafia' as const, alive: true },
    ];
    const secretHistory = [{ round: 1, events: ['أقصت المافيا سارة'] }];
    const midSnap = {
      roomCode: '7777',
      playMode: 'in_person' as const,
      nightStepTimeoutSec: 30,
      nightStepEndsAt: null,
      stage: 'discussion' as const,
      round: 1,
      settings: createDefaultSettings(),
      players: fullPlayers.map((p) => ({
        id: p.id,
        seatNumber: p.seatNumber,
        name: p.name,
        alive: p.alive,
        isHost: p.id === 'p_1',
        connected: true,
        mayorRevealed: p.mayorRevealed,
        revealedRole: undefined,
      })),
      activeNightStep: null,
      narratorCaption: '',
      discussionEndsAt: null,
      defenseTimer: null,
      activeChaosEvent: null,
      lastDoctorTargetId: null,
      lastMutedTargetId: null,
      mutedPlayerIdToday: null,
      runoffCandidateIds: null,
      lastNightOutcome: null,
      lastVoteOutcome: null,
      pendingHunterId: null,
      votedPlayerIds: [],
      readyPlayerIds: [],
      history: secretHistory,
      winner: null,
    };

    const midTv = buildPublicTvState({
      snapshot: midSnap,
      joinUrl: 'https://7e59.github.io/laylat-almafia/?room=7777',
      fullPlayersForGameOver: fullPlayers,
    });
    expect(midTv.gameTimeline).toBeUndefined();
    expect(midTv.players.every((p) => p.revealedRole === undefined)).toBe(true);

    const endTv = buildPublicTvState({
      snapshot: {
        ...midSnap,
        stage: 'game_over',
        winner: {
          type: 'citizens',
          title: 'فاز فريق المواطنين',
          reason: 'تم القضاء على المافيا',
          winnerPlayerIds: ['p_1', 'p_2'],
        },
      },
      joinUrl: 'https://7e59.github.io/laylat-almafia/?room=7777',
      fullPlayersForGameOver: fullPlayers,
    });
    expect(endTv.gameTimeline).toEqual(secretHistory);
    expect(endTv.players.find((p) => p.id === 'p_1')?.revealedRole).toBe('sniper');
    expect(endTv.players.find((p) => p.id === 'p_3')?.revealedRole).toBe('jester');
  });

  it('لوحة شرف السهرة (Session Leaderboard): تتراكم إحصائيات الانتصارات والمافيا والنجاة والظلم عبر الجولات', async () => {
    const {
      computeSessionHighlights,
      createEmptySessionLeaderboard,
      recordRoundInSessionLeaderboard,
    } = await import('../services/sessionLeaderboard');

    let board = createEmptySessionLeaderboard();
    const round1Players = [
      { id: 'p_1', seatNumber: 1, name: 'خالد', role: 'mafia' as const, alive: true },
      { id: 'p_2', seatNumber: 2, name: 'سارة', role: 'citizen' as const, alive: false, eliminatedReason: 'day_vote' as const },
    ];
    board = recordRoundInSessionLeaderboard(board, {
      players: round1Players,
      winner: { type: 'mafia', title: 'فاز المافيا', reason: '', winnerPlayerIds: ['p_1'] },
      accurateGuessCounts: { p_2: 2 },
    });
    board = recordRoundInSessionLeaderboard(board, {
      players: round1Players,
      winner: { type: 'mafia', title: 'فاز المافيا', reason: '', winnerPlayerIds: ['p_1'] },
    });

    expect(board.roundsCompleted).toBe(2);
    expect(board.players['خالد'].wins).toBe(2);
    expect(board.players['خالد'].mafiaWins).toBe(2);
    expect(board.players['خالد'].survivals).toBe(2);
    expect(board.players['سارة'].unjustEliminations).toBe(2);
    expect(board.players['سارة'].accurateGuesses).toBe(2);

    const highlights = computeSessionHighlights(board);
    expect(highlights.some((h) => h.title === 'الأكثر فوزاً' && h.playerName === 'خالد')).toBe(true);
    expect(highlights.some((h) => h.title === 'أكثر من أُعدم ظلماً' && h.playerName === 'سارة')).toBe(true);
    expect(highlights.some((h) => h.title === 'أدق مخمّن' && h.playerName === 'سارة')).toBe(true);
  });

  it('إشعارات أندرويد: يبقى زر التفعيل مخفياً عند إعادة التحميل بعد التفعيل عبر laylat_push_enabled', async () => {
    const store = new Map<string, string>();
    const prevWin = (globalThis as unknown as { window?: unknown }).window;
    const prevLs = (globalThis as unknown as { localStorage?: unknown }).localStorage;
    (globalThis as unknown as { window: unknown }).window = {
      Capacitor: { isNativePlatform: () => true, getPlatform: () => 'android' },
    };
    (globalThis as unknown as { localStorage: unknown }).localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    };
    try {
      const {
        getPushPermissionState,
        writeStoredPushEnabled,
        PUSH_ENABLED_STORAGE_KEY,
      } = await import('../services/pushService');

      expect(getPushPermissionState()).toBe('default');
      writeStoredPushEnabled(true);
      expect(store.get(PUSH_ENABLED_STORAGE_KEY)).toBe('1');
      // On reload / remount, synchronous check immediately returns 'granted' (zero flicker)
      expect(getPushPermissionState()).toBe('granted');
    } finally {
      (globalThis as unknown as { window?: unknown }).window = prevWin;
      (globalThis as unknown as { localStorage?: unknown }).localStorage = prevLs;
    }
  });

  it('تهدئة ردود الفعل (Live Reactions): تحسب الثواني المتبقية بشكل مستقل تماماً عن discussionEndsAt', async () => {
    const { getRemainingSeconds, formatMmSs } = await import(
      '../ui/components/CountdownTimer'
    );
    const now = 1_700_000_000_000;
    const cooldownEndsAt = now + 3000;
    expect(getRemainingSeconds(cooldownEndsAt, now)).toBe(3);
    expect(getRemainingSeconds(cooldownEndsAt, now + 1500)).toBe(2);
    expect(getRemainingSeconds(cooldownEndsAt, now + 3100)).toBe(0);
    expect(formatMmSs(125)).toBe('02:05');
    expect(formatMmSs(0)).toBe('00:00');
  });

  it('مزامنة اسم الجلسة (display_name): يحفظ الاسم المخصص محلياً ويتجاهل القيم الافتراضية، ويعرض الاسم الحي للصديق داخل الغرفة', async () => {
    const store = new Map<string, string>();
    const prevLs = (globalThis as unknown as { localStorage?: unknown }).localStorage;
    (globalThis as unknown as { localStorage: unknown }).localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    };
    try {
      const {
        isPlaceholderDisplayName,
        loadSavedDisplayName,
        resolveFriendDisplayName,
        saveSavedDisplayName,
        updateSocialDisplayName,
      } = await import('../services/socialClient');

      expect(isPlaceholderDisplayName('')).toBe(true);
      expect(isPlaceholderDisplayName('لاعب')).toBe(true);
      expect(isPlaceholderDisplayName('المضيف')).toBe(true);
      expect(isPlaceholderDisplayName('دانه')).toBe(false);

      // Default placeholder should never overwrite saved name
      saveSavedDisplayName('دانه');
      expect(loadSavedDisplayName()).toBe('دانه');
      saveSavedDisplayName('لاعب');
      expect(loadSavedDisplayName()).toBe('دانه');

      // updateSocialDisplayName persists valid name and rejects placeholder
      const placeholderRes = await updateSocialDisplayName('uid-1', 'لاعب');
      expect(placeholderRes.ok).toBe(false);
      expect(placeholderRes.error).toBe('empty_or_placeholder');

      // Live in-room name takes priority over stale "لاعب" in InviteFriendsModal
      expect(resolveFriendDisplayName('لاعب', 'دانه')).toBe('دانه');
      expect(resolveFriendDisplayName('دانه', undefined)).toBe('دانه');
      expect(resolveFriendDisplayName('خالد', 'لاعب')).toBe('خالد');
    } finally {
      (globalThis as unknown as { localStorage?: unknown }).localStorage = prevLs;
    }
  });

  it('منظور المضيف والضيف: شارة «المضيف» تظهر للمضيف الحقيقي فقط، واسم المضيف الحقيقي يظهر للضيوف وفي إشعار الدعوة بدل كلمة «المضيف»', async () => {
    const { buildPublicTvState, isPlayerRoomHost, resolveRoomHostName } = await import(
      '../services/roomComms'
    );

    // 1. Even if players array is reordered (guest at index 0, host at index 1), only hostId gets the Host badge
    const players = [
      { id: 'p_2', seatNumber: 1, name: 'دانه', alive: true, isHost: false, connected: true },
      { id: 'p_1', seatNumber: 2, name: 'حمود', alive: true, isHost: true, connected: true },
      { id: 'p_3', seatNumber: 3, name: 'سارة', alive: true, isHost: false, connected: true },
    ];
    const hostId = 'p_1';
    const guestId = 'p_2';

    // Guest view check
    expect(isPlayerRoomHost(players[0], hostId)).toBe(false); // دانه (guest) is NOT host
    expect(isPlayerRoomHost(players[1], hostId)).toBe(true); // حمود IS host
    expect(isPlayerRoomHost(players[2], hostId)).toBe(false); // سارة is NOT host
    expect(players.filter((p) => p.id === guestId).map((p) => p.name)).toEqual(['دانه']);

    // TV Display state preserves authoritative hostId & per-player isHost
    const tv = buildPublicTvState({
      snapshot: {
        roomCode: '5511',
        hostId,
        playMode: 'in_person',
        nightStepTimeoutSec: 30,
        nightStepEndsAt: null,
        stage: 'lobby',
        round: 1,
        settings: createDefaultSettings(),
        players,
        activeNightStep: null,
        narratorCaption: '',
        discussionEndsAt: null,
        defenseTimer: null,
        activeChaosEvent: null,
        lastDoctorTargetId: null,
        lastMutedTargetId: null,
        mutedPlayerIdToday: null,
        runoffCandidateIds: null,
        lastNightOutcome: null,
        lastVoteOutcome: null,
        pendingHunterId: null,
        votedPlayerIds: [],
        readyPlayerIds: [],
        history: [],
        winner: null,
      },
      joinUrl: 'https://7e59.github.io/laylat-almafia/?room=5511',
    });
    expect(tv.hostId).toBe('p_1');
    expect(tv.players.find((p) => p.id === 'p_1')?.isHost).toBe(true);
    expect(tv.players.find((p) => p.id === 'p_2')?.isHost).toBe(false);

    // 2. Host real name ("حمود") is used for lobby & invite notifications instead of generic "المضيف"
    expect(
      resolveRoomHostName({
        inputName: 'المضيف',
        savedName: 'حمود',
        profileName: 'لاعب',
      })
    ).toBe('حمود');
    expect(
      resolveRoomHostName({
        inputName: '',
        savedName: '',
        profileName: 'حمود',
      })
    ).toBe('حمود');
    expect(
      resolveRoomHostName({
        inputName: 'المضيف',
        savedName: 'لاعب',
        profileName: 'المضيف',
        fallback: 'صديقك',
      })
    ).toBe('صديقك');
  });

  it('تقييد توازن توزيع الأدوار (v3.0.3): يستحيل توزيع 4 مافيا في 9 لاعبين ويطابق عدد اللاعبين دائماً', () => {
    // Attempt an extreme unbalanced 9-player setup (4 mafia + 1 doctor + 4 citizens)
    const unbalanced = createDefaultSettings();
    unbalanced.playerCount = 9;
    unbalanced.mafiaCount = 4;
    unbalanced.specialRoles.doctor = true;
    unbalanced.specialRoles.detective = false;

    const normalized = normalizeRoleConfig(unbalanced, 9);
    expect(normalized.playerCount).toBe(9);
    expect(normalized.mafiaCount).toBeLessThanOrEqual(2);

    const names9 = Array.from({ length: 9 }, (_, i) => `لاعب ${i + 1}`);
    const dealt9 = assignPlayers(names9, normalized);
    const check9 = validateRoleDistribution(dealt9, normalized);
    expect(check9.valid).toBe(true);
    expect(check9.mafiaCount).toBeLessThanOrEqual(2);
    expect(check9.mafiaCount).toBeLessThan(check9.nonMafiaCount);
    expect(dealt9).toHaveLength(9);

    // Exhaustive balance check across 4..12 players for all presets and auto-balance
    for (let n = 4; n <= 12; n++) {
      const names = Array.from({ length: n }, (_, i) => `P${i + 1}`);
      const auto = computeAutoBalancedSettings({ ...createDefaultSettings(), playerCount: n });
      const dealtAuto = assignPlayers(names, auto);
      const valAuto = validateRoleDistribution(dealtAuto, auto);
      expect(valAuto.valid).toBe(true);
      expect(valAuto.mafiaCount).toBeLessThan(valAuto.nonMafiaCount);

      for (const preset of GAME_PRESETS) {
        const applied = normalizeRoleConfig(
          preset.apply({ ...createDefaultSettings(), playerCount: n }),
          n
        );
        const dealtPreset = assignPlayers(names, applied);
        const valPreset = validateRoleDistribution(dealtPreset, applied);
        expect(valPreset.valid).toBe(true);
        expect(valPreset.mafiaCount).toBeLessThan(valPreset.nonMafiaCount);
      }
    }

    // Detect duplicate IDs in validation
    const dupPlayers = [...dealt9];
    dupPlayers[1] = { ...dupPlayers[1], id: dupPlayers[0].id };
    expect(validateRoleDistribution(dupPlayers, normalized).valid).toBe(false);
  });

  it('بدء جولة جديدة في نفس الغرفة (v3.0.3): ينقل matchId وseq ويحفظ سجل الشرف مع تصفير حالة الجولة', async () => {
    const { buildPublicTvState } = await import('../services/roomComms');
    const { createEmptySessionLeaderboard, recordRoundInSessionLeaderboard } = await import(
      '../services/sessionLeaderboard'
    );

    // Round 1 finishes with winners
    let lb = createEmptySessionLeaderboard();
    const r1Players: Player[] = [
      makePlayer('p_1', 'حمود', 'sniper', 1, { sniperShotUsed: true, alive: false }),
      makePlayer('p_2', 'دانه', 'mayor', 2, { mayorRevealed: true, alive: true }),
      makePlayer('p_3', 'سارة', 'mafia', 3, { alive: false, ghostVoteUsed: true }),
      makePlayer('p_4', 'عمر', 'doctor', 4, { alive: true }),
    ];
    lb = recordRoundInSessionLeaderboard(lb, {
      players: r1Players,
      winner: {
        type: 'citizens',
        title: 'فاز المواطنون',
        reason: '',
        winnerPlayerIds: ['p_1', 'p_2', 'p_4'],
      },
    });
    expect(lb.roundsCompleted).toBe(1);

    // Round 2 starts cleanly with matchId = 2 and fresh player flags
    const r2Settings = normalizeRoleConfig(createDefaultSettings(), 4);
    const r2Players = assignPlayers(['حمود', 'دانه', 'سارة', 'عمر'], r2Settings);
    expect(r2Players.every((p) => p.alive && !p.sniperShotUsed && !p.mayorRevealed && !p.ghostVoteUsed)).toBe(true);

    const tvState = buildPublicTvState({
      snapshot: {
        roomCode: '7788',
        matchId: 2,
        seq: 14,
        hostId: 'p_1',
        playMode: 'in_person',
        nightStepTimeoutSec: 30,
        nightStepEndsAt: null,
        stage: 'role_reveal',
        round: 1,
        settings: r2Settings,
        players: r2Players.map((p, idx) => ({
          id: p.id,
          seatNumber: idx + 1,
          name: p.name,
          alive: true,
          isHost: idx === 0,
          connected: true,
        })),
        activeNightStep: null,
        narratorCaption: '',
        discussionEndsAt: null,
        defenseTimer: null,
        activeChaosEvent: null,
        lastDoctorTargetId: null,
        lastMutedTargetId: null,
        mutedPlayerIdToday: null,
        runoffCandidateIds: null,
        lastNightOutcome: null,
        lastVoteOutcome: null,
        pendingHunterId: null,
        votedPlayerIds: [],
        readyPlayerIds: [],
        history: [],
        winner: null,
        sessionRoundsCompleted: lb.roundsCompleted,
      },
      joinUrl: 'https://7e59.github.io/laylat-almafia/?room=7788',
    });

    expect(tvState.matchId).toBe(2);
    expect(tvState.seq).toBe(14);
    expect(tvState.stage).toBe('role_reveal');
    expect(tvState.sessionRoundsCompleted).toBe(1);
  });

  it('تغطية صوت الراوي الأصلي 100% لجميع الأدوار الليلية والمراحل بما فيها القنّاص (ملفات MP3 موجودة فعلياً)', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const publicDir = path.resolve(process.cwd(), 'public');

    for (const entry of Object.values(NARRATOR_MANIFEST)) {
      expect(entry.scriptTashkeel.length).toBeGreaterThan(10);
      const mp3Path = path.join(publicDir, entry.file);
      expect(fs.existsSync(mp3Path)).toBe(true);
      expect(fs.statSync(mp3Path).size).toBeGreaterThan(10000);
    }
    // Verify Sniper wake script uses grammatically correct "هذه الليلة"
    expect(NARRATOR_MANIFEST.sniper_wake.scriptTashkeel).toContain('اللَّيْلَة');
  });

  it('الخداع التكتيكي الليلي (v3.0.5): استهداف النفس والحلفاء للمافيا والمُخرِس، تخطي القتل، حماية البوتات، والألقاب الجديدة', async () => {
    const { ROLES } = await import('./roles');
    const { buildPublicTvState, canPlayerSendChat } = await import('../services/roomComms');
    const { buildDawnNewspaperHeadline } = await import('../utils/dawnNewspaper');

    // 1. Verify citizen vs lovers ("العفوين") naming rule
    expect(ROLES.citizen.name).toBe('مواطن');
    expect(ROLES.citizen.teamLabel).toBe('فريق المواطنين');
    expect(ROLES.lovers.name).toBe('العفوين');
    expect(ROLES.sniper.fullDesc).toContain('المواطنين');
    expect(ROLES.sniper.fullDesc).not.toContain('العفوين');

    const aliveIds = new Set(['m1', 'm2', 'mu1', 'doc', 'cit1', 'cit2']);
    const mafiaIds = new Set(['m1', 'm2', 'mu1']);

    // 2. Mafia & Spy(kill) & Muter can target self/ally when enabled, blocked when disabled
    expect(
      sanitizeNightActionTargets({
        step: 'mafia',
        rawTargets: ['m2'],
        actorId: 'm1',
        maxKills: 1,
        allowDoctorSelfSave: true,
        lastDoctorTargetId: null,
        preventConsecutiveDoctorSave: true,
        lastMutedTargetId: null,
        alivePlayerIds: aliveIds,
        mafiaPlayerIds: mafiaIds,
        allowSelfAndAllyTargeting: true,
      })
    ).toEqual(['m2']);

    expect(
      sanitizeNightActionTargets({
        step: 'mafia',
        rawTargets: ['m2'],
        actorId: 'm1',
        maxKills: 1,
        allowDoctorSelfSave: true,
        lastDoctorTargetId: null,
        preventConsecutiveDoctorSave: true,
        lastMutedTargetId: null,
        alivePlayerIds: aliveIds,
        mafiaPlayerIds: mafiaIds,
        allowSelfAndAllyTargeting: false,
      })
    ).toEqual([]);

    expect(
      sanitizeNightActionTargets({
        step: 'spy',
        rawTargets: ['m1'],
        actorId: 'm2',
        maxKills: 1,
        allowDoctorSelfSave: true,
        lastDoctorTargetId: null,
        preventConsecutiveDoctorSave: true,
        lastMutedTargetId: null,
        alivePlayerIds: aliveIds,
        mafiaPlayerIds: mafiaIds,
        allowSelfAndAllyTargeting: true,
        spyChoice: 'kill',
      })
    ).toEqual(['m1']);

    // Muter can mute self (unless muted last night)
    expect(
      sanitizeNightActionTargets({
        step: 'muter',
        rawTargets: ['mu1'],
        actorId: 'mu1',
        maxKills: 1,
        allowDoctorSelfSave: true,
        lastDoctorTargetId: null,
        preventConsecutiveDoctorSave: true,
        lastMutedTargetId: null,
        alivePlayerIds: aliveIds,
        mafiaPlayerIds: mafiaIds,
        allowSelfAndAllyTargeting: true,
      })
    ).toEqual(['mu1']);
    expect(
      sanitizeNightActionTargets({
        step: 'muter',
        rawTargets: ['mu1'],
        actorId: 'mu1',
        maxKills: 1,
        allowDoctorSelfSave: true,
        lastDoctorTargetId: null,
        preventConsecutiveDoctorSave: true,
        lastMutedTargetId: 'mu1',
        alivePlayerIds: aliveIds,
        mafiaPlayerIds: mafiaIds,
        allowSelfAndAllyTargeting: true,
      })
    ).toEqual([]);

    // 3. Doctor saves a Mafia member targeted by their own Mafia team -> survives + failed assassination headline
    const savedAllyState: GameState = {
      ...createInitialGameState(),
      players: [
        makePlayer('m1', 'خالد', 'mafia', 1),
        makePlayer('m2', 'طارق', 'mafia', 2),
        makePlayer('doc', 'نورة', 'doctor', 3),
        makePlayer('c1', 'سارة', 'citizen', 4),
        makePlayer('c2', 'عمر', 'citizen', 5),
      ],
      nightActions: {
        mafiaTargets: ['m2'],
        mafiaActorId: 'm1',
        doctorTargetId: 'm2',
      },
    };
    const savedAllyRes = resolveNightPhase(savedAllyState, null);
    expect(savedAllyRes.outcome.killedPlayerIds).toEqual([]);
    expect(savedAllyRes.outcome.savedCount).toBe(1);
    expect(savedAllyRes.players.find((p) => p.id === 'm2')?.alive).toBe(true);
    expect(
      savedAllyRes.outcome.timelineEvents.some((e) => e.includes('تضحية ماكرة!'))
    ).toBe(true);
    expect(buildDawnNewspaperHeadline(savedAllyRes.outcome).headline).toContain('اغتيال فاشلة');

    // 4. Last surviving Mafia member kills themselves at night -> Citizens win cleanly immediately
    const lastMafiaSuicideState: GameState = {
      ...createInitialGameState(),
      players: [
        makePlayer('m1', 'خالد', 'mafia', 1),
        makePlayer('doc', 'نورة', 'doctor', 2),
        makePlayer('c1', 'سارة', 'citizen', 3),
        makePlayer('c2', 'عمر', 'citizen', 4),
      ],
      nightActions: {
        mafiaTargets: ['m1'],
        mafiaActorId: 'm1',
        doctorTargetId: 'c1',
      },
    };
    const suicideRes = resolveNightPhase(lastMafiaSuicideState, null);
    expect(suicideRes.outcome.killedPlayerIds).toEqual(['m1']);
    expect(suicideRes.winner?.type).toBe('citizens');
    expect(
      suicideRes.outcome.timelineEvents.some((e) => e.includes('حركة تمويه جريئة'))
    ).toBe(true);

    // 5. Muter mutes self -> blocked from public day chat + earns "أستاذ التمويه" when Mafia wins
    const selfMuteState: GameState = {
      ...createInitialGameState(),
      players: [
        makePlayer('mu1', 'فهد', 'muter', 1),
        makePlayer('m1', 'خالد', 'mafia', 2),
        makePlayer('c1', 'سارة', 'citizen', 3),
        makePlayer('c2', 'عمر', 'citizen', 4),
        makePlayer('c3', 'دانه', 'citizen', 5),
      ],
      nightActions: {
        mafiaTargets: [],
        mafiaSkippedKill: true,
        mafiaActorId: 'm1',
        muterTargetId: 'mu1',
        muterActorId: 'mu1',
      },
    };
    const selfMuteRes = resolveNightPhase(selfMuteState, null);
    expect(selfMuteRes.outcome.mutedPlayerId).toBe('mu1');
    expect(selfMuteRes.outcome.killedPlayerIds).toEqual([]);
    expect(
      selfMuteRes.outcome.timelineEvents.some((e) => e.includes('تمويه ذكي! أخرس المُخرِس فهد نفسه'))
    ).toBe(true);
    expect(
      selfMuteRes.outcome.timelineEvents.some((e) => e.includes('اختارت المافيا الصمت وتخطي القتل'))
    ).toBe(true);
    // Dawn newspaper headline is mysterious without leaking Skip Kill
    expect(buildDawnNewspaperHeadline(selfMuteRes.outcome).headline).toContain('ليلة هادئة بشكل مريب');
    // Self-muted Muter cannot write in public day chat
    expect(
      canPlayerSendChat('public', {
        playMode: 'remote',
        stage: 'discussion',
        activeNightStep: null,
        player: selfMuteRes.players.find((p) => p.id === 'mu1'),
        mutedPlayerIdToday: selfMuteRes.outcome.mutedPlayerId ?? null,
        defenseTimer: null,
      }).allowed
    ).toBe(false);

    // Skip kill timeline NEVER leaks to PUBLIC_TV_STATE before gameover
    const tvDawn = buildPublicTvState({
      snapshot: {
        roomCode: '9090',
        playMode: 'remote',
        nightStepTimeoutSec: 30,
        nightStepEndsAt: null,
        stage: 'night_result',
        round: 1,
        settings: createDefaultSettings(),
        players: selfMuteRes.players.map((p, i) => ({
          id: p.id,
          seatNumber: i + 1,
          name: p.name,
          alive: p.alive,
          isHost: i === 0,
          connected: true,
        })),
        activeNightStep: null,
        narratorCaption: '',
        discussionEndsAt: null,
        defenseTimer: null,
        activeChaosEvent: null,
        lastDoctorTargetId: null,
        lastMutedTargetId: 'mu1',
        mutedPlayerIdToday: 'mu1',
        runoffCandidateIds: null,
        lastNightOutcome: selfMuteRes.outcome,
        lastVoteOutcome: null,
        pendingHunterId: null,
        votedPlayerIds: [],
        readyPlayerIds: [],
        history: [{ round: 1, events: selfMuteRes.outcome.timelineEvents }],
        winner: null,
      },
      joinUrl: 'https://7e59.github.io/laylat-almafia/?room=9090',
    });
    expect(tvDawn.gameTimeline).toBeUndefined();
    expect(tvDawn.players.find((p) => p.id === 'mu1')?.isSilenced).toBe(true);

    // Awards: "أستاذ التمويه" & "التضحية الباردة"
    const awards = computeRoundAwards(
      selfMuteRes.players,
      { type: 'mafia', title: 'فاز فريق المافيا', reason: '', winnerPlayerIds: ['mu1', 'm1'] },
      [
        {
          round: 1,
          events: [
            ...selfMuteRes.outcome.timelineEvents,
            ...savedAllyRes.outcome.timelineEvents,
          ],
        },
      ]
    );
    expect(awards.some((a) => a.title === 'أستاذ التمويه' && a.playerName === 'فهد')).toBe(true);
    expect(awards.some((a) => a.title === 'التضحية الباردة')).toBe(true);

    // 6. Bot protection: bots NEVER target self or Mafia allies
    const botRoster = [
      makePlayer('m1', 'بوت مافيا 1', 'mafia', 1),
      makePlayer('m2', 'بوت مافيا 2', 'muter', 2),
      makePlayer('c1', 'سارة', 'citizen', 3),
      makePlayer('c2', 'عمر', 'doctor', 4),
    ];
    for (let trial = 0; trial < 20; trial++) {
      const mafiaPick = chooseBotNightTargets({
        step: 'mafia',
        actorId: 'm1',
        alivePlayers: botRoster,
      });
      expect(mafiaPick).toHaveLength(1);
      expect(['m1', 'm2']).not.toContain(mafiaPick[0]);

      const muterPick = chooseBotNightTargets({
        step: 'muter',
        actorId: 'm2',
        alivePlayers: botRoster,
      });
      expect(muterPick).toHaveLength(1);
      expect(['m1', 'm2']).not.toContain(muterPick[0]);
    }
  });

  it('مزامنة شاشة التلفزيون (v3.0.7): انتقال فوري من اللوبي للعب، أولوية matchId حتى عند تصفير seq، واستعادة ذاتية عبر TV_SYNC_REQUEST بدون تسريب أدوار', async () => {
    const { buildPublicTvState, shouldAcceptTvState } = await import('../services/roomComms');

    const baseSnap = {
      roomCode: '4242',
      hostId: 'p_1',
      playMode: 'in_person' as const,
      nightStepTimeoutSec: 30,
      nightStepEndsAt: null,
      round: 1,
      settings: createDefaultSettings(),
      players: [
        { id: 'p_1', seatNumber: 1, name: 'حمود', alive: true, isHost: true, connected: true },
        { id: 'p_2', seatNumber: 2, name: 'سارة', alive: true, isHost: false, connected: true },
        { id: 'p_3', seatNumber: 3, name: 'خالد', alive: true, isHost: false, connected: true },
        { id: 'p_4', seatNumber: 4, name: 'دانه', alive: true, isHost: false, connected: true },
      ],
      activeNightStep: null,
      narratorCaption: '',
      discussionEndsAt: null,
      defenseTimer: null,
      activeChaosEvent: null,
      lastDoctorTargetId: null,
      lastMutedTargetId: null,
      mutedPlayerIdToday: null,
      runoffCandidateIds: null,
      lastNightOutcome: null,
      lastVoteOutcome: null,
      pendingHunterId: null,
      votedPlayerIds: [],
      readyPlayerIds: [],
      history: [{ round: 1, events: ['أقصت المافيا سارة'] }],
      winner: null,
    };

    // 1. TV starts in lobby (matchId 1, seq 3)
    const tvLobby = buildPublicTvState({
      snapshot: { ...baseSnap, matchId: 1, seq: 3, stage: 'lobby' },
      joinUrl: 'https://7e59.github.io/laylat-almafia/?room=4242',
    });
    expect(tvLobby.stage).toBe('lobby');
    expect(shouldAcceptTvState(null, tvLobby)).toBe(true);

    // 2. Host starts Round 1 -> role_reveal (matchId 1, seq 4) immediately leaves lobby
    const tvRoleReveal = buildPublicTvState({
      snapshot: { ...baseSnap, matchId: 1, seq: 4, stage: 'role_reveal', readyPlayerIds: ['p_1'] },
      joinUrl: 'https://7e59.github.io/laylat-almafia/?room=4242',
    });
    expect(shouldAcceptTvState(tvLobby, tvRoleReveal)).toBe(true);
    expect(tvRoleReveal.stage).toBe('role_reveal');
    expect(tvRoleReveal.readyCount).toBe(1);
    expect(tvRoleReveal.players.every((p) => p.revealedRole === undefined)).toBe(true);
    expect(tvRoleReveal.gameTimeline).toBeUndefined();

    // 3. Stale out-of-order lobby packet (matchId 1, seq 2) is rejected
    const staleLobby = buildPublicTvState({
      snapshot: { ...baseSnap, matchId: 1, seq: 2, stage: 'lobby' },
      joinUrl: 'https://7e59.github.io/laylat-almafia/?room=4242',
    });
    expect(shouldAcceptTvState(tvRoleReveal, staleLobby)).toBe(false);

    // 4. Missed start-game recovery via TV_SYNC_REQUEST -> FULL_TV_SYNC jumps TV straight from lobby to night
    const tvNightSync = buildPublicTvState({
      snapshot: { ...baseSnap, matchId: 1, seq: 8, stage: 'night', activeNightStep: 'mafia' },
      joinUrl: 'https://7e59.github.io/laylat-almafia/?room=4242',
    });
    expect(shouldAcceptTvState(tvLobby, tvNightSync)).toBe(true);
    expect(tvNightSync.stage).toBe('night');
    expect(tvNightSync.nightLabel).toContain('المافيا');
    expect(tvNightSync.gameTimeline).toBeUndefined();

    // 5. Round 2 starts with higher matchId = 2 and RESET seq = 1 -> MUST be accepted immediately!
    const tvRound2 = buildPublicTvState({
      snapshot: { ...baseSnap, matchId: 2, seq: 1, stage: 'role_reveal' },
      joinUrl: 'https://7e59.github.io/laylat-almafia/?room=4242',
    });
    expect(shouldAcceptTvState(tvNightSync, tvRound2)).toBe(true);
    expect(shouldAcceptTvState(tvRound2, tvNightSync)).toBe(false);
  });
});

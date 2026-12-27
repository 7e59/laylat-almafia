import { describe, expect, it } from 'vitest';
import {
  assignPlayers,
  buildPrivateRoleForPlayer,
  buildRoleDeck,
  canPlayerPerformNightStep,
  checkTeamWinner,
  createDefaultSettings,
  createInitialGameState,
  GAME_PRESETS,
  getPublicRevealedRole,
  inspectPlayerForDetective,
  inspectPlayerForSpy,
  resolveDayVotes,
  resolveHunterRevenge,
  resolveNightPhase,
  sanitizeNightActionTargets,
  sanitizeSettings,
} from './gameEngine';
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

    // Blocks self-mute and consecutive mute of the same target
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
});

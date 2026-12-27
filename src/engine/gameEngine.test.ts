import { describe, expect, it } from 'vitest';
import {
  assignPlayers,
  buildRoleDeck,
  checkTeamWinner,
  createDefaultSettings,
  createInitialGameState,
  GAME_PRESETS,
  inspectPlayerForDetective,
  inspectPlayerForSpy,
  resolveDayVotes,
  resolveHunterRevenge,
  resolveNightPhase,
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

describe('محرك لعبة ليلة المافيا (13 دوراً)', () => {
  it('يضبط الإعدادات تلقائياً لتوازن عدد المافيا والأدوار الخاصة والقوالب', () => {
    const raw = createDefaultSettings();
    raw.playerCount = 4;
    raw.mafiaCount = 3;
    raw.killsPerNight = 2;
    raw.specialRoles.godfather = true;
    raw.specialRoles.spy = true;

    const clean = sanitizeSettings(raw);
    expect(clean.mafiaCount).toBe(1);
    expect(clean.killsPerNight).toBe(1);
    const activeMafiaSpecials =
      (clean.specialRoles.godfather ? 1 : 0) + (clean.specialRoles.spy ? 1 : 0);
    expect(activeMafiaSpecials).toBe(1);

    for (const preset of GAME_PRESETS) {
      const applied = preset.apply(createDefaultSettings());
      expect(buildRoleDeck(applied)).toHaveLength(applied.playerCount);
    }
  });

  it('العاشقان يشغلان مقعدين ويرتبطان ببعضهما تلقائياً', () => {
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
    expect(lovers[1].loverPartnerId).toBe(lovers[0].id);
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

    const res = resolveNightPhase(state);
    expect(res.outcome.killedPlayerIds).toEqual(['p3']);
    expect(res.outcome.silencedPlayerId).toBe('p2');
    expect(res.outcome.timelineEvents.length).toBeGreaterThanOrEqual(2);
  });

  it('إقصاء أحد العاشقين يؤدي إلى خروج شريكه معه تلقائياً', () => {
    const state: GameState = {
      ...createInitialGameState(),
      players: [
        makePlayer('p1', 'خالد', 'mafia', 1),
        makePlayer('p2', 'نورة', 'lovers', 2, { loverPartnerId: 'p3' }),
        makePlayer('p3', 'سالم', 'lovers', 3, { loverPartnerId: 'p2' }),
        makePlayer('p4', 'عمر', 'citizen', 4),
        makePlayer('p5', 'هند', 'citizen', 5),
      ],
      nightActions: {
        mafiaTargets: ['p2'],
      },
    };

    const res = resolveNightPhase(state);
    expect(res.outcome.killedPlayerIds).toEqual(['p2', 'p3']);
    expect(res.outcome.heartbrokenLoverIds).toEqual(['p3']);
    expect(res.players.find((p) => p.id === 'p3')?.alive).toBe(false);
  });

  it('صوت العمدة يُحسب بصوتين ويرجّح كفة التصويت النهاري', () => {
    const state: GameState = {
      ...createInitialGameState(),
      players: [
        makePlayer('p1', 'خالد', 'mafia', 1),
        makePlayer('p2', 'فيصل', 'mayor', 2),
        makePlayer('p3', 'سارة', 'citizen', 3),
        makePlayer('p4', 'عمر', 'citizen', 4),
      ],
    };

    // Mayor votes for p1 (weight 2), while p1 and p4 vote for p3 (total 2) -> tie!
    // Mayor + p3 vote for p1 (total 3) vs p1 + p4 vote for p3 (total 2) -> p1 eliminated!
    const res = resolveDayVotes(state, [
      { voterId: 'p2', targetId: 'p1', weight: 2 },
      { voterId: 'p3', targetId: 'p1', weight: 1 },
      { voterId: 'p1', targetId: 'p3', weight: 1 },
      { voterId: 'p4', targetId: 'p3', weight: 1 },
    ]);
    expect(res.outcome.eliminatedPlayerId).toBe('p1');
    expect(res.winner?.type).toBe('citizens');
  });

  it('العراب يخدع المحقق بينما الجاسوس والمافيا يُكشفان', () => {
    const godfather = makePlayer('p1', 'سالم', 'godfather', 1);
    const spy = makePlayer('p2', 'راشد', 'spy', 2);
    expect(inspectPlayerForDetective(godfather).isMafia).toBe(false);
    expect(inspectPlayerForDetective(spy).isMafia).toBe(true);
    expect(inspectPlayerForSpy(godfather).roleName).toBe('العراب');
  });

  it('الحارس يضحي بنفسه بدلاً من اللاعب الذي يحرسه', () => {
    const state: GameState = {
      ...createInitialGameState(),
      players: [
        makePlayer('p1', 'خالد', 'mafia', 1),
        makePlayer('p2', 'ماجد', 'bodyguard', 2),
        makePlayer('p3', 'سارة', 'citizen', 3),
        makePlayer('p4', 'عمر', 'citizen', 4),
        makePlayer('p5', 'ليلى', 'citizen', 5),
      ],
      nightActions: {
        mafiaTargets: ['p3'],
        bodyguardTargetId: 'p3',
      },
    };

    const res = resolveNightPhase(state);
    expect(res.outcome.killedPlayerIds).toEqual(['p2']);
    expect(res.outcome.sacrificedBodyguardId).toBe('p2');
  });

  it('المهرج والمراهن والصياد تعمل شروطهم بدقة', () => {
    const state: GameState = {
      ...createInitialGameState(),
      players: [
        makePlayer('p1', 'خالد', 'mafia', 1),
        makePlayer('p2', 'طارق', 'hunter', 2),
        makePlayer('p3', 'فهد', 'gambler', 3, { gamblerTargetId: 'p4' }),
        makePlayer('p4', 'بدر', 'jester', 4),
      ],
    };

    const jesterWin = resolveDayVotes(state, [
      { voterId: 'p1', targetId: 'p4', weight: 1 },
      { voterId: 'p2', targetId: 'p4', weight: 1 },
      { voterId: 'p3', targetId: 'p4', weight: 1 },
      { voterId: 'p4', targetId: 'p1', weight: 1 },
    ]);
    expect(jesterWin.winner?.type).toBe('jester');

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
  });

  it('يعلن فوز المافيا عندما يتساوى عددهم مع بقية الأحياء', () => {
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
});

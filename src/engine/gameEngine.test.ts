import { describe, expect, it } from 'vitest';
import {
  assignPlayers,
  buildRoleDeck,
  checkTeamWinner,
  createDefaultSettings,
  createInitialGameState,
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

describe('محرك لعبة ليلة المافيا', () => {
  it('يضبط الإعدادات تلقائياً لتوازن عدد المافيا والأدوار الخاصة', () => {
    const raw = createDefaultSettings();
    raw.playerCount = 4;
    raw.mafiaCount = 3;
    raw.killsPerNight = 2;
    raw.specialRoles.godfather = true;
    raw.specialRoles.spy = true;

    const clean = sanitizeSettings(raw);
    expect(clean.mafiaCount).toBe(1);
    expect(clean.killsPerNight).toBe(1);
    // Only 1 mafia special role can fit when mafiaCount === 1
    const activeMafiaSpecials =
      (clean.specialRoles.godfather ? 1 : 0) + (clean.specialRoles.spy ? 1 : 0);
    expect(activeMafiaSpecials).toBe(1);
  });

  it('يبني مجموعة أدوار مطابقة لعدد اللاعبين والإعدادات', () => {
    const settings = sanitizeSettings({
      ...createDefaultSettings(),
      playerCount: 10,
      mafiaCount: 2,
      specialRoles: {
        doctor: true,
        detective: true,
        bodyguard: true,
        godfather: true,
        spy: true,
        hunter: true,
        jester: false,
        gambler: false,
      },
    });
    const deck = buildRoleDeck(settings);
    expect(deck).toHaveLength(10);
    expect(deck.filter((r) => r === 'godfather')).toHaveLength(1);
    expect(deck.filter((r) => r === 'spy')).toHaveLength(1);
    expect(deck.filter((r) => r === 'mafia')).toHaveLength(0);
    expect(deck.filter((r) => r === 'citizen')).toHaveLength(4);
  });

  it('العراب يخدع المحقق بينما الجاسوس والمافيا يُكشفان', () => {
    const godfather = makePlayer('p1', 'سالم', 'godfather', 1);
    const spy = makePlayer('p2', 'راشد', 'spy', 2);
    const citizen = makePlayer('p3', 'ناصر', 'citizen', 3);

    expect(inspectPlayerForDetective(godfather).isMafia).toBe(false);
    expect(inspectPlayerForDetective(spy).isMafia).toBe(true);
    expect(inspectPlayerForDetective(citizen).isMafia).toBe(false);

    const spyResult = inspectPlayerForSpy(godfather);
    expect(spyResult.roleId).toBe('godfather');
    expect(spyResult.roleName).toBe('العراب');
  });

  it('الطبيب ينقذ الضحية من القتل الليلي', () => {
    const state: GameState = {
      ...createInitialGameState(),
      players: [
        makePlayer('p1', 'خالد', 'mafia', 1),
        makePlayer('p2', 'نورة', 'doctor', 2),
        makePlayer('p3', 'سارة', 'citizen', 3),
        makePlayer('p4', 'عمر', 'citizen', 4),
      ],
      nightActions: {
        mafiaTargets: ['p3'],
        doctorTargetId: 'p3',
      },
    };

    const res = resolveNightPhase(state);
    expect(res.outcome.killedPlayerIds).toHaveLength(0);
    expect(res.outcome.savedCount).toBe(1);
    expect(res.players.find((p) => p.id === 'p3')?.alive).toBe(true);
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
    expect(res.players.find((p) => p.id === 'p3')?.alive).toBe(true);
    expect(res.players.find((p) => p.id === 'p2')?.alive).toBe(false);
  });

  it('المهرج يفوز فوراً إذا أُقصي بالتصويت النهاري', () => {
    const state: GameState = {
      ...createInitialGameState(),
      players: [
        makePlayer('p1', 'خالد', 'mafia', 1),
        makePlayer('p2', 'بدر', 'jester', 2),
        makePlayer('p3', 'سارة', 'citizen', 3),
        makePlayer('p4', 'عمر', 'citizen', 4),
      ],
    };

    const res = resolveDayVotes(state, [
      { voterId: 'p1', targetId: 'p2' },
      { voterId: 'p3', targetId: 'p2' },
      { voterId: 'p4', targetId: 'p1' },
      { voterId: 'p2', targetId: 'p1' },
    ]);
    // Tie 2-2 -> nobody eliminated
    expect(res.outcome.wasTie).toBe(true);

    const res2 = resolveDayVotes(state, [
      { voterId: 'p1', targetId: 'p2' },
      { voterId: 'p3', targetId: 'p2' },
      { voterId: 'p4', targetId: 'p2' },
      { voterId: 'p2', targetId: 'p1' },
    ]);
    expect(res2.winner?.type).toBe('jester');
    expect(res2.outcome.eliminatedPlayerId).toBe('p2');
  });

  it('المراهن يفوز إذا أُقصي الهدف الذي راهن عليه بالتصويت', () => {
    const state: GameState = {
      ...createInitialGameState(),
      players: [
        makePlayer('p1', 'خالد', 'mafia', 1),
        makePlayer('p2', 'فهد', 'gambler', 2, { gamblerTargetId: 'p3' }),
        makePlayer('p3', 'سارة', 'citizen', 3),
        makePlayer('p4', 'عمر', 'citizen', 4),
      ],
    };

    const res = resolveDayVotes(state, [
      { voterId: 'p1', targetId: 'p3' },
      { voterId: 'p2', targetId: 'p3' },
      { voterId: 'p4', targetId: 'p3' },
      { voterId: 'p3', targetId: 'p1' },
    ]);
    expect(res.winner?.type).toBe('gambler');
  });

  it('الصياد يفعّل انتقامه عند إقصائه بالتصويت ويحسم الفوز عند إقصاء آخر مافيا', () => {
    const state: GameState = {
      ...createInitialGameState(),
      players: [
        makePlayer('p1', 'خالد', 'mafia', 1),
        makePlayer('p2', 'طارق', 'hunter', 2),
        makePlayer('p3', 'سارة', 'citizen', 3),
        makePlayer('p4', 'عمر', 'citizen', 4),
      ],
    };

    const voteRes = resolveDayVotes(state, [
      { voterId: 'p1', targetId: 'p2' },
      { voterId: 'p3', targetId: 'p2' },
      { voterId: 'p4', targetId: 'p2' },
      { voterId: 'p2', targetId: 'p1' },
    ]);

    expect(voteRes.pendingHunterId).toBe('p2');
    expect(voteRes.winner).toBeNull();

    const revengeRes = resolveHunterRevenge(
      { ...state, players: voteRes.players },
      'p1'
    );
    expect(revengeRes.winner?.type).toBe('citizens');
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

    const winner = checkTeamWinner(players);
    expect(winner?.type).toBe('mafia');
  });
});

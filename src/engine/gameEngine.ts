import { APP_CONFIG } from '../config/app';
import { isMafiaTeam, ROLES } from './roles';
import type {
  DayVoteOutcome,
  GameSettings,
  GameState,
  NightActionState,
  NightOutcome,
  Player,
  RoleId,
  SpecialRoleId,
  VoteRecord,
  WinnerInfo,
} from './types';

export function createDefaultSettings(): GameSettings {
  return {
    playerCount: APP_CONFIG.defaultPlayerCount,
    mafiaCount: APP_CONFIG.defaultMafiaCount,
    killsPerNight: APP_CONFIG.defaultKillsPerNight,
    specialRoles: {
      doctor: true,
      detective: true,
      bodyguard: false,
      godfather: false,
      spy: false,
      hunter: false,
      jester: false,
      gambler: false,
    },
    revealEliminatedRole: true,
    showVotes: true,
    discussionSeconds: APP_CONFIG.defaultDiscussionSeconds,
  };
}

export function getMaxMafiaForPlayers(playerCount: number): number {
  return Math.max(1, Math.min(3, Math.floor((playerCount - 1) / 2)));
}

export function sanitizeSettings(raw: GameSettings): GameSettings {
  const playerCount = Math.max(
    APP_CONFIG.minPlayers,
    Math.min(APP_CONFIG.maxPlayers, Math.floor(raw.playerCount))
  );
  const maxMafia = getMaxMafiaForPlayers(playerCount);
  const mafiaCount = Math.max(1, Math.min(maxMafia, raw.mafiaCount));
  const killsPerNight: 1 | 2 =
    raw.killsPerNight === 2 && mafiaCount >= 2 && playerCount >= 7 ? 2 : 1;

  const specialRoles: Record<SpecialRoleId, boolean> = { ...raw.specialRoles };

  // Ensure mafia special roles do not exceed mafiaCount
  const mafiaSpecials: SpecialRoleId[] = ['godfather', 'spy'];
  let activeMafiaSpecials = 0;
  for (const r of mafiaSpecials) {
    if (specialRoles[r]) {
      if (activeMafiaSpecials < mafiaCount) {
        activeMafiaSpecials++;
      } else {
        specialRoles[r] = false;
      }
    }
  }

  // Ensure non-mafia special roles leave room inside (playerCount - mafiaCount)
  const nonMafiaSlots = playerCount - mafiaCount;
  const nonMafiaSpecials: SpecialRoleId[] = [
    'doctor',
    'detective',
    'bodyguard',
    'hunter',
    'jester',
    'gambler',
  ];
  let activeNonMafia = 0;
  for (const r of nonMafiaSpecials) {
    if (specialRoles[r]) {
      if (activeNonMafia < nonMafiaSlots) {
        activeNonMafia++;
      } else {
        specialRoles[r] = false;
      }
    }
  }

  return {
    ...raw,
    playerCount,
    mafiaCount,
    killsPerNight,
    specialRoles,
  };
}

export function countRoleSlots(settings: GameSettings): {
  mafiaTotal: number;
  mafiaSpecials: number;
  nonMafiaSpecials: number;
  citizensRemaining: number;
} {
  const mafiaSpecials =
    (settings.specialRoles.godfather ? 1 : 0) +
    (settings.specialRoles.spy ? 1 : 0);
  const nonMafiaSpecials =
    (settings.specialRoles.doctor ? 1 : 0) +
    (settings.specialRoles.detective ? 1 : 0) +
    (settings.specialRoles.bodyguard ? 1 : 0) +
    (settings.specialRoles.hunter ? 1 : 0) +
    (settings.specialRoles.jester ? 1 : 0) +
    (settings.specialRoles.gambler ? 1 : 0);
  const citizensRemaining = Math.max(
    0,
    settings.playerCount - settings.mafiaCount - nonMafiaSpecials
  );
  return {
    mafiaTotal: settings.mafiaCount,
    mafiaSpecials,
    nonMafiaSpecials,
    citizensRemaining,
  };
}

export function buildRoleDeck(settings: GameSettings): RoleId[] {
  const clean = sanitizeSettings(settings);
  const deck: RoleId[] = [];

  // Mafia team
  let mafiaRemaining = clean.mafiaCount;
  if (clean.specialRoles.godfather && mafiaRemaining > 0) {
    deck.push('godfather');
    mafiaRemaining--;
  }
  if (clean.specialRoles.spy && mafiaRemaining > 0) {
    deck.push('spy');
    mafiaRemaining--;
  }
  while (mafiaRemaining > 0) {
    deck.push('mafia');
    mafiaRemaining--;
  }

  // Citizen & neutral specials
  const others: SpecialRoleId[] = [
    'doctor',
    'detective',
    'bodyguard',
    'hunter',
    'jester',
    'gambler',
  ];
  for (const r of others) {
    if (clean.specialRoles[r] && deck.length < clean.playerCount) {
      deck.push(r);
    }
  }

  // Fill remaining with citizens
  while (deck.length < clean.playerCount) {
    deck.push('citizen');
  }

  return deck;
}

export function shuffle<T>(items: T[], rng: () => number = Math.random): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function createEmptyNightActions(): NightActionState {
  return {
    mafiaTargets: [],
  };
}

export function assignPlayers(
  names: string[],
  settings: GameSettings,
  rng: () => number = Math.random
): Player[] {
  const clean = sanitizeSettings(settings);
  const deck = shuffle(buildRoleDeck(clean), rng);
  return deck.map((role, index) => ({
    id: `p_${index + 1}`,
    seatNumber: index + 1,
    name: names[index]?.trim() || `لاعب ${index + 1}`,
    role,
    alive: true,
  }));
}

export function createInitialGameState(settings?: GameSettings): GameState {
  return {
    phase: 'home',
    round: 1,
    settings: sanitizeSettings(settings ?? createDefaultSettings()),
    players: [],
    currentTurnIndex: 0,
    nightActions: createEmptyNightActions(),
    lastNightOutcome: null,
    dayVotes: [],
    lastVoteOutcome: null,
    pendingHunterId: null,
    history: [],
    winner: null,
  };
}

export function getAlivePlayers(players: Player[]): Player[] {
  return players.filter((p) => p.alive);
}

export function getMafiaTeammates(players: Player[], playerId: string): Player[] {
  const me = players.find((p) => p.id === playerId);
  if (!me || !isMafiaTeam(me.role)) return [];
  return players.filter((p) => p.id !== playerId && isMafiaTeam(p.role));
}

/**
 * Detective check: Godfather appears innocent; other Mafia roles appear as Mafia.
 */
export function inspectPlayerForDetective(target: Player): {
  isMafia: boolean;
  label: string;
} {
  if (target.role === 'godfather') {
    return { isMafia: false, label: 'بريء' };
  }
  if (isMafiaTeam(target.role)) {
    return { isMafia: true, label: 'من المافيا' };
  }
  return { isMafia: false, label: 'بريء' };
}

/**
 * Spy check: reveals the exact role of the target player.
 */
export function inspectPlayerForSpy(target: Player): {
  roleId: RoleId;
  roleName: string;
  teamLabel: string;
} {
  const def = ROLES[target.role];
  return {
    roleId: target.role,
    roleName: def.name,
    teamLabel: def.teamLabel,
  };
}

export function checkTeamWinner(players: Player[]): WinnerInfo | null {
  const alive = getAlivePlayers(players);
  const aliveMafia = alive.filter((p) => isMafiaTeam(p.role));
  const aliveOthers = alive.filter((p) => !isMafiaTeam(p.role));

  if (aliveMafia.length === 0) {
    return {
      type: 'citizens',
      title: 'فاز فريق المواطنين',
      reason: 'تم القضاء على جميع أفراد المافيا بنجاح',
      winnerPlayerIds: players
        .filter((p) => ROLES[p.role].team === 'citizens')
        .map((p) => p.id),
    };
  }

  if (aliveMafia.length >= aliveOthers.length) {
    return {
      type: 'mafia',
      title: 'فاز فريق المافيا',
      reason: 'أصبح عدد أفراد المافيا مساوياً أو أكبر من بقية اللاعبين',
      winnerPlayerIds: players
        .filter((p) => isMafiaTeam(p.role))
        .map((p) => p.id),
    };
  }

  return null;
}

/**
 * Resolves all night actions cleanly:
 * - Doctor protects one player from death.
 * - Bodyguard protects one player; if that player is targeted and not saved by Doctor,
 *   Bodyguard dies instead (unless Doctor protected the Bodyguard).
 */
export function resolveNightPhase(state: GameState): {
  players: Player[];
  outcome: NightOutcome;
  winner: WinnerInfo | null;
} {
  const players = state.players.map((p) => ({ ...p }));
  const { mafiaTargets, doctorTargetId, bodyguardTargetId } = state.nightActions;
  const bodyguard = players.find((p) => p.role === 'bodyguard' && p.alive);

  const uniqueTargets = Array.from(new Set(mafiaTargets)).slice(
    0,
    state.settings.killsPerNight
  );

  const killedIds = new Set<string>();
  let sacrificedBodyguardId: string | undefined;
  let savedCount = 0;

  for (const targetId of uniqueTargets) {
    const target = players.find((p) => p.id === targetId && p.alive);
    if (!target) continue;

    if (doctorTargetId === target.id) {
      savedCount++;
      continue;
    }

    if (
      bodyguard &&
      bodyguard.alive &&
      bodyguardTargetId === target.id &&
      bodyguard.id !== target.id
    ) {
      savedCount++;
      if (doctorTargetId !== bodyguard.id) {
        sacrificedBodyguardId = bodyguard.id;
        killedIds.add(bodyguard.id);
      }
      continue;
    }

    killedIds.add(target.id);
  }

  const killedPlayerIds = Array.from(killedIds);
  const summaryLines: string[] = [];

  for (const id of killedPlayerIds) {
    const player = players.find((p) => p.id === id);
    if (!player) continue;
    player.alive = false;
    player.eliminatedRound = state.round;
    if (id === sacrificedBodyguardId) {
      player.eliminatedReason = 'bodyguard_sacrifice';
      summaryLines.push(`ضحّى ${player.name} بنفسه لحماية أحد اللاعبين`);
    } else {
      player.eliminatedReason = 'night_kill';
      summaryLines.push(`تم إقصاء ${player.name} خلال الليل`);
    }
  }

  if (killedPlayerIds.length === 0) {
    summaryLines.push('لم يُقصَ أحد هذه الليلة');
  }

  const outcome: NightOutcome = {
    round: state.round,
    killedPlayerIds,
    sacrificedBodyguardId,
    savedCount,
    summaryLines,
  };

  const winner = checkTeamWinner(players);
  return { players, outcome, winner };
}

/**
 * Resolves the day vote and checks special vote-triggered roles:
 * - Jester wins immediately if eliminated by vote.
 * - Alive Gambler wins immediately if their bet target is eliminated by vote.
 * - Hunter triggers revenge if eliminated by vote (unless Jester/Gambler already won).
 */
export function resolveDayVotes(
  state: GameState,
  votes: VoteRecord[]
): {
  players: Player[];
  outcome: DayVoteOutcome;
  winner: WinnerInfo | null;
  pendingHunterId: string | null;
} {
  const players = state.players.map((p) => ({ ...p }));
  const tally: Record<string, number> = {};
  let skipCount = 0;

  for (const v of votes) {
    if (!v.targetId) {
      skipCount++;
    } else {
      tally[v.targetId] = (tally[v.targetId] ?? 0) + 1;
    }
  }

  let maxVotes = 0;
  let topCandidates: string[] = [];
  for (const [id, count] of Object.entries(tally)) {
    if (count > maxVotes) {
      maxVotes = count;
      topCandidates = [id];
    } else if (count === maxVotes) {
      topCandidates.push(id);
    }
  }

  const wasTie =
    maxVotes === 0 || topCandidates.length > 1 || skipCount >= maxVotes;
  const eliminatedPlayerId = wasTie ? null : topCandidates[0];

  let winner: WinnerInfo | null = null;
  let pendingHunterId: string | null = null;

  if (eliminatedPlayerId) {
    const eliminated = players.find((p) => p.id === eliminatedPlayerId);
    if (eliminated && eliminated.alive) {
      eliminated.alive = false;
      eliminated.eliminatedRound = state.round;
      eliminated.eliminatedReason = 'day_vote';

      if (eliminated.role === 'jester') {
        winner = {
          type: 'jester',
          title: 'فاز المهرج',
          reason: `نجح ${eliminated.name} في إقناع الجميع بإقصائه بالتصويت`,
          winnerPlayerIds: [eliminated.id],
        };
      } else {
        const winningGambler = players.find(
          (p) =>
            p.role === 'gambler' &&
            p.alive &&
            p.gamblerTargetId === eliminated.id
        );
        if (winningGambler) {
          winner = {
            type: 'gambler',
            title: 'فاز المراهن',
            reason: `نجح رهان ${winningGambler.name} على إقصاء ${eliminated.name} بالتصويت`,
            winnerPlayerIds: [winningGambler.id],
          };
        } else if (eliminated.role === 'hunter') {
          pendingHunterId = eliminated.id;
        } else {
          winner = checkTeamWinner(players);
        }
      }
    }
  }

  const outcome: DayVoteOutcome = {
    round: state.round,
    votes,
    tally,
    skipCount,
    eliminatedPlayerId,
    wasTie,
    hunterRevengePending: pendingHunterId !== null,
  };

  return { players, outcome, winner, pendingHunterId };
}

export function resolveHunterRevenge(
  state: GameState,
  targetPlayerId: string
): {
  players: Player[];
  winner: WinnerInfo | null;
} {
  const players = state.players.map((p) => ({ ...p }));
  const target = players.find((p) => p.id === targetPlayerId && p.alive);
  if (target) {
    target.alive = false;
    target.eliminatedRound = state.round;
    target.eliminatedReason = 'hunter_revenge';
  }
  const winner = checkTeamWinner(players);
  return { players, winner };
}

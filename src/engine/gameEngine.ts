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

export interface GamePreset {
  id: 'quick' | 'balanced' | 'chaotic';
  label: string;
  summary: string;
  apply: (current: GameSettings) => GameSettings;
}

export function createDefaultSettings(): GameSettings {
  return {
    playerCount: APP_CONFIG.defaultPlayerCount,
    mafiaCount: APP_CONFIG.defaultMafiaCount,
    killsPerNight: APP_CONFIG.defaultKillsPerNight,
    specialRoles: {
      doctor: true,
      detective: true,
      bodyguard: false,
      hunter: false,
      mayor: false,
      lovers: false,
      godfather: false,
      spy: false,
      silencer: false,
      jester: false,
      gambler: false,
    },
    revealEliminatedRole: true,
    showVotes: true,
    preventConsecutiveDoctorSave: true,
    discussionSeconds: APP_CONFIG.defaultDiscussionSeconds,
    nightMode: 'pass',
    votingMode: 'secret',
  };
}

export const GAME_PRESETS: GamePreset[] = [
  {
    id: 'quick',
    label: 'جلسة سريعة',
    summary: '6 لاعبين، مافيا 1، طبيب ومحقق',
    apply: (current) =>
      sanitizeSettings({
        ...current,
        playerCount: 6,
        mafiaCount: 1,
        killsPerNight: 1,
        discussionSeconds: 120,
        specialRoles: {
          doctor: true,
          detective: true,
          bodyguard: false,
          hunter: false,
          mayor: false,
          lovers: false,
          godfather: false,
          spy: false,
          silencer: false,
          jester: false,
          gambler: false,
        },
      }),
  },
  {
    id: 'balanced',
    label: 'جلسة متوازنة',
    summary: '8 لاعبين، مافيا 2، طبيب ومحقق وحارس وصياد',
    apply: (current) =>
      sanitizeSettings({
        ...current,
        playerCount: 8,
        mafiaCount: 2,
        killsPerNight: 1,
        discussionSeconds: 180,
        specialRoles: {
          doctor: true,
          detective: true,
          bodyguard: true,
          hunter: true,
          mayor: false,
          lovers: false,
          godfather: true,
          spy: false,
          silencer: false,
          jester: false,
          gambler: false,
        },
      }),
  },
  {
    id: 'chaotic',
    label: 'جلسة حماسية',
    summary: '12 لاعباً، مافيا 3، أغلب الأدوار الخاصة',
    apply: (current) =>
      sanitizeSettings({
        ...current,
        playerCount: 12,
        mafiaCount: 3,
        killsPerNight: 1,
        discussionSeconds: 240,
        specialRoles: {
          doctor: true,
          detective: true,
          bodyguard: false,
          hunter: true,
          mayor: true,
          lovers: true,
          godfather: true,
          spy: true,
          silencer: true,
          jester: true,
          gambler: true,
        },
      }),
  },
];

export function getMaxMafiaForPlayers(playerCount: number): number {
  return Math.max(1, Math.min(3, Math.floor((playerCount - 1) / 2)));
}

const MAFIA_SPECIALS: SpecialRoleId[] = ['godfather', 'spy', 'silencer'];
const NON_MAFIA_SPECIALS: SpecialRoleId[] = [
  'doctor',
  'detective',
  'bodyguard',
  'hunter',
  'mayor',
  'lovers',
  'jester',
  'gambler',
];

export function getRoleSeatCost(roleId: SpecialRoleId): number {
  return ROLES[roleId].seatsRequired ?? 1;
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

  const specialRoles: Record<SpecialRoleId, boolean> = {
    ...createDefaultSettings().specialRoles,
    ...raw.specialRoles,
  };

  let activeMafiaSpecials = 0;
  for (const r of MAFIA_SPECIALS) {
    if (specialRoles[r]) {
      if (activeMafiaSpecials < mafiaCount) {
        activeMafiaSpecials++;
      } else {
        specialRoles[r] = false;
      }
    }
  }

  const nonMafiaSlots = playerCount - mafiaCount;
  let usedNonMafiaSeats = 0;
  for (const r of NON_MAFIA_SPECIALS) {
    if (specialRoles[r]) {
      const cost = getRoleSeatCost(r);
      if (usedNonMafiaSeats + cost <= nonMafiaSlots) {
        usedNonMafiaSeats += cost;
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
    revealEliminatedRole: Boolean(raw.revealEliminatedRole),
    showVotes: Boolean(raw.showVotes),
    preventConsecutiveDoctorSave:
      raw.preventConsecutiveDoctorSave !== undefined
        ? Boolean(raw.preventConsecutiveDoctorSave)
        : true,
    nightMode:
      raw.nightMode === 'moderator' || raw.nightMode === 'voice_auto'
        ? raw.nightMode
        : 'pass',
    votingMode: raw.votingMode === 'quick' ? 'quick' : 'secret',
  };
}

export function countRoleSlots(settings: GameSettings): {
  mafiaTotal: number;
  mafiaSpecials: number;
  nonMafiaSpecialSeats: number;
  citizensRemaining: number;
} {
  const mafiaSpecials = MAFIA_SPECIALS.reduce(
    (sum, r) => sum + (settings.specialRoles[r] ? 1 : 0),
    0
  );
  const nonMafiaSpecialSeats = NON_MAFIA_SPECIALS.reduce(
    (sum, r) => sum + (settings.specialRoles[r] ? getRoleSeatCost(r) : 0),
    0
  );
  const citizensRemaining = Math.max(
    0,
    settings.playerCount - settings.mafiaCount - nonMafiaSpecialSeats
  );
  return {
    mafiaTotal: settings.mafiaCount,
    mafiaSpecials,
    nonMafiaSpecialSeats,
    citizensRemaining,
  };
}

export function buildRoleDeck(settings: GameSettings): RoleId[] {
  const clean = sanitizeSettings(settings);
  const deck: RoleId[] = [];

  let mafiaRemaining = clean.mafiaCount;
  for (const r of MAFIA_SPECIALS) {
    if (clean.specialRoles[r] && mafiaRemaining > 0) {
      deck.push(r);
      mafiaRemaining--;
    }
  }
  while (mafiaRemaining > 0) {
    deck.push('mafia');
    mafiaRemaining--;
  }

  for (const r of NON_MAFIA_SPECIALS) {
    if (clean.specialRoles[r]) {
      const cost = getRoleSeatCost(r);
      for (let k = 0; k < cost && deck.length < clean.playerCount; k++) {
        deck.push(r);
      }
    }
  }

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
  const players: Player[] = deck.map((role, index) => ({
    id: `p_${index + 1}`,
    seatNumber: index + 1,
    name: names[index]?.trim() || `لاعب ${index + 1}`,
    role,
    alive: true,
  }));

  // Link the two Lovers to each other
  const lovers = players.filter((p) => p.role === 'lovers');
  if (lovers.length === 2) {
    lovers[0].loverPartnerId = lovers[1].id;
    lovers[1].loverPartnerId = lovers[0].id;
  }

  return players;
}

export function createInitialGameState(settings?: GameSettings): GameState {
  return {
    phase: 'home',
    round: 1,
    settings: sanitizeSettings(settings ?? createDefaultSettings()),
    players: [],
    currentTurnIndex: 0,
    nightActions: createEmptyNightActions(),
    lastDoctorTargetId: null,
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

export function getLoverPartner(
  players: Player[],
  playerId: string
): Player | null {
  const me = players.find((p) => p.id === playerId);
  if (!me || !me.loverPartnerId) return null;
  return players.find((p) => p.id === me.loverPartnerId) ?? null;
}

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
 * Applies Lovers heartbreak cascade whenever a player dies.
 */
function applyLoverCascade(
  players: Player[],
  newlyDeadIds: string[],
  round: number,
  timelineEvents: string[]
): string[] {
  const heartbrokenIds: string[] = [];
  for (const deadId of newlyDeadIds) {
    const dead = players.find((p) => p.id === deadId);
    if (!dead?.loverPartnerId) continue;
    const partner = players.find(
      (p) => p.id === dead.loverPartnerId && p.alive
    );
    if (partner) {
      partner.alive = false;
      partner.eliminatedRound = round;
      partner.eliminatedReason = 'lover_heartbreak';
      heartbrokenIds.push(partner.id);
      timelineEvents.push(
        `خرج ${partner.name} (العاشق) حزناً على إقصاء شريكه ${dead.name}`
      );
    }
  }
  return heartbrokenIds;
}

/**
 * Resolves all night actions cleanly:
 * - Silencer blocks the night ability of one player (Doctor save / Bodyguard guard).
 * - Doctor protects one player from death (unless silenced).
 * - Bodyguard protects one player and dies instead (unless silenced or Doctor saved Bodyguard).
 * - Lovers cascade applies if a Lover dies.
 */
export function resolveNightPhase(state: GameState): {
  players: Player[];
  outcome: NightOutcome;
  winner: WinnerInfo | null;
} {
  const players = state.players.map((p) => ({ ...p }));
  const {
    mafiaTargets,
    doctorTargetId,
    bodyguardTargetId,
    silencerTargetId,
  } = state.nightActions;

  const doctor = players.find((p) => p.role === 'doctor' && p.alive);
  const bodyguard = players.find((p) => p.role === 'bodyguard' && p.alive);
  const silencedPlayer = silencerTargetId
    ? players.find((p) => p.id === silencerTargetId && p.alive)
    : undefined;

  const timelineEvents: string[] = [];

  if (silencedPlayer) {
    timelineEvents.push(
      `عطّل المُعطّل قدرة ${silencedPlayer.name} (${ROLES[silencedPlayer.role].name})`
    );
  }

  const effectiveDoctorTarget =
    doctor && silencedPlayer?.id !== doctor.id ? doctorTargetId : undefined;
  const effectiveBodyguardTarget =
    bodyguard && silencedPlayer?.id !== bodyguard.id
      ? bodyguardTargetId
      : undefined;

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

    if (effectiveDoctorTarget === target.id) {
      savedCount++;
      timelineEvents.push(
        `استهدفت المافيا ${target.name} لكن الطبيب أنقذه في الوقت المناسب`
      );
      continue;
    }

    if (
      bodyguard &&
      bodyguard.alive &&
      effectiveBodyguardTarget === target.id &&
      bodyguard.id !== target.id
    ) {
      savedCount++;
      if (effectiveDoctorTarget !== bodyguard.id) {
        sacrificedBodyguardId = bodyguard.id;
        killedIds.add(bodyguard.id);
        timelineEvents.push(
          `ضحّى الحارس ${bodyguard.name} بنفسه لحماية ${target.name} من هجوم المافيا`
        );
      } else {
        timelineEvents.push(
          `صدّ الحارس ${bodyguard.name} الهجوم عن ${target.name} وأنقذه الطبيب`
        );
      }
      continue;
    }

    killedIds.add(target.id);
    timelineEvents.push(`أقصت المافيا ${target.name} خلال الليل`);
  }

  const baseKilledIds = Array.from(killedIds);
  const summaryLines: string[] = [];

  for (const id of baseKilledIds) {
    const player = players.find((p) => p.id === id);
    if (!player) continue;
    player.alive = false;
    player.eliminatedRound = state.round;
    if (id === sacrificedBodyguardId) {
      player.eliminatedReason = 'bodyguard_sacrifice';
      summaryLines.push(`ضحّى ${player.name} بنفسه لحماية أحد اللاعبين`);
    } else {
      player.eliminatedReason = 'night_kill';
      summaryLines.push(`تم قتل ${player.name} خلال الليل`);
    }
  }

  const heartbrokenLoverIds = applyLoverCascade(
    players,
    baseKilledIds,
    state.round,
    timelineEvents
  );

  for (const loverId of heartbrokenLoverIds) {
    const lover = players.find((p) => p.id === loverId);
    if (lover) {
      summaryLines.push(`خرج ${lover.name} ارتباطاً بشريكه`);
    }
  }

  const allKilledIds = [...baseKilledIds, ...heartbrokenLoverIds];

  if (allKilledIds.length === 0) {
    summaryLines.push('لم يُقصَ أحد هذه الليلة');
    if (timelineEvents.length === 0) {
      timelineEvents.push('مرّت الليلة بسلام دون أي إقصاء');
    }
  }

  const outcome: NightOutcome = {
    round: state.round,
    killedPlayerIds: allKilledIds,
    sacrificedBodyguardId,
    heartbrokenLoverIds,
    savedCount,
    silencedPlayerId: silencedPlayer?.id,
    summaryLines,
    timelineEvents,
  };

  const winner = checkTeamWinner(players);
  return { players, outcome, winner };
}

/**
 * Resolves the day vote (supports weighted Mayor vote = 2, Quick Vote, Jester, Gambler, Hunter, Lovers).
 */
export function resolveDayVotes(
  state: GameState,
  votes: VoteRecord[],
  wasQuickVote = false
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
    const w = v.weight || 1;
    if (!v.targetId) {
      skipCount += w;
    } else {
      tally[v.targetId] = (tally[v.targetId] ?? 0) + w;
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
  let heartbrokenLoverIds: string[] = [];
  const timelineEvents: string[] = [];

  if (eliminatedPlayerId) {
    const eliminated = players.find((p) => p.id === eliminatedPlayerId);
    if (eliminated && eliminated.alive) {
      eliminated.alive = false;
      eliminated.eliminatedRound = state.round;
      eliminated.eliminatedReason = 'day_vote';

      timelineEvents.push(
        `أُقصي ${eliminated.name} (${ROLES[eliminated.role].name}) بالتصويت النهاري`
      );

      heartbrokenLoverIds = applyLoverCascade(
        players,
        [eliminated.id],
        state.round,
        timelineEvents
      );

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
  } else {
    timelineEvents.push('لم يُقصَ أحد في التصويت النهاري');
  }

  const outcome: DayVoteOutcome = {
    round: state.round,
    votes,
    tally,
    skipCount,
    eliminatedPlayerId,
    heartbrokenLoverIds,
    wasTie,
    wasQuickVote,
    hunterRevengePending: pendingHunterId !== null,
    timelineEvents,
  };

  return { players, outcome, winner, pendingHunterId };
}

export function resolveHunterRevenge(
  state: GameState,
  targetPlayerId: string
): {
  players: Player[];
  winner: WinnerInfo | null;
  timelineEvents: string[];
} {
  const players = state.players.map((p) => ({ ...p }));
  const target = players.find((p) => p.id === targetPlayerId && p.alive);
  const timelineEvents: string[] = [];

  if (target) {
    target.alive = false;
    target.eliminatedRound = state.round;
    target.eliminatedReason = 'hunter_revenge';
    timelineEvents.push(
      `انتقم الصياد وأقصى ${target.name} (${ROLES[target.role].name})`
    );
    applyLoverCascade(players, [target.id], state.round, timelineEvents);
  }
  const winner = checkTeamWinner(players);
  return { players, winner, timelineEvents };
}

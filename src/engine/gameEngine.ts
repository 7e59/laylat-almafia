import { APP_CONFIG } from '../config/app';
import { isMafiaTeam, ROLES } from './roles';
import type {
  ChaosEvent,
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

export const CHAOS_EVENTS: ChaosEvent[] = [
  {
    id: 'voice_from_grave',
    title: 'صوت من القبر',
    description: 'يُسمح للمقتول بقول جملة أخيرة واحدة للجلسة بعد إعلان موته',
  },
  {
    id: 'quick_trial',
    title: 'محاكمة سريعة',
    description: 'يتقلص مؤقّت النقاش إلى النصف لهذا اليوم فقط',
  },
  {
    id: 'quiet_night',
    title: 'ليلة هادئة',
    description: 'هدنة غامضة — لم يحدث أي قتل هذه الليلة لزيادة الشك بين الجميع',
  },
];

export function rollChaosEvent(rng: () => number = Math.random): ChaosEvent | null {
  // ~55% chance to trigger a chaos event each round when Chaos Mode is enabled
  if (rng() > 0.55) return null;
  const idx = Math.floor(rng() * CHAOS_EVENTS.length);
  return CHAOS_EVENTS[idx] ?? null;
}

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
      sniper: false,
      lovers: false,
      godfather: false,
      spy: false,
      silencer: false,
      muter: false,
      jester: false,
      gambler: false,
      serial_killer: false,
    },
    revealEliminatedRole: true,
    revealNightKilledRole: false,
    showVotes: true,
    allowDoctorSelfSave: true,
    preventConsecutiveDoctorSave: true,
    allowSelfAndAllyTargeting: true,
    tieVoteRule: 'no_elimination',
    discussionSeconds: APP_CONFIG.defaultDiscussionSeconds,
    nightMode: 'pass',
    votingMode: 'secret',
    chaosMode: false,
    ghostRevealEnabled: true,
    ghostVoteEnabled: true,
    narratorStyle: 'cinematic',
    quickMode: false,
  };
}

export const GAME_PRESETS: GamePreset[] = [
  {
    id: 'quick',
    label: 'كلاسيك سريعة',
    summary: 'مافيا + طبيب + محقق + مواطنون بدون تعقيد',
    apply: (current) => {
      const n = Math.max(4, Math.min(20, current.playerCount));
      return sanitizeSettings({
        ...current,
        playerCount: n,
        mafiaCount: n <= 6 ? 1 : n <= 9 ? 2 : 3,
        killsPerNight: 1,
        chaosMode: false,
        quickMode: false,
        specialRoles: {
          ...createDefaultSettings().specialRoles,
          doctor: true,
          detective: n >= 5,
        },
      });
    },
  },
  {
    id: 'chaotic',
    label: 'فوضى النوار',
    summary: 'المهرّج + القنّاص + العمدة + العفوين وأحداث عشوائية',
    apply: (current) => {
      const n = Math.max(4, Math.min(20, current.playerCount));
      return sanitizeSettings({
        ...current,
        playerCount: n,
        mafiaCount: n <= 6 ? 1 : n <= 9 ? 2 : 3,
        killsPerNight: 1,
        chaosMode: true,
        quickMode: false,
        specialRoles: {
          ...createDefaultSettings().specialRoles,
          doctor: true,
          detective: n >= 6,
          jester: true,
          mayor: n >= 5,
          sniper: n >= 6,
          lovers: n >= 8,
        },
      });
    },
  },
  {
    id: 'balanced',
    label: 'تحدي التحقيق',
    summary: 'العراب + الجاسوس + المحقق + المُخرِس والحارس',
    apply: (current) => {
      const n = Math.max(4, Math.min(20, current.playerCount));
      return sanitizeSettings({
        ...current,
        playerCount: n,
        mafiaCount: n <= 6 ? 1 : n <= 9 ? 2 : 3,
        killsPerNight: n >= 11 ? 2 : 1,
        chaosMode: false,
        quickMode: false,
        specialRoles: {
          ...createDefaultSettings().specialRoles,
          doctor: true,
          detective: true,
          godfather: true,
          spy: n >= 6,
          muter: n >= 7,
          bodyguard: n >= 7,
          sniper: n >= 9,
        },
      });
    },
  },
];

export function getMaxMafiaForPlayers(playerCount: number): number {
  const safeN = Math.max(APP_CONFIG.minPlayers, Math.floor(playerCount));
  // Strict balanced cap: 4-6 => 1, 7-9 => 2, 10-12 => 3, 13-20 => 4 (always < half of table)
  return Math.max(1, Math.min(4, Math.floor((safeN - 1) / 3)));
}

const MAFIA_SPECIALS: SpecialRoleId[] = ['godfather', 'spy', 'silencer', 'muter'];
const NON_MAFIA_SPECIALS: SpecialRoleId[] = [
  'doctor',
  'detective',
  'bodyguard',
  'hunter',
  'mayor',
  'sniper',
  'lovers',
  'jester',
  'gambler',
  'serial_killer',
];

export function getRoleSeatCost(roleId: SpecialRoleId): number {
  return ROLES[roleId].seatsRequired ?? 1;
}

export function getRoleMinPlayers(roleId: SpecialRoleId): number {
  return ROLES[roleId].minPlayers ?? APP_CONFIG.minPlayers;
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
      if (
        playerCount >= getRoleMinPlayers(r) &&
        activeMafiaSpecials < mafiaCount
      ) {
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
      if (
        playerCount >= getRoleMinPlayers(r) &&
        usedNonMafiaSeats + cost <= nonMafiaSlots
      ) {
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
    revealNightKilledRole: Boolean(raw.revealNightKilledRole),
    showVotes: Boolean(raw.showVotes),
    allowDoctorSelfSave:
      raw.allowDoctorSelfSave !== undefined ? Boolean(raw.allowDoctorSelfSave) : true,
    preventConsecutiveDoctorSave:
      raw.preventConsecutiveDoctorSave !== undefined
        ? Boolean(raw.preventConsecutiveDoctorSave)
        : true,
    allowSelfAndAllyTargeting:
      raw.allowSelfAndAllyTargeting !== undefined
        ? Boolean(raw.allowSelfAndAllyTargeting)
        : true,
    tieVoteRule: raw.tieVoteRule === 'runoff' ? 'runoff' : 'no_elimination',
    nightMode:
      raw.nightMode === 'moderator' || raw.nightMode === 'voice_auto'
        ? raw.nightMode
        : 'pass',
    votingMode: raw.votingMode === 'quick' ? 'quick' : 'secret',
    chaosMode: Boolean(raw.chaosMode),
    ghostRevealEnabled:
      raw.ghostRevealEnabled !== undefined ? Boolean(raw.ghostRevealEnabled) : true,
    ghostVoteEnabled:
      raw.ghostVoteEnabled !== undefined ? Boolean(raw.ghostVoteEnabled) : true,
    narratorStyle:
      raw.narratorStyle === 'witty' || raw.narratorStyle === 'gulf'
        ? raw.narratorStyle
        : 'cinematic',
    quickMode: Boolean(raw.quickMode),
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

/**
 * Computes a smart, balanced role distribution (mafiaCount, killsPerNight, specialRoles)
 * tailored to the current playerCount, while keeping the user's house rules intact.
 */
export function computeAutoBalancedSettings(current: GameSettings): GameSettings {
  const n = Math.max(
    APP_CONFIG.minPlayers,
    Math.min(APP_CONFIG.maxPlayers, Math.floor(current.playerCount))
  );

  const roles: Record<SpecialRoleId, boolean> = {
    doctor: true,
    detective: n >= 5,
    bodyguard: n >= 8,
    hunter: n >= 6,
    mayor: n >= 10,
    sniper: n >= 8,
    lovers: false,
    godfather: n >= 7,
    spy: n >= 9,
    silencer: false,
    muter: n >= 11,
    jester: n >= 10,
    gambler: false,
    serial_killer: n >= 13,
  };

  const mafiaCount = n <= 6 ? 1 : n <= 9 ? 2 : 3;
  const killsPerNight: 1 | 2 = n >= 12 ? 2 : 1;

  return normalizeRoleConfig({
    ...current,
    playerCount: n,
    mafiaCount,
    killsPerNight,
    specialRoles: roles,
  }, n);
}

/**
 * Mandatory normalization gate executed before every deal, in the lobby, and whenever
 * active player count changes between rounds.
 * Guarantees balanced Mafia count (< non-Mafia count) and valid special-role seats.
 */
export function normalizeRoleConfig(
  settings: GameSettings,
  activePlayerCount?: number
): GameSettings {
  const baseCount =
    typeof activePlayerCount === 'number' && Number.isFinite(activePlayerCount)
      ? activePlayerCount
      : settings.playerCount;
  const clean = sanitizeSettings({
    ...settings,
    playerCount: baseCount,
  });
  // Hard invariant: Mafia team must always be strictly smaller than non-Mafia team
  const strictMax = Math.min(
    getMaxMafiaForPlayers(clean.playerCount),
    Math.max(1, Math.floor((clean.playerCount - 1) / 2))
  );
  if (clean.mafiaCount > strictMax) {
    return sanitizeSettings({ ...clean, mafiaCount: strictMax });
  }
  return clean;
}

export interface RoleDistributionValidation {
  valid: boolean;
  errors: string[];
  mafiaCount: number;
  nonMafiaCount: number;
}

/**
 * Validates a dealt player list against normalized settings before broadcasting roles.
 */
export function validateRoleDistribution(
  players: Player[],
  settings: GameSettings
): RoleDistributionValidation {
  const clean = normalizeRoleConfig(settings, players.length);
  const errors: string[] = [];

  const uniqueIds = new Set(players.map((p) => p.id));
  if (uniqueIds.size !== players.length) {
    errors.push('duplicate_player_ids');
  }
  if (players.length !== clean.playerCount) {
    errors.push(`player_count_mismatch:${players.length}!=${clean.playerCount}`);
  }

  let mafiaCount = 0;
  let nonMafiaCount = 0;
  for (const p of players) {
    if (isMafiaTeam(p.role)) mafiaCount++;
    else nonMafiaCount++;

    if (p.role !== 'mafia' && p.role !== 'citizen') {
      if (!clean.specialRoles[p.role as SpecialRoleId]) {
        errors.push(`disabled_role_dealt:${p.role}`);
      }
    }
  }

  const maxMafia = getMaxMafiaForPlayers(players.length);
  if (mafiaCount < 1) errors.push('no_mafia');
  if (mafiaCount > maxMafia) errors.push(`too_many_mafia:${mafiaCount}>${maxMafia}`);
  if (mafiaCount >= nonMafiaCount) errors.push(`instant_mafia_majority:${mafiaCount}>=${nonMafiaCount}`);

  return {
    valid: errors.length === 0,
    errors,
    mafiaCount,
    nonMafiaCount,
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
    lastMutedTargetId: null,
    mutedPlayerIdToday: null,
    activeChaosEvent: null,
    lastNightOutcome: null,
    dayVotes: [],
    correctMafiaVoterIds: [],
    runoffCandidateIds: null,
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

export type NightStepKey =
  | 'mafia'
  | 'silencer'
  | 'muter'
  | 'spy'
  | 'serial_killer'
  | 'sniper'
  | 'doctor'
  | 'bodyguard'
  | 'detective'
  | 'gambler';

/** Strict role ownership check for a given night step. */
export function canPlayerPerformNightStep(
  player: Pick<Player, 'alive' | 'role' | 'sniperShotUsed'> | undefined,
  step: NightStepKey | null
): boolean {
  if (!player || !player.alive || !step) return false;
  if (step === 'mafia') {
    return player.role === 'mafia' || player.role === 'godfather';
  }
  if (step === 'sniper') {
    return player.role === 'sniper' && !player.sniperShotUsed;
  }
  return player.role === step;
}

/**
 * Computes effective vote weight for a player.
 * Mayor only gets 2x weight AFTER revealing their identity (once per game).
 */
export function getEffectiveVoteWeight(
  player: Pick<Player, 'role' | 'mayorRevealed'> | undefined
): number {
  if (!player) return 1;
  return player.role === 'mayor' && player.mayorRevealed ? 2 : 1;
}

/**
 * Checks whether an eliminated player still has their one-time Ghost Vote available.
 */
export function canPlayerCastGhostVote(
  player: Pick<Player, 'alive' | 'ghostVoteUsed'> | undefined,
  settings: Pick<GameSettings, 'ghostVoteEnabled'>
): boolean {
  return Boolean(settings.ghostVoteEnabled && player && !player.alive && !player.ghostVoteUsed);
}

/**
 * Dramatically reveals the Mayor's identity once per game so their vote counts as 2x.
 */
export function revealMayorIdentity(
  players: Player[],
  mayorId: string
): { players: Player[]; revealed: boolean; timelineEvent?: string } {
  const target = players.find((p) => p.id === mayorId && p.alive && p.role === 'mayor');
  if (!target || target.mayorRevealed) {
    return { players, revealed: false };
  }
  const next = players.map((p) =>
    p.id === mayorId ? { ...p, mayorRevealed: true } : p
  );
  return {
    players: next,
    revealed: true,
    timelineEvent: `كشف ${target.name} هويته كعمدة للمدينة — أصبح صوته يُحسب بصوتين`,
  };
}

/**
 * Enforces single-target limits for all single-target roles (especially muter/silencer),
 * deduplicates IDs, and blocks invalid self/consecutive targets.
 */
export function sanitizeNightActionTargets(params: {
  step: NightStepKey;
  rawTargets: string[];
  actorId: string;
  maxKills: number;
  allowDoctorSelfSave: boolean;
  lastDoctorTargetId: string | null;
  preventConsecutiveDoctorSave: boolean;
  lastMutedTargetId: string | null;
  alivePlayerIds: Set<string>;
  mafiaPlayerIds?: Set<string>;
  allowSelfAndAllyTargeting?: boolean;
  spyChoice?: 'kill' | 'spy';
}): string[] {
  const {
    step,
    rawTargets,
    actorId,
    maxKills,
    allowDoctorSelfSave,
    lastDoctorTargetId,
    preventConsecutiveDoctorSave,
    lastMutedTargetId,
    alivePlayerIds,
    mafiaPlayerIds,
    allowSelfAndAllyTargeting = true,
    spyChoice,
  } = params;

  const canTargetSelfOrAlly =
    allowSelfAndAllyTargeting &&
    (step === 'mafia' ||
      step === 'muter' ||
      step === 'silencer' ||
      step === 'serial_killer' ||
      (step === 'spy' && spyChoice === 'kill'));

  const uniqueValid = Array.from(new Set(rawTargets)).filter((id) => {
    if (!alivePlayerIds.has(id)) return false;
    if (step === 'doctor') {
      if (!allowDoctorSelfSave && id === actorId) return false;
      if (preventConsecutiveDoctorSave && lastDoctorTargetId === id) return false;
      return true;
    }
    if (step === 'muter' && lastMutedTargetId === id) return false;
    if (canTargetSelfOrAlly) {
      return true;
    }
    if (id === actorId) return false;
    if (
      (step === 'spy' || step === 'mafia' || step === 'muter' || step === 'silencer') &&
      mafiaPlayerIds?.has(id)
    ) {
      return false;
    }
    return true;
  });

  const limit = step === 'mafia' ? Math.max(1, maxKills) : 1;
  return uniqueValid.slice(0, limit);
}

/**
 * Safe bot target selection helper: ensures AI/test bots NEVER randomly kill, mute,
 * or silence themselves or their Mafia allies even when `allowSelfAndAllyTargeting` is enabled.
 */
export function chooseBotNightTargets(params: {
  step: NightStepKey;
  actorId: string;
  alivePlayers: Pick<Player, 'id' | 'role'>[];
  maxKills?: number;
  lastDoctorTargetId?: string | null;
  lastMutedTargetId?: string | null;
  preventConsecutiveDoctorSave?: boolean;
  rng?: () => number;
}): string[] {
  const {
    step,
    actorId,
    alivePlayers,
    maxKills = 1,
    lastDoctorTargetId = null,
    lastMutedTargetId = null,
    preventConsecutiveDoctorSave = true,
    rng = Math.random,
  } = params;

  const mafiaIds = new Set(
    alivePlayers.filter((p) => isMafiaTeam(p.role)).map((p) => p.id)
  );

  const candidates = alivePlayers.filter((p) => {
    if (step === 'doctor') {
      if (preventConsecutiveDoctorSave && lastDoctorTargetId === p.id) return false;
      return true;
    }
    if (p.id === actorId) return false;
    if (step === 'muter' && lastMutedTargetId === p.id) return false;
    if (step === 'mafia' || step === 'spy' || step === 'muter' || step === 'silencer') {
      if (mafiaIds.has(p.id)) return false;
    }
    return true;
  });

  if (candidates.length === 0) return [];
  const shuffled = shuffle(candidates, rng);
  const count = step === 'mafia' ? Math.min(Math.max(1, maxKills), shuffled.length) : 1;
  return shuffled.slice(0, count).map((p) => p.id);
}

/**
 * Builds a strictly scoped private role payload for a single player.
 * Non-Mafia players NEVER receive any Mafia/Spy teammates.
 */
export function buildPrivateRoleForPlayer(
  players: Player[],
  playerId: string
): {
  playerId: string;
  role: RoleId;
  teammates: { id: string; name: string; role: RoleId }[];
  loverPartner?: { id: string; name: string };
} | null {
  const me = players.find((p) => p.id === playerId);
  if (!me) return null;
  const teammates = isMafiaTeam(me.role)
    ? getMafiaTeammates(players, me.id).map((m) => ({
        id: m.id,
        name: m.name,
        role: m.role,
      }))
    : [];
  const partner = getLoverPartner(players, me.id);
  return {
    playerId: me.id,
    role: me.role,
    teammates,
    loverPartner: partner ? { id: partner.id, name: partner.name } : undefined,
  };
}

/**
 * Determines whether a player's role may be included in public snapshots.
 * Living players (including Spy, Jester, Sniper, unrevealed Mayor) NEVER have their role exposed publicly,
 * EXCEPT a Mayor who explicitly used their one-time reveal button.
 */
export function getPublicRevealedRole(
  player: Pick<Player, 'alive' | 'role' | 'mayorRevealed'>,
  isGameOver: boolean,
  revealEliminatedRole: boolean
): RoleId | undefined {
  if (isGameOver) return player.role;
  if (player.role === 'mayor' && player.mayorRevealed) return 'mayor';
  if (!player.alive && revealEliminatedRole) return player.role;
  return undefined;
}

export function inspectPlayerForDetective(target: Player): {
  isMafia: boolean;
  label: string;
} {
  if (target.role === 'godfather') {
    return { isMafia: false, label: 'بريء' };
  }
  if (target.role === 'serial_killer') {
    return { isMafia: true, label: 'مشتبه / خطر' };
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
  const aliveSK = alive.find((p) => p.role === 'serial_killer');
  const aliveMafia = alive.filter((p) => isMafiaTeam(p.role));
  const aliveOthers = alive.filter((p) => !isMafiaTeam(p.role));

  if (aliveSK && alive.length <= 2) {
    return {
      type: 'serial_killer',
      title: 'فاز القاتل المتسلسل',
      reason: `تغلّب ${aliveSK.name} على المافيا والمواطنين معاً وفاز وحده`,
      winnerPlayerIds: [aliveSK.id],
    };
  }

  if (aliveMafia.length === 0 && !aliveSK) {
    return {
      type: 'citizens',
      title: 'فاز فريق المواطنين',
      reason: 'تم القضاء على جميع التهديدات في المدينة بنجاح',
      winnerPlayerIds: players
        .filter((p) => ROLES[p.role].team === 'citizens')
        .map((p) => p.id),
    };
  }

  if (!aliveSK && aliveMafia.length > 0 && aliveMafia.length >= aliveOthers.length) {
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

function nextEliminationOrder(players: Player[]): number {
  let maxOrder = 0;
  for (const p of players) {
    if (typeof p.eliminationOrder === 'number' && p.eliminationOrder > maxOrder) {
      maxOrder = p.eliminationOrder;
    }
  }
  return maxOrder + 1;
}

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
      partner.eliminationOrder = nextEliminationOrder(players);
      partner.eliminatedReason = 'lover_heartbreak';
      heartbrokenIds.push(partner.id);
      timelineEvents.push(
        `خرج ${partner.name} (العفوين) مع شريكه ${dead.name}`
      );
    }
  }
  return heartbrokenIds;
}

/**
 * Resolves all night actions with detailed Timeline logging & optional Chaos Mode event.
 */
export function resolveNightPhase(
  state: GameState,
  forcedChaosEvent?: ChaosEvent | null
): {
  players: Player[];
  outcome: NightOutcome;
  winner: WinnerInfo | null;
} {
  const players = state.players.map((p) => ({ ...p }));
  const {
    mafiaTargets,
    mafiaSkippedKill,
    mafiaActorId,
    doctorTargetId,
    bodyguardTargetId,
    detectiveTargetId,
    spyChoice,
    spyTargetId,
    silencerTargetId,
    muterTargetId,
    muterActorId,
    serialKillerTargetId,
    sniperTargetId,
  } = state.nightActions;

  const chaosEvent =
    forcedChaosEvent !== undefined
      ? forcedChaosEvent
      : state.settings.chaosMode
      ? rollChaosEvent()
      : null;

  const doctor = players.find((p) => p.role === 'doctor' && p.alive);
  const bodyguard = players.find((p) => p.role === 'bodyguard' && p.alive);
  const detective = players.find((p) => p.role === 'detective' && p.alive);
  const serialKiller = players.find((p) => p.role === 'serial_killer' && p.alive);
  const sniper = players.find((p) => p.role === 'sniper' && p.alive && !p.sniperShotUsed);
  const silencedPlayer = silencerTargetId
    ? players.find((p) => p.id === silencerTargetId && p.alive)
    : undefined;

  const timelineEvents: string[] = [];

  if (chaosEvent) {
    timelineEvents.push(`حدث عشوائي — ${chaosEvent.title}: ${chaosEvent.description}`);
  }

  if (silencedPlayer) {
    if (isMafiaTeam(silencedPlayer.role)) {
      timelineEvents.push(
        `تمويه تكتيكي! عطّل المُعطّل قدرة ${
          silencedPlayer.role === 'silencer' ? 'نفسه' : `حليفه ${silencedPlayer.name}`
        }`
      );
    } else {
      timelineEvents.push(
        `عطّل المُعطّل قدرة ${silencedPlayer.name} (${ROLES[silencedPlayer.role].name})`
      );
    }
  }

  // Log Detective investigation into Timeline
  if (detective && detectiveTargetId) {
    const inspected = players.find((p) => p.id === detectiveTargetId);
    if (inspected) {
      if (silencedPlayer?.id === detective.id) {
        timelineEvents.push(`حاول المحقق فحص ${inspected.name} لكن المُعطّل أوقف التحقيق`);
      } else {
        const res = inspectPlayerForDetective(inspected);
        timelineEvents.push(
          `فحص المحقق ${inspected.name} فظهرت النتيجة: ${res.label}`
        );
      }
    }
  }

  // Log Spy check into Timeline
  if (spyChoice === 'spy' && spyTargetId) {
    const spied = players.find((p) => p.id === spyTargetId);
    if (spied) {
      timelineEvents.push(
        `تجسّس الجاسوس على ${spied.name} وكشف دوره (${ROLES[spied.role].name})`
      );
    }
  }

  const effectiveDoctorTarget =
    doctor && silencedPlayer?.id !== doctor.id ? doctorTargetId : undefined;
  const effectiveBodyguardTarget =
    bodyguard && silencedPlayer?.id !== bodyguard.id
      ? bodyguardTargetId
      : undefined;
  const effectiveSKTarget =
    serialKiller && silencedPlayer?.id !== serialKiller.id
      ? serialKillerTargetId
      : undefined;

  const isQuietNight = chaosEvent?.id === 'quiet_night';
  const aliveMafiaAtNightStart = players.filter((p) => p.alive && isMafiaTeam(p.role));

  const attacks: { targetId: string; source: 'mafia' | 'serial_killer' }[] = [];
  if (!isQuietNight) {
    if (mafiaSkippedKill && mafiaTargets.length === 0) {
      timelineEvents.push('اختارت المافيا الصمت وتخطي القتل هذه الليلة لخلط الأوراق');
    } else {
      const uniqueMafiaTargets = Array.from(new Set(mafiaTargets)).slice(
        0,
        state.settings.killsPerNight
      );
      for (const tid of uniqueMafiaTargets) {
        attacks.push({ targetId: tid, source: 'mafia' });
      }
    }
    if (effectiveSKTarget && !mafiaTargets.includes(effectiveSKTarget)) {
      attacks.push({ targetId: effectiveSKTarget, source: 'serial_killer' });
    }
  }

  const killedMap = new Map<
    string,
    'night_kill' | 'serial_killer_kill' | 'bodyguard_sacrifice' | 'sniper_kill' | 'sniper_regret'
  >();
  let sacrificedBodyguardId: string | undefined;
  let sniperKilledId: string | undefined;
  let sniperRegretId: string | undefined;
  let savedCount = 0;

  for (const atk of attacks) {
    const target = players.find((p) => p.id === atk.targetId && p.alive);
    if (!target) continue;

    const isMafiaFriendlyFire = atk.source === 'mafia' && isMafiaTeam(target.role);
    const isSelfSacrifice =
      isMafiaFriendlyFire &&
      (mafiaActorId === target.id ||
        (aliveMafiaAtNightStart.length === 1 && aliveMafiaAtNightStart[0].id === target.id));

    if (isMafiaFriendlyFire) {
      timelineEvents.push(
        isSelfSacrifice
          ? `ضحّى ${target.name} بنفسه في حركة تمويه جريئة`
          : `تضحية ماكرة! استهدفت المافيا حليفها ${target.name} لإبعاد الشبهات`
      );
    }

    if (effectiveDoctorTarget === target.id) {
      savedCount++;
      timelineEvents.push(
        `استُهدف ${target.name} ليلاً لكن الطبيب أنقذه في الوقت المناسب`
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
        killedMap.set(bodyguard.id, 'bodyguard_sacrifice');
        timelineEvents.push(
          `ضحّى الحارس ${bodyguard.name} بنفسه لحماية ${target.name} من الهجوم الليلي`
        );
      } else {
        timelineEvents.push(
          `صدّ الحارس ${bodyguard.name} الهجوم عن ${target.name} وأنقذه الطبيب`
        );
      }
      continue;
    }

    killedMap.set(
      target.id,
      atk.source === 'serial_killer' ? 'serial_killer_kill' : 'night_kill'
    );
    timelineEvents.push(
      atk.source === 'serial_killer'
        ? `أقصى القاتل المتسلسل ${target.name} خلال الليل`
        : `أقصت المافيا ${target.name} خلال الليل`
    );
  }

  // Sniper one-time bullet resolution
  if (sniper && sniperTargetId && !isQuietNight) {
    if (silencedPlayer?.id === sniper.id) {
      timelineEvents.push(`حاول القنّاص ${sniper.name} إطلاق رصاصته لكن المُعطّل أوقفه`);
    } else {
      const target = players.find(
        (p) => p.id === sniperTargetId && p.alive && p.id !== sniper.id
      );
      if (target) {
        sniper.sniperShotUsed = true;
        sniperKilledId = target.id;
        if (!killedMap.has(target.id)) {
          killedMap.set(target.id, 'sniper_kill');
        }
        if (isMafiaTeam(target.role)) {
          timelineEvents.push(
            `أطلق القنّاص ${sniper.name} رصاصته الوحيدة وأصاب ${target.name} (${ROLES[target.role].name}) بدقة`
          );
        } else {
          sniperRegretId = sniper.id;
          killedMap.set(sniper.id, 'sniper_regret');
          timelineEvents.push(
            `أخطأ القنّاص ${sniper.name} وأصاب ${target.name} البريء، فأُقصي القنّاص معه ندماً في نفس الليلة`
          );
        }
      }
    }
  }

  const baseKilledIds = Array.from(killedMap.keys());
  const summaryLines: string[] = [];

  for (const id of baseKilledIds) {
    const player = players.find((p) => p.id === id);
    if (!player) continue;
    const reason = killedMap.get(id) ?? 'night_kill';
    player.alive = false;
    player.eliminatedRound = state.round;
    player.eliminationOrder = nextEliminationOrder(players);
    player.eliminatedReason = reason;
    if (reason === 'bodyguard_sacrifice') {
      summaryLines.push(`ضحّى ${player.name} بنفسه لحماية أحد اللاعبين`);
    } else if (reason === 'sniper_regret') {
      summaryLines.push(`خرج القنّاص ${player.name} ندماً بعد إصابة بريء في الظلام`);
    } else if (reason === 'sniper_kill') {
      summaryLines.push(`سقط ${player.name} برصاصة قنّاص في الظلام`);
    } else {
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

  const mutedPlayer = muterTargetId
    ? players.find((p) => p.id === muterTargetId && p.alive)
    : undefined;

  if (allKilledIds.length === 0) {
    summaryLines.push(
      isQuietNight ? 'ليلة هادئة — لم يُقصَ أحد هذه الليلة' : 'لم يُقصَ أحد هذه الليلة'
    );
    if (timelineEvents.length === 0) {
      timelineEvents.push('مرّت الليلة بسلام دون أي إقصاء');
    }
  }

  if (mutedPlayer) {
    summaryLines.push(
      `تم إخراس ${mutedPlayer.name} — يُمنع من الكلام طوال هذا النهار`
    );
    const muterPlayer =
      (muterActorId ? players.find((p) => p.id === muterActorId) : undefined) ??
      players.find((p) => p.role === 'muter');
    if (muterPlayer && mutedPlayer.id === muterPlayer.id) {
      timelineEvents.push(
        `تمويه ذكي! أخرس المُخرِس ${muterPlayer.name} نفسه ليتظاهر بالبراءة`
      );
    } else if (isMafiaTeam(mutedPlayer.role)) {
      timelineEvents.push(
        `تمويه ذكي! أخرس المُخرِس ${muterPlayer?.name ?? ''} حليفه ${mutedPlayer.name} ليتظاهر بالبراءة`
      );
    } else {
      timelineEvents.push(`أخرس المُخرِس ${mutedPlayer.name} طوال النهار`);
    }
  }

  const outcome: NightOutcome = {
    round: state.round,
    killedPlayerIds: allKilledIds,
    sacrificedBodyguardId,
    sniperKilledId,
    sniperRegretId,
    heartbrokenLoverIds,
    mutedPlayerId: mutedPlayer?.id,
    savedCount,
    silencedPlayerId: silencedPlayer?.id,
    chaosEvent,
    summaryLines,
    timelineEvents,
  };

  const winner = checkTeamWinner(players);
  return { players, outcome, winner };
}

/**
 * Resolves day voting (supports Quick Mode decisive 1-round finish, tie runoff, Mayor 2x, Jester, Gambler, Hunter, Lovers).
 */
export function resolveDayVotes(
  state: GameState,
  votes: VoteRecord[],
  wasQuickVote = false,
  isRunoffRound = false
): {
  players: Player[];
  outcome: DayVoteOutcome;
  winner: WinnerInfo | null;
  pendingHunterId: string | null;
} {
  const players = state.players.map((p) => ({ ...p }));
  const tally: Record<string, number> = {};
  let skipCount = 0;
  const acceptedVotes: VoteRecord[] = [];
  const ghostTimelineNotes: string[] = [];

  for (const v of votes) {
    const voter = players.find((p) => p.id === v.voterId);
    const isGhost = Boolean(v.isGhostVote || (voter && !voter.alive));
    if (isGhost) {
      if (!state.settings.ghostVoteEnabled || !voter || voter.alive || voter.ghostVoteUsed) {
        continue;
      }
      voter.ghostVoteUsed = true;
      const ghostRecord: VoteRecord = { ...v, weight: 1, isGhostVote: true };
      acceptedVotes.push(ghostRecord);
      if (!v.targetId) {
        skipCount += 1;
      } else {
        tally[v.targetId] = (tally[v.targetId] ?? 0) + 1;
        const target = players.find((p) => p.id === v.targetId);
        if (target) {
          ghostTimelineNotes.push(`استخدم الشبح ${voter.name} صوته الأخير ضد ${target.name}`);
        }
      }
      continue;
    }

    const w = voter ? Math.max(1, v.weight || getEffectiveVoteWeight(voter)) : v.weight || 1;
    acceptedVotes.push({ ...v, weight: w, isGhostVote: false });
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

  const isMultiTie = maxVotes > 0 && topCandidates.length > 1 && skipCount < maxVotes;
  const wasTie =
    maxVotes === 0 || topCandidates.length > 1 || skipCount >= maxVotes;

  const runoffRequired =
    !wasQuickVote &&
    !isRunoffRound &&
    isMultiTie &&
    state.settings.tieVoteRule === 'runoff';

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
      eliminated.eliminationOrder = nextEliminationOrder(players);
      eliminated.eliminatedReason = 'day_vote';

      timelineEvents.push(
        `تم إقصاء ${eliminated.name} (${ROLES[eliminated.role].name}) بالتصويت النهاري`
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
  } else if (runoffRequired) {
    timelineEvents.push('تعادل التصويت وتقرر إجراء جولة تصويت فاصلة بين المتعادلين');
  } else {
    timelineEvents.push('لم يُقصَ أحد في التصويت النهاري');
  }

  // Quick Mode: 1 decisive vote resolves the game if no winner yet and no runoff/hunter pending
  if (state.settings.quickMode && !winner && !runoffRequired && !pendingHunterId) {
    const aliveMafia = players.filter((p) => p.alive && isMafiaTeam(p.role));
    if (aliveMafia.length > 0) {
      winner = {
        type: 'mafia',
        title: 'فاز فريق المافيا',
        reason: 'نجت المافيا من التصويت الحاسم في الجولة السريعة',
        winnerPlayerIds: players
          .filter((p) => isMafiaTeam(p.role))
          .map((p) => p.id),
      };
    } else {
      winner = {
        type: 'citizens',
        title: 'فاز فريق المواطنين',
        reason: 'كشف المواطنون المافيا في التصويت الحاسم',
        winnerPlayerIds: players
          .filter((p) => ROLES[p.role].team === 'citizens')
          .map((p) => p.id),
      };
    }
  }

  const outcome: DayVoteOutcome = {
    round: state.round,
    votes: acceptedVotes,
    tally,
    skipCount,
    eliminatedPlayerId,
    heartbrokenLoverIds,
    wasTie,
    tiedCandidateIds: isMultiTie ? topCandidates : [],
    runoffRequired,
    wasQuickVote,
    hunterRevengePending: pendingHunterId !== null,
    timelineEvents: [...ghostTimelineNotes, ...timelineEvents],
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
    target.eliminationOrder = nextEliminationOrder(players);
    target.eliminatedReason = 'hunter_revenge';
    timelineEvents.push(
      `انتقم الصياد وأقصى ${target.name} (${ROLES[target.role].name})`
    );
    applyLoverCascade(players, [target.id], state.round, timelineEvents);
  }
  const winner = checkTeamWinner(players);
  return { players, winner, timelineEvents };
}

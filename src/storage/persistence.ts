import { createDefaultSettings, createEmptyNightActions, sanitizeSettings } from '../engine/gameEngine';
import { isMafiaTeam, ROLES } from '../engine/roles';
import type {
  AppThemeId,
  GameSettings,
  GameState,
  Player,
  SavedPlayerGroup,
  WinnerInfo,
} from '../engine/types';

const SETTINGS_KEY = 'laylat_almafia_settings_v3';
const NAMES_KEY = 'laylat_almafia_names_v1';
const GROUPS_KEY = 'laylat_almafia_groups_v1';
const TITLES_STATS_KEY = 'laylat_almafia_titles_stats_v1';
const ACTIVE_GAME_KEY = 'laylat_almafia_active_game_v1';
const ACTIVE_GAME_SCHEMA_VERSION = 2;
const THEME_KEY = 'laylat_almafia_theme_v2';

export type AppTheme = AppThemeId;

export function loadSavedTheme(): AppTheme {
  try {
    const val = localStorage.getItem(THEME_KEY);
    if (val === 'moonlight' || val === 'noir' || val === 'crimson') {
      return val;
    }
    return 'crimson';
  } catch {
    return 'crimson';
  }
}

export function saveTheme(theme: AppTheme): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // ignore
  }
}

export function loadSavedSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return createDefaultSettings();
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    const defaults = createDefaultSettings();
    return sanitizeSettings({
      ...defaults,
      ...parsed,
      specialRoles: {
        ...defaults.specialRoles,
        ...(parsed.specialRoles ?? {}),
      },
    });
  } catch {
    return createDefaultSettings();
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore
  }
}

export function loadSavedPlayerNames(count: number): string[] {
  let saved: string[] = [];
  try {
    const raw = localStorage.getItem(NAMES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        saved = parsed.filter((x): x is string => typeof x === 'string');
      }
    }
  } catch {
    saved = [];
  }

  return Array.from({ length: count }, (_, i) => saved[i] ?? '');
}

export function savePlayerNames(names: string[]): void {
  try {
    localStorage.setItem(NAMES_KEY, JSON.stringify(names));
  } catch {
    // ignore
  }
}

/* Saved Player Groups */
export function loadPlayerGroups(): SavedPlayerGroup[] {
  try {
    const raw = localStorage.getItem(GROUPS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (g): g is SavedPlayerGroup =>
        typeof g?.id === 'string' &&
        typeof g?.name === 'string' &&
        Array.isArray(g?.names)
    );
  } catch {
    return [];
  }
}

export function savePlayerGroup(name: string, names: string[]): SavedPlayerGroup[] {
  const trimmed = name.trim();
  if (!trimmed) return loadPlayerGroups();
  const existing = loadPlayerGroups();
  const cleanNames = names.map((n, i) => n.trim() || `لاعب ${i + 1}`);
  const matchIdx = existing.findIndex((g) => g.name === trimmed);
  const next = [...existing];
  if (matchIdx >= 0) {
    next[matchIdx] = { ...next[matchIdx], names: cleanNames };
  } else {
    next.unshift({
      id: `grp_${Date.now()}`,
      name: trimmed,
      names: cleanNames,
    });
  }
  try {
    localStorage.setItem(GROUPS_KEY, JSON.stringify(next.slice(0, 12)));
  } catch {
    // ignore
  }
  return next.slice(0, 12);
}

export function deletePlayerGroup(id: string): SavedPlayerGroup[] {
  const next = loadPlayerGroups().filter((g) => g.id !== id);
  try {
    localStorage.setItem(GROUPS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

/* Cumulative Group Titles (STRICTLY NO POINTS / NO SCORING) */
export interface PlayerCumulativeStats {
  games: number;
  firstNightDeaths: number;
  mafiaWins: number;
  correctMafiaVotes: number;
  survivedEnds: number;
}

export type GroupStatsMap = Record<string, PlayerCumulativeStats>;

export interface CumulativeTitleEntry {
  title: string;
  playerName: string;
  detail: string;
}

export function loadGroupStats(): GroupStatsMap {
  try {
    const raw = localStorage.getItem(TITLES_STATS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return parsed as GroupStatsMap;
    }
    return {};
  } catch {
    return {};
  }
}

export function recordCumulativeGameStats(
  players: Player[],
  winner: WinnerInfo,
  correctMafiaVoterIds: string[]
): GroupStatsMap {
  const current = loadGroupStats();
  const next: GroupStatsMap = { ...current };
  const winnerIds = new Set(winner.winnerPlayerIds);
  const sniperCounts: Record<string, number> = {};
  for (const id of correctMafiaVoterIds) {
    sniperCounts[id] = (sniperCounts[id] ?? 0) + 1;
  }

  for (const p of players) {
    const key = p.name.trim();
    if (!key || /^لاعب\s+\d+$/.test(key)) continue;
    const prev: PlayerCumulativeStats = next[key] ?? {
      games: 0,
      firstNightDeaths: 0,
      mafiaWins: 0,
      correctMafiaVotes: 0,
      survivedEnds: 0,
    };
    const updated: PlayerCumulativeStats = {
      games: prev.games + 1,
      firstNightDeaths:
        prev.firstNightDeaths +
        (!p.alive &&
        p.eliminatedRound === 1 &&
        (p.eliminatedReason === 'night_kill' ||
          p.eliminatedReason === 'serial_killer_kill')
          ? 1
          : 0),
      mafiaWins:
        prev.mafiaWins + (winnerIds.has(p.id) && isMafiaTeam(p.role) ? 1 : 0),
      correctMafiaVotes: prev.correctMafiaVotes + (sniperCounts[p.id] ?? 0),
      survivedEnds: prev.survivedEnds + (p.alive ? 1 : 0),
    };
    next[key] = updated;
  }

  try {
    localStorage.setItem(TITLES_STATS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function computeCumulativeTitles(
  statsMap: GroupStatsMap
): CumulativeTitleEntry[] {
  const entries = Object.entries(statsMap);
  if (entries.length === 0) return [];

  const titles: CumulativeTitleEntry[] = [];

  const pickTop = (
    selector: (s: PlayerCumulativeStats) => number
  ): [string, number] | null => {
    let bestName = '';
    let bestVal = 0;
    for (const [name, st] of entries) {
      const v = selector(st);
      if (v > bestVal) {
        bestVal = v;
        bestName = name;
      }
    }
    return bestVal > 0 ? [bestName, bestVal] : null;
  };

  const victim = pickTop((s) => s.firstNightDeaths);
  if (victim) {
    titles.push({
      title: 'الضحية الدائمة',
      playerName: victim[0],
      detail: `أُقصي في أول ليلة (${victim[1]} مرات)`,
    });
  }

  const deceiver = pickTop((s) => s.mafiaWins);
  if (deceiver) {
    titles.push({
      title: 'سيد الخداع',
      playerName: deceiver[0],
      detail: `فاز بدور المافيا (${deceiver[1]} مرات)`,
    });
  }

  const sniper = pickTop((s) => s.correctMafiaVotes);
  if (sniper) {
    titles.push({
      title: 'القنّاص',
      playerName: sniper[0],
      detail: `صوّت بدقة ضد المافيا (${sniper[1]} مرات)`,
    });
  }

  const survivor = pickTop((s) => s.survivedEnds);
  if (survivor) {
    titles.push({
      title: 'الناجي',
      playerName: survivor[0],
      detail: `بقي حياً حتى نهاية الجولة (${survivor[1]} مرات)`,
    });
  }

  return titles;
}

export function resetGroupStats(): GroupStatsMap {
  try {
    localStorage.removeItem(TITLES_STATS_KEY);
    // Clean up any legacy scoring keys if they existed
    localStorage.removeItem('laylat_almafia_leaderboard_v2');
    localStorage.removeItem('laylat_almafia_scores_v1');
  } catch {
    // ignore
  }
  return {};
}

/* Auto-Resume Active Local Match with Schema Validation */
const RESUMABLE_PHASES = new Set<GameState['phase']>([
  'seating',
  'role_reveal',
  'night',
  'night_result',
  'discussion',
  'voting',
  'vote_result',
  'hunter_revenge',
]);

interface PersistedActiveGameEnvelope {
  schemaVersion: number;
  savedAt: number;
  state: GameState;
}

export function validateSavedGame(raw: unknown): GameState | null {
  if (!raw || typeof raw !== 'object') return null;
  const env = raw as Partial<PersistedActiveGameEnvelope>;
  if (env.schemaVersion !== ACTIVE_GAME_SCHEMA_VERSION || !env.state || typeof env.state !== 'object') {
    return null;
  }
  const st = env.state as Partial<GameState>;
  if (!st.phase || !RESUMABLE_PHASES.has(st.phase)) return null;
  if (!Array.isArray(st.players) || st.players.length < 4 || st.players.length > 20) {
    return null;
  }
  const validPlayers = st.players.every(
    (p) =>
      p &&
      typeof p === 'object' &&
      typeof p.id === 'string' &&
      typeof p.name === 'string' &&
      typeof p.alive === 'boolean' &&
      typeof p.role === 'string' &&
      p.role in ROLES
  );
  if (!validPlayers) return null;
  if (st.phase === 'night_result' && !st.lastNightOutcome) return null;
  if (st.phase === 'vote_result' && !st.lastVoteOutcome) return null;
  if (st.phase === 'hunter_revenge' && !st.pendingHunterId) return null;

  const defaults = createDefaultSettings();
  const safeSettings = sanitizeSettings({
    ...defaults,
    ...(st.settings ?? {}),
    specialRoles: {
      ...defaults.specialRoles,
      ...(st.settings?.specialRoles ?? {}),
    },
  });

  const aliveCount = st.players.filter((p) => p.alive).length;
  if (aliveCount === 0) return null;

  const safeTurnIdx =
    typeof st.currentTurnIndex === 'number' &&
    Number.isInteger(st.currentTurnIndex) &&
    st.currentTurnIndex >= 0
      ? Math.min(
          st.currentTurnIndex,
          st.phase === 'role_reveal' ? st.players.length - 1 : aliveCount - 1
        )
      : 0;

  return {
    phase: st.phase,
    round: typeof st.round === 'number' && st.round >= 1 ? st.round : 1,
    settings: safeSettings,
    players: st.players,
    currentTurnIndex: safeTurnIdx,
    nightActions: st.nightActions ?? createEmptyNightActions(),
    lastDoctorTargetId: st.lastDoctorTargetId ?? null,
    lastMutedTargetId: st.lastMutedTargetId ?? null,
    mutedPlayerIdToday: st.mutedPlayerIdToday ?? null,
    activeChaosEvent: st.activeChaosEvent ?? null,
    lastNightOutcome: st.lastNightOutcome ?? null,
    dayVotes: Array.isArray(st.dayVotes) ? st.dayVotes : [],
    runoffCandidateIds: Array.isArray(st.runoffCandidateIds) ? st.runoffCandidateIds : null,
    lastVoteOutcome: st.lastVoteOutcome ?? null,
    pendingHunterId: st.pendingHunterId ?? null,
    history: Array.isArray(st.history) ? st.history : [],
    correctMafiaVoterIds: Array.isArray(st.correctMafiaVoterIds) ? st.correctMafiaVoterIds : [],
    winner: st.winner ?? null,
  };
}

export function saveActiveLocalGame(state: GameState | null): void {
  try {
    if (!state || !RESUMABLE_PHASES.has(state.phase)) {
      localStorage.removeItem(ACTIVE_GAME_KEY);
      return;
    }
    const envelope: PersistedActiveGameEnvelope = {
      schemaVersion: ACTIVE_GAME_SCHEMA_VERSION,
      savedAt: Date.now(),
      state,
    };
    localStorage.setItem(ACTIVE_GAME_KEY, JSON.stringify(envelope));
  } catch {
    // ignore
  }
}

export function loadActiveLocalGame(): GameState | null {
  try {
    const raw = localStorage.getItem(ACTIVE_GAME_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const validated = validateSavedGame(parsed);
    if (!validated) {
      localStorage.removeItem(ACTIVE_GAME_KEY);
      return null;
    }
    return validated;
  } catch {
    try {
      localStorage.removeItem(ACTIVE_GAME_KEY);
    } catch {
      // ignore
    }
    return null;
  }
}

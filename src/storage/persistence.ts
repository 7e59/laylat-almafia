import { createDefaultSettings, sanitizeSettings } from '../engine/gameEngine';
import type { GameSettings, SavedPlayerGroup } from '../engine/types';

const SETTINGS_KEY = 'laylat_almafia_settings_v2';
const NAMES_KEY = 'laylat_almafia_names_v1';
const GROUPS_KEY = 'laylat_almafia_groups_v1';
const SCORES_KEY = 'laylat_almafia_scores_v1';
const THEME_KEY = 'laylat_almafia_theme_v1';

export type AppTheme = 'crimson' | 'midnight' | 'emerald';

export function loadSavedTheme(): AppTheme {
  try {
    const val = localStorage.getItem(THEME_KEY);
    if (val === 'midnight' || val === 'emerald' || val === 'crimson') {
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

  return Array.from({ length: count }, (_, i) => saved[i] ?? `لاعب ${i + 1}`);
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

/* Session Scoreboard */
export type ScoreboardMap = Record<string, number>;

export function loadScoreboard(): ScoreboardMap {
  try {
    const raw = localStorage.getItem(SCORES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return parsed as ScoreboardMap;
    }
    return {};
  } catch {
    return {};
  }
}

export function recordWinnerScores(winnerNames: string[]): ScoreboardMap {
  const current = loadScoreboard();
  const next: ScoreboardMap = { ...current };
  for (const name of winnerNames) {
    const key = name.trim();
    if (!key) continue;
    next[key] = (next[key] ?? 0) + 1;
  }
  try {
    localStorage.setItem(SCORES_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function resetScoreboard(): ScoreboardMap {
  try {
    localStorage.removeItem(SCORES_KEY);
  } catch {
    // ignore
  }
  return {};
}

import { createDefaultSettings, sanitizeSettings } from '../engine/gameEngine';
import type { GameSettings } from '../engine/types';

const SETTINGS_KEY = 'laylat_almafia_settings_v1';
const NAMES_KEY = 'laylat_almafia_names_v1';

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
    // Ignore storage quota errors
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
    // Ignore storage quota errors
  }
}

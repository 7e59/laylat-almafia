import { APP_CONFIG } from '../config/app';
import { isSoundMuted } from './soundEngine';

export type NarratorClipId =
  | 'night_start'
  | 'mafia_wake'
  | 'mafia_sleep'
  | 'silencer_wake'
  | 'silencer_sleep'
  | 'spy_wake'
  | 'spy_sleep'
  | 'doctor_wake'
  | 'doctor_sleep'
  | 'bodyguard_wake'
  | 'bodyguard_sleep'
  | 'detective_wake'
  | 'detective_sleep'
  | 'gambler_wake'
  | 'gambler_sleep'
  | 'morning_wake';

export const NARRATOR_CAPTIONS: Record<NarratorClipId, string> = {
  night_start: 'حلّ الليل… أغمضوا أعينكم جميعاً',
  mafia_wake: 'يا مافيا… افتحوا أعينكم واختاروا ضحيتكم',
  mafia_sleep: 'المافيا… أغمضوا أعينكم',
  silencer_wake: 'المُعطّل… افتح عينيك واختر هدفك',
  silencer_sleep: 'المُعطّل… أغمض عينيك',
  spy_wake: 'الجاسوس… افتح عينيك، قتل أم تجسس؟',
  spy_sleep: 'الجاسوس… أغمض عينيك',
  doctor_wake: 'الطبيب… افتح عينيك، من ستحمي الآن؟',
  doctor_sleep: 'الطبيب… أغمض عينيك',
  bodyguard_wake: 'الحارس… افتح عينيك، من ستحرس الآن؟',
  bodyguard_sleep: 'الحارس… أغمض عينيك',
  detective_wake: 'المحقق… افتح عينيك، من تشكّ فيه الآن؟',
  detective_sleep: 'المحقق… أغمض عينيك',
  gambler_wake: 'المراهن… افتح عينيك واختر رهانك',
  gambler_sleep: 'المراهن… أغمض عينيك',
  morning_wake: 'طلع الصباح… افتحوا أعينكم جميعاً',
};

// Single reusable HTMLAudioElement so unlocking once on a user tap allows
// subsequent async playback on iOS Safari and Android WebView.
let sharedAudio: HTMLAudioElement | null = null;
let currentCleanup: (() => void) | null = null;
let unlocked = false;

function getSharedAudio(): HTMLAudioElement | null {
  if (typeof window === 'undefined') return null;
  if (!sharedAudio) {
    sharedAudio = new Audio();
    sharedAudio.preload = 'auto';
    sharedAudio.setAttribute('playsinline', 'true');
  }
  return sharedAudio;
}

function getClipUrl(clipId: NarratorClipId): string {
  const rel = `audio/gulf/${clipId}.mp3?v=${APP_CONFIG.version}`;
  try {
    return new URL(rel, window.location.href).href;
  } catch {
    return `./${rel}`;
  }
}

/**
 * Must be called inside a user click/tap handler (e.g. "Start Game" or "Test Voice")
 * to unlock audio playback on iOS Safari and mobile browsers.
 */
export function unlockNarratorAudio(): void {
  if (unlocked) return;
  const audio = getSharedAudio();
  if (!audio) return;
  try {
    audio.muted = true;
    audio.src = getClipUrl('night_start');
    const p = audio.play();
    if (p && typeof p.then === 'function') {
      p.then(() => {
        audio.pause();
        audio.currentTime = 0;
        audio.muted = false;
        unlocked = true;
      }).catch(() => {
        audio.muted = false;
      });
    } else {
      audio.pause();
      audio.muted = false;
      unlocked = true;
    }
  } catch {
    audio.muted = false;
  }
}

export function stopNarrator(): void {
  if (currentCleanup) {
    currentCleanup();
    currentCleanup = null;
  }
  if (sharedAudio) {
    sharedAudio.pause();
    sharedAudio.currentTime = 0;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

/**
 * Plays a bundled Gulf Arabic MP3 voice clip offline using the unlocked shared Audio element.
 */
export function playNarratorClip(clipId: NarratorClipId): Promise<void> {
  stopNarrator();
  if (isSoundMuted()) {
    return Promise.resolve();
  }

  const audio = getSharedAudio();
  if (!audio) return Promise.resolve();

  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
      if (currentCleanup === finish) {
        currentCleanup = null;
      }
      resolve();
    };

    const onEnded = () => finish();
    const onError = () => {
      // Never fall back to robotic browser SpeechSynthesis; finish cleanly
      finish();
    };

    currentCleanup = finish;
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);

    audio.muted = false;
    audio.volume = 1;
    audio.src = getClipUrl(clipId);
    audio.load();

    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        onError();
      });
    }
  });
}

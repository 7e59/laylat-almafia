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
  night_start: 'الكل يغمّض عينه الحين… الليل بدا، ولا أحد يتكلم',
  mafia_wake: 'المافيا، افتحوا عيونكم بهدوء واختاروا الضحية الليلة',
  mafia_sleep: 'زين، المافيا غمّضوا عيونكم الحين',
  silencer_wake: 'المُعطّل، افتح عينك واختر الشخص اللي بتعطّل قدرته الليلة',
  silencer_sleep: 'المُعطّل، غمّض عينك',
  spy_wake: 'الجاسوس، افتح عينك واختر إذا بتقتل أو بتتجسس الليلة',
  spy_sleep: 'الجاسوس، غمّض عينك',
  doctor_wake: 'الطبيب، افتح عينك واختر الشخص اللي بتحميه الليلة',
  doctor_sleep: 'الطبيب، غمّض عينك',
  bodyguard_wake: 'الحارس، افتح عينك واختر الشخص اللي بتحرسه الليلة',
  bodyguard_sleep: 'الحارس، غمّض عينك',
  detective_wake: 'المحقق، افتح عينك واختر الشخص اللي بتفحصه الليلة',
  detective_sleep: 'المحقق، غمّض عينك',
  gambler_wake: 'المراهن، افتح عينك واختر الشخص اللي تراهن إنه بيطلع بالتصويت',
  gambler_sleep: 'المراهن، غمّض عينك',
  morning_wake: 'أصبحنا… الكل يفتح عينه الحين وخلّونا نشوف شو صار بالليل',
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
  try {
    return new URL(`audio/gulf/${clipId}.mp3`, window.location.href).href;
  } catch {
    return `./audio/gulf/${clipId}.mp3`;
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
      // Fallback to browser SpeechSynthesis only if MP3 failed to load
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          const utter = new SpeechSynthesisUtterance(NARRATOR_CAPTIONS[clipId]);
          utter.lang = 'ar-AE';
          utter.rate = 0.95;
          utter.onend = () => finish();
          utter.onerror = () => finish();
          window.speechSynthesis.speak(utter);
          return;
        } catch {
          // ignore
        }
      }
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

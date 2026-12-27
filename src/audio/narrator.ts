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

let activeAudio: HTMLAudioElement | null = null;

export function stopNarrator(): void {
  if (activeAudio) {
    activeAudio.pause();
    activeAudio.currentTime = 0;
    activeAudio = null;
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
 * Plays a bundled Gulf Arabic MP3 voice clip offline, with fallback to browser TTS.
 */
export function playNarratorClip(clipId: NarratorClipId): Promise<void> {
  stopNarrator();
  if (isSoundMuted()) {
    return Promise.resolve();
  }

  return new Promise((resolve) => {
    const audio = new Audio(`./audio/gulf/${clipId}.mp3`);
    activeAudio = audio;

    const finish = () => {
      if (activeAudio === audio) {
        activeAudio = null;
      }
      resolve();
    };

    audio.addEventListener('ended', finish, { once: true });
    audio.addEventListener(
      'error',
      () => {
        if (activeAudio === audio) {
          activeAudio = null;
        }
        // Fallback to Web Speech API if clip unavailable
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          try {
            const utter = new SpeechSynthesisUtterance(NARRATOR_CAPTIONS[clipId]);
            utter.lang = 'ar-AE';
            utter.rate = 0.95;
            utter.onend = () => resolve();
            utter.onerror = () => resolve();
            window.speechSynthesis.speak(utter);
            return;
          } catch {
            // ignore
          }
        }
        resolve();
      },
      { once: true }
    );

    audio.play().catch(() => {
      finish();
    });
  });
}

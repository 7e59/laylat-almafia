import { APP_CONFIG } from '../config/app';
import type { NarratorStyle } from '../engine/types';
import { isSoundMuted } from './soundEngine';

export type NarratorClipId =
  | 'night_start'
  | 'mafia_wake'
  | 'mafia_sleep'
  | 'silencer_wake'
  | 'silencer_sleep'
  | 'muter_wake'
  | 'muter_sleep'
  | 'spy_wake'
  | 'spy_sleep'
  | 'serial_killer_wake'
  | 'serial_killer_sleep'
  | 'doctor_wake'
  | 'doctor_sleep'
  | 'bodyguard_wake'
  | 'bodyguard_sleep'
  | 'detective_wake'
  | 'detective_sleep'
  | 'gambler_wake'
  | 'gambler_sleep'
  | 'morning_wake'
  | 'morning_muted';

export const NARRATOR_CAPTIONS: Record<NarratorClipId, string> = {
  night_start: 'حلّ الليل… أغمضوا أعينكم جميعاً',
  mafia_wake: 'يا مافيا… افتحوا أعينكم واختاروا ضحيتكم',
  mafia_sleep: 'المافيا… أغمضوا أعينكم',
  silencer_wake: 'المُعطّل… افتح عينيك واختر هدفك',
  silencer_sleep: 'المُعطّل… أغمض عينيك',
  muter_wake: 'المُخرِس… افتح عينيك، من ستمنعه من الكلام؟',
  muter_sleep: 'المُخرِس… أغمض عينيك',
  spy_wake: 'الجاسوس… افتح عينيك، قتل أم تجسس؟',
  spy_sleep: 'الجاسوس… أغمض عينيك',
  serial_killer_wake: 'القاتل المتسلسل… افتح عينيك واختر ضحيتك',
  serial_killer_sleep: 'القاتل المتسلسل… أغمض عينيك',
  doctor_wake: 'الطبيب… افتح عينيك، من ستحمي الآن؟',
  doctor_sleep: 'الطبيب… أغمض عينيك',
  bodyguard_wake: 'الحارس… افتح عينيك، من ستحرس الآن؟',
  bodyguard_sleep: 'الحارس… أغمض عينيك',
  detective_wake: 'المحقق… افتح عينيك، من تشكّ فيه الآن؟',
  detective_sleep: 'المحقق… أغمض عينيك',
  gambler_wake: 'المراهن… افتح عينيك واختر رهانك',
  gambler_sleep: 'المراهن… أغمض عينيك',
  morning_wake: 'طلع الصباح… افتحوا أعينكم جميعاً',
  morning_muted: 'تنبيه… هناك لاعب مُخرَس هذا النهار، لا يتكلم',
};

const WITTY_CAPTIONS: Record<NarratorClipId, string> = {
  night_start: 'وقت النوم يا أبطال… غمّضوا عيونكم وبلا تسلل',
  mafia_wake: 'يا مافيا، اصحوا واختاروا من سيغادر الجلسة الليلة',
  mafia_sleep: 'يكفي شرّاً… المافيا عودوا للنوم',
  silencer_wake: 'المُعطّل، من ستفسد خطته الليلة؟',
  silencer_sleep: 'أحسنت يا مُعطّل، أغمض عينيك',
  muter_wake: 'المُخرِس، اختر أكثر شخص تحب أن يسكت صباحاً',
  muter_sleep: 'انتهت المهمة… أغمض عينيك',
  spy_wake: 'الجاسوس، هل ستقتل أم تمارس فضولك الليلة؟',
  spy_sleep: 'أغمض عينيك يا جاسوس',
  serial_killer_wake: 'القاتل المتسلسل، الساحة لك وحدك… اختر هدفك',
  serial_killer_sleep: 'عد إلى الظل وأغمض عينيك',
  doctor_wake: 'الطبيب، أنقذ أحدهم قبل أن يندم الجميع صباحاً',
  doctor_sleep: 'شكراً دكتور، أغمض عينيك',
  bodyguard_wake: 'الحارس، من يستحق أن تضحّي لأجله الليلة؟',
  bodyguard_sleep: 'أغمض عينيك أيها الحارس',
  detective_wake: 'المحقق، شغّل حدسك واختر أكثر شخص مريب',
  detective_sleep: 'احتفظ بالسر وأغمض عينيك',
  gambler_wake: 'المراهن، على من تراهن أن يطرده الجميع بالتصويت؟',
  gambler_sleep: 'تم الرهان… أغمض عينيك',
  morning_wake: 'صباح الخير… افتحوا أعينكم ولنرَ من نجا هذه المرة',
  morning_muted: 'مفاجأة الصباح… هناك لاعب ممنوع من الكلام طوال النهار',
};

const GULF_CAPTIONS: Record<NarratorClipId, string> = {
  night_start: 'الكل يغمّض عينه الحين… بدا الليل ولا أحد يطالع',
  mafia_wake: 'يا مافيا… افتحوا عيونكم بهدوء واختاروا الضحية',
  mafia_sleep: 'خلاص يا مافيا… غمّضوا عيونكم الحين',
  silencer_wake: 'المُعطّل… افتح عينك واختر اللي بتوقف قدرته الليلة',
  silencer_sleep: 'زين يا مُعطّل… غمّض عينك',
  muter_wake: 'المُخرِس… افتح عينك، من تبيه يسكت طول النهار؟',
  muter_sleep: 'تمام يا مُخرِس… غمّض عينك',
  spy_wake: 'الجاسوس… افتح عينك، بتقتل ولا بتتجسس الليلة؟',
  spy_sleep: 'غمّض عينك يا جاسوس',
  serial_killer_wake: 'القاتل المتسلسل… افتح عينك واختار ضحيتك الحين',
  serial_killer_sleep: 'خلاص… غمّض عينك الحين',
  doctor_wake: 'الطبيب… افتح عينك، من بتحمي الليلة؟',
  doctor_sleep: 'يعطيك العافية يا طبيب… غمّض عينك',
  bodyguard_wake: 'الحارس… افتح عينك، من بتحرس الليلة؟',
  bodyguard_sleep: 'زين يا حارس… غمّض عينك',
  detective_wake: 'المحقق… افتح عينك، في من شاكّ الليلة؟',
  detective_sleep: 'خلاص يا محقق… غمّض عينك',
  gambler_wake: 'المراهن… افتح عينك واختار اللي تراهن عليه',
  gambler_sleep: 'تم… غمّض عينك الحين',
  morning_wake: 'أصبحنا… الكل يفتح عينه الحين وخلّونا نشوف شو صار',
  morning_muted: 'انتبهوا… في لاعب مُخرَس اليوم وما يقدر يتكلم أبد',
};

export function getNarratorCaption(
  clipId: NarratorClipId,
  style: NarratorStyle = 'cinematic'
): string {
  if (style === 'witty') return WITTY_CAPTIONS[clipId];
  if (style === 'gulf') return GULF_CAPTIONS[clipId];
  return NARRATOR_CAPTIONS[clipId];
}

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
}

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
    const onError = () => finish();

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

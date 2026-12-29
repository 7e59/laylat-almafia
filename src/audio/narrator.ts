import type { NarratorStyle } from '../engine/types';
import { narratorAudioEngine } from './NarratorAudioEngine';
import { NARRATOR_MANIFEST, type NarratorClipId } from './narratorManifest';

export { narratorAudioEngine, NARRATOR_MANIFEST };
export type { NarratorClipId };

export const NARRATOR_CAPTIONS: Record<NarratorClipId, string> = {
  night_start: 'حلّ الليل… أغمضوا أعينكم جميعاً',
  city_sleep: 'تغرق المدينة في صمت عميق… والظلال تتحرك',
  mafia_wake: 'يا مافيا… افتحوا أعينكم واختاروا ضحيتكم',
  mafia_sleep: 'المافيا… أغمضوا أعينكم',
  godfather_wake: 'العراب… افتح عينيك وحدّد قرارك',
  godfather_sleep: 'العراب… أغمض عينيك',
  silencer_wake: 'المُعطّل… افتح عينيك واختر هدفك',
  silencer_sleep: 'المُعطّل… أغمض عينيك',
  muter_wake: 'المُخرِس… افتح عينيك، من ستمنعه من الكلام؟',
  muter_sleep: 'المُخرِس… أغمض عينيك',
  spy_wake: 'الجاسوس… افتح عينيك، قتل أم تجسس؟',
  spy_sleep: 'الجاسوس… أغمض عينيك',
  serial_killer_wake: 'القاتل المتسلسل… افتح عينيك واختر ضحيتك',
  serial_killer_sleep: 'القاتل المتسلسل… أغمض عينيك',
  sniper_wake: 'القنّاص… افتح عينيك، هل ستطلق رصاصتك الوحيدة هذه الليلة؟',
  sniper_sleep: 'القنّاص… أغمض عينيك',
  doctor_wake: 'الطبيب… افتح عينيك، من ستحمي الآن؟',
  doctor_sleep: 'الطبيب… أغمض عينيك',
  bodyguard_wake: 'الحارس… افتح عينيك، من ستحرس الآن؟',
  bodyguard_sleep: 'الحارس… أغمض عينيك',
  detective_wake: 'المحقق… افتح عينيك، من تشكّ فيه الآن؟',
  detective_sleep: 'المحقق… أغمض عينيك',
  gambler_wake: 'المراهن… افتح عينيك واختر رهانك',
  gambler_sleep: 'المراهن… أغمض عينيك',
  lovers_wake: 'العفوين… افتحوا أعينكم للحظة، مصيركما مرتبط',
  lovers_sleep: 'العفوين… أغمضوا أعينكم',
  morning_wake: 'بزغ الفجر… افتحوا أعينكم جميعاً',
  morning_muted: 'تنبيه… هناك لاعب مُخرَس هذا النهار، لا يتكلم',
  discussion_start: 'يبدأ النقاش الآن… ابحثوا عن التناقض',
  voting_start: 'حان وقت التصويت… اختاروا المشبوه',
  game_over: 'انتهت الليلة… وانكشفت كل الأقنعة',
};

const WITTY_CAPTIONS: Record<NarratorClipId, string> = {
  night_start: 'وقت النوم يا أبطال… غمّضوا عيونكم وبلا تسلل',
  city_sleep: 'المدينة كلها نائمة… أو تتظاهر بالنوم',
  mafia_wake: 'يا مافيا، اصحوا واختاروا من سيغادر الجلسة الليلة',
  mafia_sleep: 'يكفي شرّاً… المافيا عودوا للنوم',
  godfather_wake: 'العراب… الكلمة الأخيرة لك الليلة',
  godfather_sleep: 'العراب… عد إلى الظل',
  silencer_wake: 'المُعطّل، من ستفسد خطته الليلة؟',
  silencer_sleep: 'أحسنت يا مُعطّل، أغمض عينيك',
  muter_wake: 'المُخرِس، اختر أكثر شخص تحب أن يسكت صباحاً',
  muter_sleep: 'انتهت المهمة… أغمض عينيك',
  spy_wake: 'الجاسوس، هل ستقتل أم تمارس فضولك الليلة؟',
  spy_sleep: 'أغمض عينيك يا جاسوس',
  serial_killer_wake: 'القاتل المتسلسل، الساحة لك وحدك… اختر هدفك',
  serial_killer_sleep: 'عد إلى الظل وأغمض عينيك',
  sniper_wake: 'القنّاص، رصاصة واحدة فقط… فكّر جيداً قبل الإطلاق',
  sniper_sleep: 'أغمض عينيك أيها القنّاص',
  doctor_wake: 'الطبيب، أنقذ أحدهم قبل أن يندم الجميع صباحاً',
  doctor_sleep: 'شكراً دكتور، أغمض عينيك',
  bodyguard_wake: 'الحارس، من يستحق أن تضحّي لأجله الليلة؟',
  bodyguard_sleep: 'أغمض عينيك أيها الحارس',
  detective_wake: 'المحقق، شغّل حدسك واختر أكثر شخص مريب',
  detective_sleep: 'احتفظ بالسر وأغمض عينيك',
  gambler_wake: 'المراهن، على من تراهن أن يطرده الجميع بالتصويت؟',
  gambler_sleep: 'تم الرهان… أغمض عينيك',
  lovers_wake: 'العفوين… نظرة سريعة، مصيركم واحد',
  lovers_sleep: 'العفوين… أغمضوا أعينكم',
  morning_wake: 'صباح الخير… افتحوا أعينكم ولنرَ من نجا هذه المرة',
  morning_muted: 'مفاجأة الصباح… هناك لاعب ممنوع من الكلام طوال النهار',
  discussion_start: 'تبدأ الاتهامات الآن… من الكاذب بينكم؟',
  voting_start: 'وقت الحسم… صوّتوا بحذر',
  game_over: 'انتهى العرض… حان وقت كشف الأوراق',
};

const GULF_CAPTIONS: Record<NarratorClipId, string> = {
  night_start: 'الكل يغمّض عينه الحين… بدا الليل ولا أحد يطالع',
  city_sleep: 'هدت الدنيا الحين… والكل نايم',
  mafia_wake: 'يا مافيا… افتحوا عيونكم بهدوء واختاروا الضحية',
  mafia_sleep: 'خلاص يا مافيا… غمّضوا عيونكم الحين',
  godfather_wake: 'العراب… افتح عينك وقرر الحين',
  godfather_sleep: 'خلاص يا عراب… غمّض عينك',
  silencer_wake: 'المُعطّل… افتح عينك واختر اللي بتوقف قدرته الليلة',
  silencer_sleep: 'زين يا مُعطّل… غمّض عينك',
  muter_wake: 'المُخرِس… افتح عينك، من تبيه يسكت طول النهار؟',
  muter_sleep: 'تمام يا مُخرِس… غمّض عينك',
  spy_wake: 'الجاسوس… افتح عينك، بتقتل ولا بتتجسس الليلة؟',
  spy_sleep: 'غمّض عينك يا جاسوس',
  serial_killer_wake: 'القاتل المتسلسل… افتح عينك واختار ضحيتك الحين',
  serial_killer_sleep: 'خلاص… غمّض عينك الحين',
  sniper_wake: 'القنّاص… افتح عينك، بتطلق رصاصتك الوحيدة الليلة ولا بتحتفظ فيها؟',
  sniper_sleep: 'تمام يا قنّاص… غمّض عينك الحين',
  doctor_wake: 'الطبيب… افتح عينك، من بتحمي الليلة؟',
  doctor_sleep: 'يعطيك العافية يا طبيب… غمّض عينك',
  bodyguard_wake: 'الحارس… افتح عينك، من بتحرس الليلة؟',
  bodyguard_sleep: 'زين يا حارس… غمّض عينك',
  detective_wake: 'المحقق… افتح عينك، في من شاكّ الليلة؟',
  detective_sleep: 'خلاص يا محقق… غمّض عينك',
  gambler_wake: 'المراهن… افتح عينك واختار اللي تراهن عليه',
  gambler_sleep: 'تم… غمّض عينك الحين',
  lovers_wake: 'العفوين… افتحوا عيونكم شوي، مصيركم واحد',
  lovers_sleep: 'خلاص… غمّضوا عيونكم',
  morning_wake: 'أصبحنا… الكل يفتح عينه الحين وخلّونا نشوف شو صار',
  morning_muted: 'انتبهوا… في لاعب مُخرَس اليوم وما يقدر يتكلم أبد',
  discussion_start: 'يلا النقاش بدا… من تشكّون فيه؟',
  voting_start: 'وقت التصويت الحين… اختاروا زين',
  game_over: 'خلصت الجولة… وانكشفت كل الأدوار',
};

export function getNarratorCaption(
  clipId: NarratorClipId,
  style: NarratorStyle = 'cinematic'
): string {
  if (style === 'witty') return WITTY_CAPTIONS[clipId];
  if (style === 'gulf') return GULF_CAPTIONS[clipId];
  return NARRATOR_CAPTIONS[clipId];
}

export function unlockNarratorAudio(): void {
  narratorAudioEngine.unlock();
}

export function stopNarrator(): void {
  narratorAudioEngine.stop();
}

export function playNarratorClip(clipId: NarratorClipId): Promise<void> {
  return narratorAudioEngine.play(clipId);
}

export function playNarratorSequence(
  clips: NarratorClipId[],
  gapMs = 500
): Promise<void> {
  return narratorAudioEngine.playSequence(clips, gapMs);
}

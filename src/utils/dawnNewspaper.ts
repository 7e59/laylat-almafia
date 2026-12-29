import type { NightOutcome } from '../engine/types';

export interface DawnHeadlineInfo {
  issueLabel: string;
  headline: string;
  subheadline: string;
  tone: 'danger' | 'saved' | 'peace';
}

/**
 * Generates dynamic Noir front-page newspaper headlines ("أخبار المدينة — العدد X")
 * based on what actually happened during the night — without leaking secret identities.
 */
export function buildDawnNewspaperHeadline(
  outcome: Pick<
    NightOutcome,
    'round' | 'killedPlayerIds' | 'savedCount' | 'sniperKilledId' | 'sniperRegretId' | 'chaosEvent'
  > | null
): DawnHeadlineInfo {
  const round = outcome?.round ?? 1;
  const issueLabel = `أخبار المدينة — العدد ${String(round).padStart(2, '0')}`;

  if (!outcome) {
    return {
      issueLabel,
      headline: 'بزغ الفجر على شوارع المدينة',
      subheadline: 'التفاصيل تتكشف تباعاً مع شروق الشمس',
      tone: 'peace',
    };
  }

  const kills = outcome.killedPlayerIds.length;

  if (kills === 0 && outcome.savedCount > 0) {
    return {
      issueLabel,
      headline: 'محاولة اغتيال فاشلة تحت جنح الظلام!',
      subheadline: 'أفشلت يدٌ خفية مخطط الليل ونجا الجميع حتى الصباح',
      tone: 'saved',
    };
  }

  if (kills === 0) {
    return {
      issueLabel,
      headline:
        outcome.chaosEvent?.id === 'quiet_night'
          ? 'هدنة غامضة تُخيّم على المدينة'
          : 'ليلة هادئة بشكل مريب... لم يسقط أحد تحت جنح الظلام!',
      subheadline: 'مرّت الليلة دون أي إقصاء — هل هي حماية الطبيب أم خطة تمويه؟',
      tone: 'peace',
    };
  }

  if (outcome.sniperRegretId) {
    return {
      issueLabel,
      headline: 'رصاصة طائشة في العتمة تُسقط ضحيتين!',
      subheadline: 'خطأ قاتل من قنّاص المدينة يقلب موازين الصباح',
      tone: 'danger',
    };
  }

  if (outcome.sniperKilledId && kills === 1) {
    return {
      issueLabel,
      headline: 'طلقة قنّاص حاسمة تدوّي في الظلام!',
      subheadline: 'سقوط هدفٍ واحد برصاصة دقيقة قبل بزوغ الفجر',
      tone: 'danger',
    };
  }

  if (kills >= 2) {
    return {
      issueLabel,
      headline: 'ليلة دامية تهزّ أرجاء المدينة!',
      subheadline: `فقدت المدينة ${kills} لاعبين في ليلة واحدة حافلة بالمفاجآت`,
      tone: 'danger',
    };
  }

  return {
    issueLabel,
    headline: 'سقوط ضحية غامضة قبل بزوغ الفجر',
    subheadline: 'الظلال تحركت ليلاً وتركت خلفها لغزاً جديداً للنقاش',
    tone: 'danger',
  };
}

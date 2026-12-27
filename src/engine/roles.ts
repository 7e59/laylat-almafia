import type { RoleDefinition, RoleId, SpecialRoleId } from './types';

export const ROLES: Record<RoleId, RoleDefinition> = {
  citizen: {
    id: 'citizen',
    name: 'مواطن',
    team: 'citizens',
    teamLabel: 'فريق المواطنين',
    shortDesc: 'يكتشف المافيا بالنقاش والتصويت',
    fullDesc:
      'أنت من أهل المدينة. لا تملك قدرة ليلية، لكن صوتك وملاحظتك خلال النقاش هما السبيل لكشف أفراد المافيا وإقصائهم.',
    isSpecial: false,
    hasNightAction: false,
  },
  mafia: {
    id: 'mafia',
    name: 'مافيا',
    team: 'mafia',
    teamLabel: 'فريق المافيا',
    shortDesc: 'يختار ضحية كل ليلة مع فريقه',
    fullDesc:
      'أنت أحد أفراد المافيا. تعرف بقية أعضاء فريقك وتتعاون معهم كل ليلة لاختيار ضحية وتضليل المواطنين في النهار.',
    isSpecial: false,
    hasNightAction: true,
    nightPrompt: 'اختر اللاعب الذي تريد استهدافه هذه الليلة',
  },
  doctor: {
    id: 'doctor',
    name: 'الطبيب',
    team: 'citizens',
    teamLabel: 'فريق المواطنين',
    shortDesc: 'يحمي لاعباً واحداً كل ليلة',
    fullDesc:
      'في كل ليلة تختار لاعباً واحداً لحمايته من محاولة القتل. إذا استهدفته المافيا في الليلة نفسها ينجو من الإقصاء.',
    isSpecial: true,
    hasNightAction: true,
    nightPrompt: 'اختر اللاعب الذي تريد حمايته هذه الليلة',
  },
  detective: {
    id: 'detective',
    name: 'المحقق',
    team: 'citizens',
    teamLabel: 'فريق المواطنين',
    shortDesc: 'يفحص هوية لاعب كل ليلة',
    fullDesc:
      'في كل ليلة تفحص لاعباً واحداً لمعرفة إن كان ينتمي إلى المافيا أم بريئاً. انتبه: العراب يظهر لك بريئاً.',
    isSpecial: true,
    hasNightAction: true,
    nightPrompt: 'اختر اللاعب الذي تريد التحقيق في هويته',
  },
  bodyguard: {
    id: 'bodyguard',
    name: 'الحارس',
    team: 'citizens',
    teamLabel: 'فريق المواطنين',
    shortDesc: 'يحمي لاعباً ويموت بدلاً عنه',
    fullDesc:
      'في كل ليلة تختار لاعباً لحراسته. إذا هاجمته المافيا ينجو ذلك اللاعب وتُقصى أنت بدلاً عنه.',
    isSpecial: true,
    hasNightAction: true,
    nightPrompt: 'اختر اللاعب الذي تريد حراسته هذه الليلة',
  },
  hunter: {
    id: 'hunter',
    name: 'الصياد',
    team: 'citizens',
    teamLabel: 'فريق المواطنين',
    shortDesc: 'ينتقم عند إقصائه بالتصويت',
    fullDesc:
      'تشارك في النقاش كالمواطنين، وإذا أُقصيت بالتصويت النهاري تملك طلقة أخيرة تختار بها لاعباً يُقصى معك فوراً.',
    isSpecial: true,
    hasNightAction: false,
  },
  godfather: {
    id: 'godfather',
    name: 'العراب',
    team: 'mafia',
    teamLabel: 'فريق المافيا',
    shortDesc: 'قائد المافيا ويخدع المحقق',
    fullDesc:
      'أنت قائد المافيا وتشارك فريقك في اختيار الضحايا ليلاً. إذا فحصك المحقق تظهر له نتيجة الفحص أنك بريء.',
    isSpecial: true,
    hasNightAction: true,
    nightPrompt: 'اختر اللاعب الذي تريد استهدافه هذه الليلة',
  },
  spy: {
    id: 'spy',
    name: 'الجاسوس',
    team: 'mafia',
    teamLabel: 'فريق المافيا',
    shortDesc: 'يقتل أو يتجسس كل ليلة',
    fullDesc:
      'أنت من فريق المافيا. في كل ليلة يمكنك إما المشاركة في القتل أو التجسس على لاعب لكشف دوره الحقيقي، ولا يمكنك الجمع بينهما في الليلة نفسها.',
    isSpecial: true,
    hasNightAction: true,
    nightPrompt: 'اختر قدرتك لهذه الليلة: القتل أو التجسس',
  },
  jester: {
    id: 'jester',
    name: 'المهرج',
    team: 'neutral',
    teamLabel: 'دور منفرد',
    shortDesc: 'يفوز إذا أُقصي بالتصويت',
    fullDesc:
      'لا تنتمي إلى المواطنين ولا إلى المافيا. هدفك الوحيد هو إقناع اللاعبين بإقصائك في التصويت النهاري لتفوز وحدك فوراً.',
    isSpecial: true,
    hasNightAction: false,
  },
  gambler: {
    id: 'gambler',
    name: 'المراهن',
    team: 'neutral',
    teamLabel: 'دور منفرد',
    shortDesc: 'يراهن على إقصاء لاعب بالتصويت',
    fullDesc:
      'في الليلة الأولى تختار لاعباً تراهن على إقصائه بالتصويت النهاري. إذا أُقصي ذلك اللاعب بالتصويت وأنت على قيد الحياة تفوز وحدك فوراً.',
    isSpecial: true,
    hasNightAction: true,
    nightPrompt: 'اختر اللاعب الذي تراهن على إقصائه بالتصويت',
  },
};

export const SPECIAL_ROLE_ORDER: SpecialRoleId[] = [
  'doctor',
  'detective',
  'bodyguard',
  'godfather',
  'spy',
  'hunter',
  'jester',
  'gambler',
];

export const ALL_ROLE_ORDER: RoleId[] = [
  'citizen',
  'mafia',
  ...SPECIAL_ROLE_ORDER,
];

export function isMafiaTeam(role: RoleId): boolean {
  return ROLES[role].team === 'mafia';
}

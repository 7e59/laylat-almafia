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
    moderatorScript: 'تغمض المدينة عينيها. يستيقظ أفراد المافيا ويشيرون بصمت إلى ضحيتهم لهذه الليلة.',
  },
  doctor: {
    id: 'doctor',
    name: 'الطبيب',
    team: 'citizens',
    teamLabel: 'فريق المواطنين',
    shortDesc: 'يحمي لاعباً واحداً كل ليلة',
    fullDesc:
      'في كل ليلة تختار لاعباً واحداً لحمايته من محاولة القتل. إذا استهدفته المافيا أو القاتل المتسلسل في الليلة نفسها ينجو من الإقصاء.',
    isSpecial: true,
    hasNightAction: true,
    nightPrompt: 'اختر اللاعب الذي تريد حمايته هذه الليلة',
    moderatorScript: 'يستيقظ الطبيب الآن ويشير إلى اللاعب الذي يريد حمايته هذه الليلة.',
  },
  detective: {
    id: 'detective',
    name: 'المحقق',
    team: 'citizens',
    teamLabel: 'فريق المواطنين',
    shortDesc: 'يفحص هوية لاعب كل ليلة',
    fullDesc:
      'في كل ليلة تفحص لاعباً واحداً لمعرفة إن كان خطراً (مافيا أو قاتلاً متسلسلاً) أم بريئاً. انتبه: العراب يظهر لك بريئاً.',
    isSpecial: true,
    hasNightAction: true,
    nightPrompt: 'اختر اللاعب الذي تريد التحقيق في هويته',
    moderatorScript: 'يستيقظ المحقق ويشير إلى لاعب للتحقيق في هويته، ثم يخبره الراوي بالإشارة إن كان خطراً أم بريئاً.',
  },
  bodyguard: {
    id: 'bodyguard',
    name: 'الحارس',
    team: 'citizens',
    teamLabel: 'فريق المواطنين',
    shortDesc: 'يحمي لاعباً ويموت بدلاً عنه',
    fullDesc:
      'في كل ليلة تختار لاعباً لحراسته. إذا تعرّض للهجوم ليلاً ينجو ذلك اللاعب وتُقصى أنت بدلاً عنه.',
    isSpecial: true,
    hasNightAction: true,
    nightPrompt: 'اختر اللاعب الذي تريد حراسته هذه الليلة',
    moderatorScript: 'يستيقظ الحارس ويشير إلى اللاعب الذي سيحرسه هذه الليلة.',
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
  mayor: {
    id: 'mayor',
    name: 'العمدة',
    team: 'citizens',
    teamLabel: 'فريق المواطنين',
    shortDesc: 'صوته في النهار يُحسب بصوتين',
    fullDesc:
      'أنت عمدة المدينة. لا تملك قدرة ليلية، لكن صوتك في التصويت النهاري السري يساوي صوتين لترجيح كفة المواطنين.',
    isSpecial: true,
    hasNightAction: false,
  },
  lovers: {
    id: 'lovers',
    name: 'العفويين',
    team: 'citizens',
    teamLabel: 'فريق المواطنين',
    shortDesc: 'يربط لاعبين ويخرجان معاً',
    fullDesc:
      'أنت مرتبط بشريكك في الجلسة وتعرف اسمه. إذا أُقصي أحدكما ليلاً أو نهاراً يخرج الآخر معه فوراً. يتطلب هذا الدور مقعدين.',
    isSpecial: true,
    hasNightAction: false,
    seatsRequired: 2,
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
    moderatorScript: 'يشارك العراب مع المافيا في اختيار الضحية، ويظهر بريئاً إذا فحصه المحقق.',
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
    moderatorScript: 'يستيقظ الجاسوس ليختار إما المشاركة في القتل أو التجسس على لاعب لمعرفة دوره الحقيقي.',
  },
  silencer: {
    id: 'silencer',
    name: 'المُعطّل',
    team: 'mafia',
    teamLabel: 'فريق المافيا',
    shortDesc: 'يعطّل قدرة لاعب واحد ليلاً',
    fullDesc:
      'أنت من فريق المافيا. في كل ليلة تختار لاعباً لتعطيل قدرته الليلية (مثل حماية الطبيب أو حراسة الحارس أو فحص المحقق) في تلك الليلة.',
    isSpecial: true,
    hasNightAction: true,
    nightPrompt: 'اختر اللاعب الذي تريد تعطيل قدرته هذه الليلة',
    moderatorScript: 'يستيقظ المُعطّل ويشير إلى اللاعب الذي يريد تعطيل قدرته الليلية هذه الليلة.',
  },
  muter: {
    id: 'muter',
    name: 'المُخرِس',
    team: 'mafia',
    teamLabel: 'فريق المافيا',
    shortDesc: 'يمنع لاعباً من الكلام في النهار',
    fullDesc:
      'أنت من فريق المافيا. في كل ليلة تختار لاعباً يُمنع من الكلام طوال نقاش النهار التالي (يؤشّر بيده فقط)، ولا يمكنك إخراس نفس اللاعب ليلتين متتاليتين.',
    isSpecial: true,
    hasNightAction: true,
    nightPrompt: 'اختر اللاعب الذي ستمنعه من الكلام في النهار التالي',
    moderatorScript: 'يستيقظ المُخرِس ويشير إلى اللاعب الذي سيُمنع من الكلام طوال نقاش النهار التالي.',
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
    moderatorScript: 'في الليلة الأولى فقط، يستيقظ المراهن ويشير إلى اللاعب الذي يراهن على إقصائه بالتصويت.',
  },
  serial_killer: {
    id: 'serial_killer',
    name: 'القاتل المتسلسل',
    team: 'neutral',
    teamLabel: 'طرف ثالث منفرد',
    shortDesc: 'يقتل لاعباً كل ليلة ويفوز وحده',
    fullDesc:
      'أنت طرف ثالث ضد المافيا والمواطنين معاً. تختار ضحية كل ليلة، وتظهر للمحقق كخطر، وتفوز وحدك إذا بقيت حياً مع لاعب واحد فقط أو كنت الناجي الأخير.',
    isSpecial: true,
    hasNightAction: true,
    minPlayers: 6,
    nightPrompt: 'اختر ضحيتك لهذه الليلة',
    moderatorScript: 'يستيقظ القاتل المتسلسل وحده ويشير إلى ضحيته لهذه الليلة.',
  },
};

export const SPECIAL_ROLE_ORDER: SpecialRoleId[] = [
  'doctor',
  'detective',
  'bodyguard',
  'hunter',
  'mayor',
  'lovers',
  'godfather',
  'spy',
  'silencer',
  'muter',
  'jester',
  'gambler',
  'serial_killer',
];

export const ALL_ROLE_ORDER: RoleId[] = [
  'citizen',
  'mafia',
  ...SPECIAL_ROLE_ORDER,
];

export function isMafiaTeam(role: RoleId): boolean {
  return ROLES[role].team === 'mafia';
}

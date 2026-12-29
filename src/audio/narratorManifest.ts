export type NarratorClipId =
  | 'night_start'
  | 'city_sleep'
  | 'mafia_wake'
  | 'mafia_sleep'
  | 'godfather_wake'
  | 'godfather_sleep'
  | 'silencer_wake'
  | 'silencer_sleep'
  | 'muter_wake'
  | 'muter_sleep'
  | 'spy_wake'
  | 'spy_sleep'
  | 'serial_killer_wake'
  | 'serial_killer_sleep'
  | 'sniper_wake'
  | 'sniper_sleep'
  | 'doctor_wake'
  | 'doctor_sleep'
  | 'bodyguard_wake'
  | 'bodyguard_sleep'
  | 'detective_wake'
  | 'detective_sleep'
  | 'gambler_wake'
  | 'gambler_sleep'
  | 'lovers_wake'
  | 'lovers_sleep'
  | 'morning_wake'
  | 'morning_muted'
  | 'discussion_start'
  | 'voting_start'
  | 'game_over';

export interface NarratorManifestEntry {
  id: NarratorClipId;
  /** Primary studio MP3 path under public/ */
  file: string;
  /** Optional legacy fallback MP3 path under public/audio/gulf/ */
  legacyFile?: string;
  /** Fully vocalized (Tashkeel) dramatic Arabic script for studio TTS */
  scriptTashkeel: string;
}

export const NARRATOR_MANIFEST: Record<NarratorClipId, NarratorManifestEntry> = {
  night_start: {
    id: 'night_start',
    file: 'audio/narrator/night_start.mp3',
    legacyFile: 'audio/gulf/night_start.mp3',
    scriptTashkeel: 'حَلَّ اللَّيْلُ عَلَى المَدِينَةِ... أَغْمِضُوا أَعْيُنَكُمْ جَمِيعاً... وَلَا يَتَحَرَّكْ أَحَدٌ.',
  },
  city_sleep: {
    id: 'city_sleep',
    file: 'audio/narrator/city_sleep.mp3',
    legacyFile: 'audio/gulf/night_start.mp3',
    scriptTashkeel: 'تَغْرَقُ المَدِينَةُ فِي صَمْتٍ عَمِيقٍ... وَالظِّلَالُ تَبْدَأُ بِالتَّحَرُّكِ.',
  },
  mafia_wake: {
    id: 'mafia_wake',
    file: 'audio/narrator/mafia_wake.mp3',
    legacyFile: 'audio/gulf/mafia_wake.mp3',
    scriptTashkeel: 'أَفْرَادُ المَافْيَا... افْتَحُوا أَعْيُنَكُمْ بِهُدُوءٍ... وَاخْتَارُوا ضَحِيَّتَكُمْ لِهَذِهِ اللَّيْلَةِ.',
  },
  mafia_sleep: {
    id: 'mafia_sleep',
    file: 'audio/narrator/mafia_sleep.mp3',
    legacyFile: 'audio/gulf/mafia_sleep.mp3',
    scriptTashkeel: 'أَفْرَادُ المَافْيَا... عُودُوا إِلَى الظِّلِّ... وَأَغْمِضُوا أَعْيُنَكُمْ.',
  },
  godfather_wake: {
    id: 'godfather_wake',
    file: 'audio/narrator/godfather_wake.mp3',
    legacyFile: 'audio/gulf/mafia_wake.mp3',
    scriptTashkeel: 'العَرَّابُ... افْتَحْ عَيْنَيْكَ فِي صَمْتٍ... وَحَدِّدْ قَرَارَكَ الأَخِيرَ.',
  },
  godfather_sleep: {
    id: 'godfather_sleep',
    file: 'audio/narrator/godfather_sleep.mp3',
    legacyFile: 'audio/gulf/mafia_sleep.mp3',
    scriptTashkeel: 'العَرَّابُ... أَغْمِضْ عَيْنَيْكَ.',
  },
  silencer_wake: {
    id: 'silencer_wake',
    file: 'audio/narrator/silencer_wake.mp3',
    legacyFile: 'audio/gulf/silencer_wake.mp3',
    scriptTashkeel: 'المُعَطِّلُ... افْتَحْ عَيْنَيْكَ... وَأَوْقِفْ قُدْرَةَ مَنْ تَشَاءُ هَذِهِ اللَّيْلَةَ.',
  },
  silencer_sleep: {
    id: 'silencer_sleep',
    file: 'audio/narrator/silencer_sleep.mp3',
    legacyFile: 'audio/gulf/silencer_sleep.mp3',
    scriptTashkeel: 'المُعَطِّلُ... أَغْمِضْ عَيْنَيْكَ.',
  },
  muter_wake: {
    id: 'muter_wake',
    file: 'audio/narrator/muter_wake.mp3',
    legacyFile: 'audio/gulf/muter_wake.mp3',
    scriptTashkeel: 'المُخْرِسُ... افْتَحْ عَيْنَيْكَ... مَنْ سَتَمْنَعُهُ مِنَ الكَلَامِ طَوَالَ النَّهَارِ القَادِمِ؟',
  },
  muter_sleep: {
    id: 'muter_sleep',
    file: 'audio/narrator/muter_sleep.mp3',
    legacyFile: 'audio/gulf/muter_sleep.mp3',
    scriptTashkeel: 'المُخْرِسُ... أَغْمِضْ عَيْنَيْكَ.',
  },
  spy_wake: {
    id: 'spy_wake',
    file: 'audio/narrator/spy_wake.mp3',
    legacyFile: 'audio/gulf/spy_wake.mp3',
    scriptTashkeel: 'الجَاسُوسُ... افْتَحْ عَيْنَيْكَ... هَلْ تَخْتَارُ القَتْلَ... أَمِ التَّجَسُّسَ وَكَشْفَ الأَسْرَارِ؟',
  },
  spy_sleep: {
    id: 'spy_sleep',
    file: 'audio/narrator/spy_sleep.mp3',
    legacyFile: 'audio/gulf/spy_sleep.mp3',
    scriptTashkeel: 'الجَاسُوسُ... احْتَفِظْ بِالسِّرِّ... وَأَغْمِضْ عَيْنَيْكَ.',
  },
  serial_killer_wake: {
    id: 'serial_killer_wake',
    file: 'audio/narrator/serial_killer_wake.mp3',
    legacyFile: 'audio/gulf/serial_killer_wake.mp3',
    scriptTashkeel: 'القَاتِلُ المُتَسَلْسِلُ... افْتَحْ عَيْنَيْكَ... وَاخْتَرْ ضَحِيَّتَكَ وَحْدَكَ فِي الظَّلَامِ.',
  },
  serial_killer_sleep: {
    id: 'serial_killer_sleep',
    file: 'audio/narrator/serial_killer_sleep.mp3',
    legacyFile: 'audio/gulf/serial_killer_sleep.mp3',
    scriptTashkeel: 'القَاتِلُ المُتَسَلْسِلُ... اخْتَفِ فِي الظَّلَامِ... وَأَغْمِضْ عَيْنَيْكَ.',
  },
  sniper_wake: {
    id: 'sniper_wake',
    file: 'audio/narrator/sniper_wake.mp3',
    scriptTashkeel: 'القَنَّاصُ... افْتَحْ عَيْنَيْكَ... هَلْ سَتُطْلِقُ رَصَاصَتَكَ الوَحِيدَةَ هَذِهِ اللَّيْلَةَ؟',
  },
  sniper_sleep: {
    id: 'sniper_sleep',
    file: 'audio/narrator/sniper_sleep.mp3',
    scriptTashkeel: 'القَنَّاصُ... أَغْمِضْ عَيْنَيْكَ.',
  },
  doctor_wake: {
    id: 'doctor_wake',
    file: 'audio/narrator/doctor_wake.mp3',
    legacyFile: 'audio/gulf/doctor_wake.mp3',
    scriptTashkeel: 'الطَّبِيبُ... افْتَحْ عَيْنَيْكَ... مَنْ سَتَمُدُّ لَهُ يَدَ الحِمَايَةِ هَذِهِ اللَّيْلَةَ؟',
  },
  doctor_sleep: {
    id: 'doctor_sleep',
    file: 'audio/narrator/doctor_sleep.mp3',
    legacyFile: 'audio/gulf/doctor_sleep.mp3',
    scriptTashkeel: 'الطَّبِيبُ... أَغْمِضْ عَيْنَيْكَ.',
  },
  bodyguard_wake: {
    id: 'bodyguard_wake',
    file: 'audio/narrator/bodyguard_wake.mp3',
    legacyFile: 'audio/gulf/bodyguard_wake.mp3',
    scriptTashkeel: 'الحَارِسُ... افْتَحْ عَيْنَيْكَ... وَاخْتَرِ اللَّاعِبَ الَّذِي سَتَحْمِيهِ بِحَيَاتِكَ.',
  },
  bodyguard_sleep: {
    id: 'bodyguard_sleep',
    file: 'audio/narrator/bodyguard_sleep.mp3',
    legacyFile: 'audio/gulf/bodyguard_sleep.mp3',
    scriptTashkeel: 'الحَارِسُ... أَغْمِضْ عَيْنَيْكَ.',
  },
  detective_wake: {
    id: 'detective_wake',
    file: 'audio/narrator/detective_wake.mp3',
    legacyFile: 'audio/gulf/detective_wake.mp3',
    scriptTashkeel: 'المُحَقِّقُ... افْتَحْ عَيْنَيْكَ... مَنْ تَشُكُّ فِي أَمْرِهِ هَذِهِ اللَّيْلَةَ؟',
  },
  detective_sleep: {
    id: 'detective_sleep',
    file: 'audio/narrator/detective_sleep.mp3',
    legacyFile: 'audio/gulf/detective_sleep.mp3',
    scriptTashkeel: 'المُحَقِّقُ... أَغْمِضْ عَيْنَيْكَ.',
  },
  gambler_wake: {
    id: 'gambler_wake',
    file: 'audio/narrator/gambler_wake.mp3',
    legacyFile: 'audio/gulf/gambler_wake.mp3',
    scriptTashkeel: 'المُرَاهِنُ... افْتَحْ عَيْنَيْكَ... وَاخْتَرْ رِهَانَكَ السِّرِّيَّ لِهَذِهِ الجَوْلَةِ.',
  },
  gambler_sleep: {
    id: 'gambler_sleep',
    file: 'audio/narrator/gambler_sleep.mp3',
    legacyFile: 'audio/gulf/gambler_sleep.mp3',
    scriptTashkeel: 'المُرَاهِنُ... أَغْمِضْ عَيْنَيْكَ.',
  },
  lovers_wake: {
    id: 'lovers_wake',
    file: 'audio/narrator/lovers_wake.mp3',
    scriptTashkeel: 'العَفْوِيُّونَ... افْتَحُوا أَعْيُنَكُمْ لِلَحْظَةٍ... مَصِيرُكُمَا مُرْتَبِطٌ حَتَّى النِّهَايَةِ.',
  },
  lovers_sleep: {
    id: 'lovers_sleep',
    file: 'audio/narrator/lovers_sleep.mp3',
    scriptTashkeel: 'العَفْوِيُّونَ... أَغْمِضُوا أَعْيُنَكُمْ.',
  },
  morning_wake: {
    id: 'morning_wake',
    file: 'audio/narrator/morning_wake.mp3',
    legacyFile: 'audio/gulf/morning_wake.mp3',
    scriptTashkeel: 'بَزَغَ الفَجْرُ... افْتَحُوا أَعْيُنَكُمْ جَمِيعاً... وَلْنَرَ مَنْ نَجَا مِنْ هَذِهِ اللَّيْلَةِ.',
  },
  morning_muted: {
    id: 'morning_muted',
    file: 'audio/narrator/morning_muted.mp3',
    legacyFile: 'audio/gulf/morning_muted.mp3',
    scriptTashkeel: 'تَنْبِيهٌ... هُنَاكَ لَاعِبٌ مُخْرَسٌ هَذَا النَّهَارَ... لَا يَحِقُّ لَهُ الكَلَامُ.',
  },
  discussion_start: {
    id: 'discussion_start',
    file: 'audio/narrator/discussion_start.mp3',
    scriptTashkeel: 'يَبْدَأُ النِّقَاشُ الآنَ... ابْحَثُوا عَنِ التَّنَاقُضِ... وَاحْذَرُوا الخِدَاعَ.',
  },
  voting_start: {
    id: 'voting_start',
    file: 'audio/narrator/voting_start.mp3',
    scriptTashkeel: 'حَانَ وَقْتُ التَّصْوِيتِ... اخْتَارُوا المَشْبُوهَ... فَقَرَارُكُمْ قَدْ يَحْسِمُ المَصِيرَ.',
  },
  game_over: {
    id: 'game_over',
    file: 'audio/narrator/game_over.mp3',
    scriptTashkeel: 'انْتَهَتِ اللَّيْلَةُ... وَانْكَشَفَتْ كُلُّ الأَقْنِعَةِ أَخِيراً.',
  },
};

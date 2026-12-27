import type { Player, RoundLog, WinnerInfo } from './types';

export interface GameAward {
  title: string;
  playerName: string;
  detail: string;
}

export function computeRoundAwards(
  players: Player[],
  winner: WinnerInfo,
  history: RoundLog[]
): GameAward[] {
  const awards: GameAward[] = [];
  const allEvents = history.flatMap((h) => h.events);

  // 1. Golden Savior (Doctor saved someone)
  const doctor = players.find((p) => p.role === 'doctor');
  if (doctor && allEvents.some((e) => e.includes('الطبيب أنقذه'))) {
    awards.push({
      title: 'المنقذ الذهبي',
      playerName: doctor.name,
      detail: 'أنقذ ضحية من قبضة المافيا في الوقت المناسب',
    });
  }

  // 2. Heroic Sacrifice (Bodyguard died protecting)
  const sacrificedBg = players.find(
    (p) => p.eliminatedReason === 'bodyguard_sacrifice'
  );
  if (sacrificedBg) {
    awards.push({
      title: 'البطل المضحّي',
      playerName: sacrificedBg.name,
      detail: 'فدى زميله بنفسه أثناء الهجوم الليلي',
    });
  }

  // 3. Mastermind (Undetected Mafia/Jester/Gambler winner)
  const mastermind = players.find(
    (p) =>
      winner.winnerPlayerIds.includes(p.id) &&
      (winner.type === 'jester' ||
        winner.type === 'gambler' ||
        (winner.type === 'mafia' && p.alive))
  );
  if (mastermind) {
    awards.push({
      title: 'الداهية',
      playerName: mastermind.name,
      detail:
        winner.type === 'jester'
          ? 'خدع الجميع وأقنعهم بإقصائه ليفوز وحده'
          : winner.type === 'gambler'
          ? 'قرأ الطاولة بدقة وكسب الرهان'
          : 'أدار الخداع بنجاح حتى حسمت المافيا الجولة',
    });
  }

  // 4. First Victim
  const firstOut = players.find(
    (p) => !p.alive && p.eliminatedRound === 1
  );
  if (firstOut) {
    awards.push({
      title: 'الضحية الأولى',
      playerName: firstOut.name,
      detail: 'غادر الجولة مبكراً منذ الليلة أو النهار الأول',
    });
  }

  return awards.slice(0, 4);
}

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
      detail: 'أنقذ ضحية في اللحظة الحاسمة',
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

  // 3. Mastermind (Undetected Mafia / Serial Killer / Jester / Gambler winner)
  const mastermind = players.find(
    (p) =>
      winner.winnerPlayerIds.includes(p.id) &&
      (winner.type === 'jester' ||
        winner.type === 'gambler' ||
        winner.type === 'serial_killer' ||
        (winner.type === 'mafia' && p.alive))
  );
  if (mastermind) {
    awards.push({
      title: 'الداهية',
      playerName: mastermind.name,
      detail:
        winner.type === 'serial_killer'
          ? 'تغلّب على المافيا والمواطنين معاً وفاز وحده'
          : winner.type === 'jester'
          ? 'خدع الجميع وأقنعهم بإقصائه ليفوز وحده'
          : winner.type === 'gambler'
          ? 'قرأ الطاولة بدقة وكسب الرهان'
          : 'أدار الخداع بنجاح حتى حسمت المافيا الجولة',
    });
  }

  // 4. Last Survivor (alive winner if not already listed as mastermind)
  const survivor = players.find(
    (p) =>
      p.alive &&
      winner.winnerPlayerIds.includes(p.id) &&
      p.id !== mastermind?.id
  );
  if (survivor) {
    awards.push({
      title: 'الناجي الأخير',
      playerName: survivor.name,
      detail: 'صمد على قيد الحياة حتى لحظة الفوز',
    });
  }

  // 5. First Victim
  const firstOut = players.find(
    (p) => !p.alive && p.eliminatedRound === 1
  );
  if (firstOut) {
    awards.push({
      title: 'الضحية الأولى',
      playerName: firstOut.name,
      detail: 'غادر الجولة مبكراً منذ الجولة الأولى',
    });
  }

  return awards.slice(0, 4);
}

import { isMafiaTeam, ROLES } from '../engine/roles';
import type { Player, WinnerInfo } from '../engine/types';

export interface SessionPlayerStat {
  name: string;
  avatarId?: string;
  gamesPlayed: number;
  wins: number;
  mafiaWins: number;
  survivals: number;
  unjustEliminations: number;
  accurateGuesses: number;
}

export interface SessionLeaderboardState {
  roundsCompleted: number;
  players: Record<string, SessionPlayerStat>;
}

export interface SessionHonorHighlight {
  title: string;
  playerName: string;
  avatarId?: string;
  valueLabel: string;
}

export function createEmptySessionLeaderboard(): SessionLeaderboardState {
  return {
    roundsCompleted: 0,
    players: {},
  };
}

/**
 * Accumulates end-of-round stats into the active room session leaderboard.
 */
export function recordRoundInSessionLeaderboard(
  current: SessionLeaderboardState,
  params: {
    players: Player[];
    winner: WinnerInfo;
    accurateGuessCounts?: Record<string, number>;
  }
): SessionLeaderboardState {
  const { players, winner, accurateGuessCounts = {} } = params;
  const nextPlayers: Record<string, SessionPlayerStat> = { ...current.players };

  for (const p of players) {
    const key = p.name.trim() || p.id;
    const prev = nextPlayers[key] ?? {
      name: p.name,
      avatarId: p.avatarId,
      gamesPlayed: 0,
      wins: 0,
      mafiaWins: 0,
      survivals: 0,
      unjustEliminations: 0,
      accurateGuesses: 0,
    };

    const won = winner.winnerPlayerIds.includes(p.id);
    const wonAsMafia = won && isMafiaTeam(p.role);
    const unjustlyVotedOut =
      !p.alive &&
      p.eliminatedReason === 'day_vote' &&
      ROLES[p.role].team === 'citizens';

    nextPlayers[key] = {
      name: p.name,
      avatarId: p.avatarId ?? prev.avatarId,
      gamesPlayed: prev.gamesPlayed + 1,
      wins: prev.wins + (won ? 1 : 0),
      mafiaWins: prev.mafiaWins + (wonAsMafia ? 1 : 0),
      survivals: prev.survivals + (p.alive ? 1 : 0),
      unjustEliminations: prev.unjustEliminations + (unjustlyVotedOut ? 1 : 0),
      accurateGuesses: prev.accurateGuesses + (accurateGuessCounts[p.id] ?? 0),
    };
  }

  return {
    roundsCompleted: current.roundsCompleted + 1,
    players: nextPlayers,
  };
}

export function computeSessionHighlights(
  board: SessionLeaderboardState
): SessionHonorHighlight[] {
  const list = Object.values(board.players);
  if (list.length === 0 || board.roundsCompleted < 1) return [];

  const highlights: SessionHonorHighlight[] = [];

  const topWinner = [...list].sort((a, b) => b.wins - a.wins)[0];
  if (topWinner && topWinner.wins > 0) {
    highlights.push({
      title: 'الأكثر فوزاً',
      playerName: topWinner.name,
      avatarId: topWinner.avatarId,
      valueLabel: `${topWinner.wins} انتصارات`,
    });
  }

  const topGuesser = [...list].sort((a, b) => b.accurateGuesses - a.accurateGuesses)[0];
  if (topGuesser && topGuesser.accurateGuesses > 0) {
    highlights.push({
      title: 'أدق مخمّن',
      playerName: topGuesser.name,
      avatarId: topGuesser.avatarId,
      valueLabel: `${topGuesser.accurateGuesses} تخمينات صائبة`,
    });
  }

  const topMafia = [...list].sort((a, b) => b.mafiaWins - a.mafiaWins)[0];
  if (topMafia && topMafia.mafiaWins > 0) {
    highlights.push({
      title: 'أنجح مافيا',
      playerName: topMafia.name,
      avatarId: topMafia.avatarId,
      valueLabel: `${topMafia.mafiaWins} انتصارات مافيا`,
    });
  }

  const topUnjust = [...list].sort((a, b) => b.unjustEliminations - a.unjustEliminations)[0];
  if (topUnjust && topUnjust.unjustEliminations > 0) {
    highlights.push({
      title: 'أكثر من أُعدم ظلماً',
      playerName: topUnjust.name,
      avatarId: topUnjust.avatarId,
      valueLabel: `${topUnjust.unjustEliminations} مرات`,
    });
  }

  const topSurvivor = [...list].sort((a, b) => b.survivals - a.survivals)[0];
  if (topSurvivor && topSurvivor.survivals > 0) {
    highlights.push({
      title: 'الأكثر نجاةً',
      playerName: topSurvivor.name,
      avatarId: topSurvivor.avatarId,
      valueLabel: `نجا في ${topSurvivor.survivals} جولات`,
    });
  }

  return highlights;
}

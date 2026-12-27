export type TeamId = 'citizens' | 'mafia' | 'neutral';

export type RoleId =
  | 'citizen'
  | 'mafia'
  | 'doctor'
  | 'detective'
  | 'bodyguard'
  | 'hunter'
  | 'godfather'
  | 'spy'
  | 'jester'
  | 'gambler';

export type SpecialRoleId = Exclude<RoleId, 'citizen' | 'mafia'>;

export interface RoleDefinition {
  id: RoleId;
  name: string;
  team: TeamId;
  teamLabel: string;
  shortDesc: string;
  fullDesc: string;
  isSpecial: boolean;
  hasNightAction: boolean;
  nightPrompt?: string;
}

export interface GameSettings {
  playerCount: number;
  mafiaCount: number;
  killsPerNight: 1 | 2;
  specialRoles: Record<SpecialRoleId, boolean>;
  revealEliminatedRole: boolean;
  showVotes: boolean;
  discussionSeconds: number; // 0 = without timer
}

export interface Player {
  id: string;
  seatNumber: number;
  name: string;
  role: RoleId;
  alive: boolean;
  eliminatedRound?: number;
  eliminatedReason?: 'night_kill' | 'bodyguard_sacrifice' | 'day_vote' | 'hunter_revenge';
  gamblerTargetId?: string;
}

export type SpyNightChoice = 'kill' | 'spy';

export interface NightActionState {
  mafiaTargets: string[]; // up to killsPerNight unique alive non-mafia player ids
  spyChoice?: SpyNightChoice;
  spyTargetId?: string;
  doctorTargetId?: string;
  bodyguardTargetId?: string;
  detectiveTargetId?: string;
}

export interface NightOutcome {
  round: number;
  killedPlayerIds: string[];
  sacrificedBodyguardId?: string;
  savedCount: number;
  summaryLines: string[];
}

export interface VoteRecord {
  voterId: string;
  targetId: string | null; // null = skip vote
}

export interface DayVoteOutcome {
  round: number;
  votes: VoteRecord[];
  tally: Record<string, number>;
  skipCount: number;
  eliminatedPlayerId: string | null;
  wasTie: boolean;
  hunterRevengePending: boolean;
}

export interface RoundLog {
  round: number;
  nightKilledIds: string[];
  sacrificedBodyguardId?: string;
  dayEliminatedId: string | null;
  hunterRevengeTargetId?: string;
}

export interface WinnerInfo {
  type: 'citizens' | 'mafia' | 'jester' | 'gambler';
  title: string;
  reason: string;
  winnerPlayerIds: string[];
}

export type GamePhase =
  | 'home'
  | 'setup'
  | 'players'
  | 'seating'
  | 'role_reveal'
  | 'night'
  | 'night_result'
  | 'discussion'
  | 'voting'
  | 'vote_result'
  | 'hunter_revenge'
  | 'game_over';

export interface GameState {
  phase: GamePhase;
  round: number;
  settings: GameSettings;
  players: Player[];
  currentTurnIndex: number; // index into alive players or all players during reveal
  nightActions: NightActionState;
  lastNightOutcome: NightOutcome | null;
  dayVotes: VoteRecord[];
  lastVoteOutcome: DayVoteOutcome | null;
  pendingHunterId: string | null;
  history: RoundLog[];
  winner: WinnerInfo | null;
}

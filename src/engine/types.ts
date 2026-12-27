export type TeamId = 'citizens' | 'mafia' | 'neutral';

export type RoleId =
  | 'citizen'
  | 'mafia'
  | 'doctor'
  | 'detective'
  | 'bodyguard'
  | 'hunter'
  | 'mayor'
  | 'lovers'
  | 'godfather'
  | 'spy'
  | 'silencer'
  | 'jester'
  | 'gambler';

export type SpecialRoleId = Exclude<RoleId, 'citizen' | 'mafia'>;

export type NightMode = 'pass' | 'voice_auto' | 'moderator';
export type VotingMode = 'secret' | 'quick';
export type AppThemeId = 'crimson' | 'midnight' | 'emerald';

export interface RoleDefinition {
  id: RoleId;
  name: string;
  team: TeamId;
  teamLabel: string;
  shortDesc: string;
  fullDesc: string;
  isSpecial: boolean;
  hasNightAction: boolean;
  seatsRequired?: number; // default 1, lovers = 2
  nightPrompt?: string;
  moderatorScript?: string;
}

export interface GameSettings {
  playerCount: number;
  mafiaCount: number;
  killsPerNight: 1 | 2;
  specialRoles: Record<SpecialRoleId, boolean>;
  revealEliminatedRole: boolean;
  showVotes: boolean;
  preventConsecutiveDoctorSave: boolean;
  discussionSeconds: number; // 0 = without timer
  nightMode: NightMode;
  votingMode: VotingMode;
}

export interface Player {
  id: string;
  seatNumber: number;
  name: string;
  role: RoleId;
  alive: boolean;
  eliminatedRound?: number;
  eliminatedReason?:
    | 'night_kill'
    | 'bodyguard_sacrifice'
    | 'day_vote'
    | 'hunter_revenge'
    | 'lover_heartbreak';
  gamblerTargetId?: string;
  loverPartnerId?: string;
}

export type SpyNightChoice = 'kill' | 'spy';

export interface NightActionState {
  mafiaTargets: string[];
  spyChoice?: SpyNightChoice;
  spyTargetId?: string;
  silencerTargetId?: string;
  doctorTargetId?: string;
  bodyguardTargetId?: string;
  detectiveTargetId?: string;
}

export interface NightOutcome {
  round: number;
  killedPlayerIds: string[];
  sacrificedBodyguardId?: string;
  heartbrokenLoverIds: string[];
  savedCount: number;
  silencedPlayerId?: string;
  summaryLines: string[];
  timelineEvents: string[];
}

export interface VoteRecord {
  voterId: string;
  targetId: string | null; // null = skip vote
  weight: number; // 1 normally, 2 for Mayor
}

export interface DayVoteOutcome {
  round: number;
  votes: VoteRecord[];
  tally: Record<string, number>;
  skipCount: number;
  eliminatedPlayerId: string | null;
  heartbrokenLoverIds: string[];
  wasTie: boolean;
  wasQuickVote: boolean;
  hunterRevengePending: boolean;
  timelineEvents: string[];
}

export interface RoundLog {
  round: number;
  events: string[];
}

export interface WinnerInfo {
  type: 'citizens' | 'mafia' | 'jester' | 'gambler';
  title: string;
  reason: string;
  winnerPlayerIds: string[];
}

export interface SavedPlayerGroup {
  id: string;
  name: string;
  names: string[];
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
  currentTurnIndex: number;
  nightActions: NightActionState;
  lastDoctorTargetId: string | null;
  lastNightOutcome: NightOutcome | null;
  dayVotes: VoteRecord[];
  lastVoteOutcome: DayVoteOutcome | null;
  pendingHunterId: string | null;
  history: RoundLog[];
  winner: WinnerInfo | null;
}

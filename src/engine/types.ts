export type TeamId = 'citizens' | 'mafia' | 'neutral';

export type RoleId =
  | 'citizen'
  | 'mafia'
  | 'doctor'
  | 'detective'
  | 'bodyguard'
  | 'hunter'
  | 'mayor'
  | 'sniper'
  | 'lovers'
  | 'godfather'
  | 'spy'
  | 'silencer'
  | 'muter'
  | 'jester'
  | 'gambler'
  | 'serial_killer';

export type SpecialRoleId = Exclude<RoleId, 'citizen' | 'mafia'>;

export type NightMode = 'pass' | 'voice_auto' | 'moderator';
export type VotingMode = 'secret' | 'quick';
export type TieVoteRule = 'no_elimination' | 'runoff';
export type NarratorStyle = 'cinematic' | 'witty' | 'gulf';
export type AppThemeId = 'crimson' | 'moonlight' | 'noir';

export type ChaosEventId = 'voice_from_grave' | 'quick_trial' | 'quiet_night';

export interface ChaosEvent {
  id: ChaosEventId;
  title: string;
  description: string;
}

export interface RoleDefinition {
  id: RoleId;
  name: string;
  team: TeamId;
  teamLabel: string;
  shortDesc: string;
  fullDesc: string;
  isSpecial: boolean;
  hasNightAction: boolean;
  seatsRequired?: number;
  minPlayers?: number;
  nightPrompt?: string;
  moderatorScript?: string;
}

export interface GameSettings {
  playerCount: number;
  mafiaCount: number;
  killsPerNight: 1 | 2;
  specialRoles: Record<SpecialRoleId, boolean>;
  revealEliminatedRole: boolean;
  revealNightKilledRole: boolean;
  showVotes: boolean;
  allowDoctorSelfSave: boolean;
  preventConsecutiveDoctorSave: boolean;
  allowSelfAndAllyTargeting?: boolean;
  tieVoteRule: TieVoteRule;
  discussionSeconds: number; // 0 = without timer
  nightMode: NightMode;
  votingMode: VotingMode;
  chaosMode: boolean;
  ghostRevealEnabled: boolean;
  ghostVoteEnabled: boolean;
  narratorStyle: NarratorStyle;
  quickMode: boolean;
}

export interface Player {
  id: string;
  seatNumber: number;
  name: string;
  avatarId?: string;
  role: RoleId;
  alive: boolean;
  eliminatedRound?: number;
  eliminationOrder?: number;
  eliminatedReason?:
    | 'night_kill'
    | 'serial_killer_kill'
    | 'bodyguard_sacrifice'
    | 'sniper_kill'
    | 'sniper_regret'
    | 'day_vote'
    | 'hunter_revenge'
    | 'lover_heartbreak';
  gamblerTargetId?: string;
  loverPartnerId?: string;
  lastWill?: string;
  ghostVoteUsed?: boolean;
  sniperShotUsed?: boolean;
  mayorRevealed?: boolean;
}

export type SpyNightChoice = 'kill' | 'spy';

export interface NightActionState {
  mafiaTargets: string[];
  mafiaSkippedKill?: boolean;
  mafiaActorId?: string;
  spyChoice?: SpyNightChoice;
  spyTargetId?: string;
  silencerTargetId?: string;
  muterTargetId?: string;
  muterActorId?: string;
  serialKillerTargetId?: string;
  sniperTargetId?: string;
  doctorTargetId?: string;
  bodyguardTargetId?: string;
  detectiveTargetId?: string;
}

export interface NightOutcome {
  round: number;
  killedPlayerIds: string[];
  sacrificedBodyguardId?: string;
  sniperKilledId?: string;
  sniperRegretId?: string;
  heartbrokenLoverIds: string[];
  mutedPlayerId?: string;
  savedCount: number;
  silencedPlayerId?: string;
  chaosEvent?: ChaosEvent | null;
  summaryLines: string[];
  timelineEvents: string[];
}

export interface VoteRecord {
  voterId: string;
  targetId: string | null; // null = skip vote
  weight: number; // 1 normally, 2 for revealed Mayor
  isGhostVote?: boolean;
}

export interface DayVoteOutcome {
  round: number;
  votes: VoteRecord[];
  tally: Record<string, number>;
  skipCount: number;
  eliminatedPlayerId: string | null;
  heartbrokenLoverIds: string[];
  wasTie: boolean;
  tiedCandidateIds: string[];
  runoffRequired: boolean;
  wasQuickVote: boolean;
  hunterRevengePending: boolean;
  timelineEvents: string[];
}

export interface RoundLog {
  round: number;
  events: string[];
}

export interface WinnerInfo {
  type: 'citizens' | 'mafia' | 'jester' | 'gambler' | 'serial_killer';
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
  lastMutedTargetId: string | null;
  mutedPlayerIdToday: string | null;
  activeChaosEvent: ChaosEvent | null;
  lastNightOutcome: NightOutcome | null;
  dayVotes: VoteRecord[];
  correctMafiaVoterIds: string[];
  runoffCandidateIds: string[] | null;
  lastVoteOutcome: DayVoteOutcome | null;
  pendingHunterId: string | null;
  history: RoundLog[];
  winner: WinnerInfo | null;
}

import type {
  DayVoteOutcome,
  GameSettings,
  NightOutcome,
  RoleId,
  RoundLog,
  SpyNightChoice,
  WinnerInfo,
} from '../engine/types';

export type RoomStage =
  | 'lobby'
  | 'role_reveal'
  | 'night'
  | 'night_result'
  | 'discussion'
  | 'voting'
  | 'vote_result'
  | 'hunter_revenge'
  | 'game_over';

export type NightRoleStepId =
  | 'mafia'
  | 'silencer'
  | 'spy'
  | 'doctor'
  | 'bodyguard'
  | 'detective'
  | 'gambler';

export interface PublicPlayerView {
  id: string;
  seatNumber: number;
  name: string;
  alive: boolean;
  isHost: boolean;
  connected: boolean;
  eliminatedRound?: number;
  revealedRole?: RoleId; // Only populated when dead + revealEliminatedRole OR game_over
}

export interface PrivateRolePayload {
  role: RoleId;
  teammates: { id: string; name: string; role: RoleId }[];
  loverPartner?: { id: string; name: string };
}

export interface RoomPublicSnapshot {
  roomCode: string;
  stage: RoomStage;
  round: number;
  settings: GameSettings;
  players: PublicPlayerView[];
  /** Currently active night step (if stage === 'night') */
  activeNightStep: NightRoleStepId | null;
  narratorCaption: string;
  discussionEndsAt: number | null;
  lastDoctorTargetId: string | null;
  lastNightOutcome: NightOutcome | null;
  lastVoteOutcome: DayVoteOutcome | null;
  pendingHunterId: string | null;
  votedPlayerIds: string[];
  readyPlayerIds: string[];
  history: RoundLog[];
  winner: WinnerInfo | null;
}

/** Messages sent from Client -> Host */
export type ClientToHostMsg =
  | { type: 'join'; name: string; reconnectPlayerId?: string }
  | { type: 'ready_role' }
  | {
      type: 'night_action';
      step: NightRoleStepId;
      targets: string[];
      spyChoice?: SpyNightChoice;
    }
  | { type: 'cast_vote'; targetId: string | null }
  | { type: 'hunter_shoot'; targetId: string };

/** Messages sent from Host -> Client */
export type HostToClientMsg =
  | { type: 'joined'; playerId: string; snapshot: RoomPublicSnapshot }
  | { type: 'state'; snapshot: RoomPublicSnapshot }
  | { type: 'private_role'; payload: PrivateRolePayload }
  | { type: 'private_feedback'; title: string; detail: string; isAlert?: boolean }
  | { type: 'error'; message: string };

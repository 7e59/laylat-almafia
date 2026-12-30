import type { NarratorClipId } from '../audio/narrator';
import type {
  ChaosEvent,
  DayVoteOutcome,
  GameSettings,
  NightOutcome,
  RoleId,
  RoundLog,
  SpyNightChoice,
  WinnerInfo,
} from '../engine/types';
import type { SessionHonorHighlight } from '../services/sessionLeaderboard';
import type { DawnHeadlineInfo } from '../utils/dawnNewspaper';

export type LiveReactionId = 'suspect' | 'acting' | 'strong_defense' | 'liar';

export const LIVE_REACTION_LABELS: Record<LiveReactionId, string> = {
  suspect: 'أشك فيه',
  acting: 'يمثّل',
  strong_defense: 'دفاع قوي',
  liar: 'كذاب',
};

export interface LiveReactionEvent {
  id: string;
  reactionId: LiveReactionId;
  label: string;
  timestamp: number;
}

export type RoomPlayMode = 'in_person' | 'remote';

export type ChatChannel = 'public' | 'mafia' | 'ghost';

export interface RoomChatMessage {
  id: string;
  channel: ChatChannel;
  senderId: string;
  senderName: string;
  text: string;
  timestamp: number;
}

export interface MafiaDraftMap {
  [playerId: string]: {
    playerName: string;
    targetIds: string[];
  };
}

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
  | 'muter'
  | 'spy'
  | 'serial_killer'
  | 'sniper'
  | 'doctor'
  | 'bodyguard'
  | 'detective'
  | 'gambler';

export type TvStage =
  | 'lobby'
  | 'role_reveal'
  | 'night'
  | 'dawn'
  | 'discussion'
  | 'voting'
  | 'defense'
  | 'vote_result'
  | 'hunter_revenge'
  | 'gameover';

export interface TvPublicPlayer {
  id: string;
  seatNumber: number;
  name: string;
  avatarId?: string;
  isHost?: boolean;
  isAlive: boolean;
  isSilenced: boolean;
  isConnected: boolean;
  mayorRevealed?: boolean;
  ghostVoteUsed?: boolean;
  voteCount: number;
  revealedRole?: RoleId;
  revealedLastWill?: string;
}

export interface TvAwardEntry {
  title: string;
  playerName: string;
  subtitle: string;
}

export interface PublicTvState {
  roomCode: string;
  matchId?: number;
  seq?: number;
  hostId?: string;
  joinUrl: string;
  playMode: RoomPlayMode;
  stage: TvStage;
  round: number;
  players: TvPublicPlayer[];
  readyCount: number;
  votedCount: number;
  nightLabel: string;
  discussionEndsAt: number | null;
  defenseTimer: DefenseTimerState | null;
  activeChaosEvent: ChaosEvent | null;
  dawnNewspaper?: DawnHeadlineInfo | null;
  dawnSummaryLines: string[];
  dawnKilledWills: { name: string; will: string }[];
  voteSummaryLine: string | null;
  winner: WinnerInfo | null;
  awards: TvAwardEntry[];
  /** STRICTLY populated ONLY when stage === 'gameover' */
  gameTimeline?: RoundLog[];
  sessionRoundsCompleted?: number;
  sessionHighlights?: SessionHonorHighlight[];
}

export interface PublicPlayerView {
  id: string;
  seatNumber: number;
  name: string;
  avatarId?: string;
  alive: boolean;
  isHost: boolean;
  connected: boolean;
  mayorRevealed?: boolean;
  ghostVoteUsed?: boolean;
  eliminatedRound?: number;
  eliminationOrder?: number;
  profileId?: string;
  revealedRole?: RoleId;
  revealedLastWill?: string;
}

export interface PrivateRolePayload {
  playerId?: string;
  role: RoleId;
  teammates: { id: string; name: string; role: RoleId }[];
  loverPartner?: { id: string; name: string };
}

export interface GhostRoleEntry {
  id: string;
  name: string;
  role: RoleId;
  alive: boolean;
}

export interface DeadChatMessage {
  id: string;
  senderName: string;
  text: string;
  timestamp: number;
}

export interface DefenseTimerState {
  playerId: string;
  playerName: string;
  endsAt: number;
}

export interface RoomPublicSnapshot {
  roomCode: string;
  matchId?: number;
  seq?: number;
  hostId?: string;
  playMode: RoomPlayMode;
  nightStepTimeoutSec: number;
  nightStepEndsAt: number | null;
  stage: RoomStage;
  round: number;
  settings: GameSettings;
  players: PublicPlayerView[];
  activeNightStep: NightRoleStepId | null;
  narratorCaption: string;
  discussionEndsAt: number | null;
  defenseTimer: DefenseTimerState | null;
  activeChaosEvent: ChaosEvent | null;
  lastDoctorTargetId: string | null;
  lastMutedTargetId: string | null;
  mutedPlayerIdToday: string | null;
  runoffCandidateIds: string[] | null;
  lastNightOutcome: NightOutcome | null;
  lastVoteOutcome: DayVoteOutcome | null;
  pendingHunterId: string | null;
  votedPlayerIds: string[];
  readyPlayerIds: string[];
  history: RoundLog[];
  winner: WinnerInfo | null;
  sessionRoundsCompleted?: number;
  sessionHighlights?: SessionHonorHighlight[];
}

/** Messages sent from Client -> Host */
export type ClientToHostMsg =
  | { type: 'join'; name: string; reconnectPlayerId?: string; profileId?: string; avatarId?: string }
  | { type: 'JOIN_AS_TV'; tvId?: string }
  | { type: 'TV_SYNC_REQUEST'; tvId?: string }
  | { type: 'NARRATOR_ENDED'; clipId?: string; requestId?: string }
  | { type: 'select_avatar'; avatarId: string }
  | { type: 'mayor_reveal' }
  | { type: 'send_reaction'; reactionId: LiveReactionId }
  | { type: 'ready_role' }
  | {
      type: 'night_action';
      step: NightRoleStepId;
      targets: string[];
      spyChoice?: SpyNightChoice;
      skipKill?: boolean;
    }
  | { type: 'cast_vote'; targetId: string | null }
  | { type: 'hunter_shoot'; targetId: string }
  | { type: 'set_last_will'; text: string }
  | { type: 'ghost_unlock' }
  | { type: 'dead_chat'; text: string }
  | { type: 'chat_send'; channel: ChatChannel; text: string }
  | { type: 'mafia_draft_target'; targetIds: string[] };

/** Messages sent from Host -> Client */
export type HostToClientMsg =
  | { type: 'joined'; playerId: string; snapshot: RoomPublicSnapshot }
  | { type: 'TV_JOINED'; tvId: string; state: PublicTvState }
  | { type: 'PUBLIC_TV_STATE'; state: PublicTvState }
  | { type: 'FULL_TV_SYNC'; tvId: string; state: PublicTvState }
  | { type: 'state'; snapshot: RoomPublicSnapshot }
  | {
      type: 'FULL_STATE_SYNC';
      playerId: string;
      snapshot: RoomPublicSnapshot;
      privateRole?: PrivateRolePayload;
      publicChat: RoomChatMessage[];
      mafiaChat?: RoomChatMessage[];
      ghostChat?: RoomChatMessage[];
      ghostReveal?: {
        allRoles: GhostRoleEntry[];
        liveFeed: string[];
        deadChat: DeadChatMessage[];
      };
    }
  | {
      type: 'NARRATOR_PLAY';
      clipId?: NarratorClipId;
      sequence?: NarratorClipId[];
      gapMs?: number;
      requestId?: string;
      timestamp: number;
    }
  | { type: 'NARRATOR_STOP' }
  | { type: 'TV_REACTION'; reaction: LiveReactionEvent }
  | { type: 'MAYOR_REVEALED_EVENT'; playerId: string; playerName: string }
  | { type: 'chat_msg'; message: RoomChatMessage }
  | {
      type: 'chat_history';
      publicChat: RoomChatMessage[];
      mafiaChat?: RoomChatMessage[];
      ghostChat?: RoomChatMessage[];
    }
  | { type: 'mafia_drafts'; drafts: MafiaDraftMap }
  | { type: 'private_role'; payload: PrivateRolePayload }
  | { type: 'private_feedback'; title: string; detail: string; isAlert?: boolean }
  | {
      type: 'ghost_reveal';
      allRoles: GhostRoleEntry[];
      liveFeed: string[];
      deadChat: DeadChatMessage[];
    }
  | { type: 'ghost_feed_item'; text: string }
  | { type: 'dead_chat_msg'; message: DeadChatMessage }
  | { type: 'error'; message: string };

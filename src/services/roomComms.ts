import { isMafiaTeam } from '../engine/roles';
import type {
  ChaosEvent,
  DayVoteOutcome,
  GameSettings,
  NightOutcome,
  Player,
  RoundLog,
  WinnerInfo,
} from '../engine/types';
import type {
  ChatChannel,
  DeadChatMessage,
  DefenseTimerState,
  GhostRoleEntry,
  HostToClientMsg,
  NightRoleStepId,
  PrivateRolePayload,
  RoomChatMessage,
  RoomPlayMode,
  RoomPublicSnapshot,
  RoomStage,
} from '../network/roomProtocol';

/**
 * Extensible Room Communications capability contract.
 * Prepared for future built-in Voice / Mic providers (e.g. LiveKit) that will
 * automatically mute/unmute players using the exact same stage & role rules.
 */
export interface RoomCommsCapabilities {
  voiceChannelReady?: boolean;
  providerName?: 'none' | 'livekit';
}

export const DEFAULT_ROOM_COMMS_CAPABILITIES: RoomCommsCapabilities = {
  voiceChannelReady: false,
  providerName: 'none',
};

export interface ChatPermissionResult {
  allowed: boolean;
  reason?: string;
}

export interface ChatRuleContext {
  playMode: RoomPlayMode;
  stage: RoomStage;
  activeNightStep: NightRoleStepId | null;
  player: Pick<Player, 'id' | 'role' | 'alive'> | null | undefined;
  mutedPlayerIdToday: string | null;
  defenseTimer: DefenseTimerState | null;
}

/**
 * Evaluates whether a player is authorized to send a message on a given channel.
 * The same policy can drive future voice-mic auto-muting without changing game logic.
 */
export function canPlayerSendChat(
  channel: ChatChannel,
  ctx: ChatRuleContext
): ChatPermissionResult {
  const { playMode, stage, activeNightStep, player, mutedPlayerIdToday, defenseTimer } = ctx;
  if (!player) {
    return { allowed: false, reason: 'غير مصرح بالإرسال' };
  }

  if (channel === 'ghost') {
    if (player.alive) {
      return { allowed: false, reason: 'شات الأشباح متاح للمُقصَين فقط' };
    }
    return { allowed: true };
  }

  if (playMode !== 'remote') {
    return { allowed: false, reason: 'الشات النصي متاح في وضع أونلاين عن بُعد فقط' };
  }

  if (channel === 'mafia') {
    if (!player.alive || !isMafiaTeam(player.role)) {
      return { allowed: false, reason: 'شات المافيا مخصص لأعضاء المافيا الأحياء فقط' };
    }
    if (stage !== 'night' || activeNightStep !== 'mafia') {
      return { allowed: false, reason: 'يفتح شات المافيا خلال دور المافيا في الليل فقط' };
    }
    return { allowed: true };
  }

  // Public day chat
  if (!player.alive) {
    return { allowed: false, reason: 'أنت مُقصى — يمكنك قراءة الشات العام فقط' };
  }
  if (stage !== 'discussion' && stage !== 'voting' && stage !== 'lobby') {
    return { allowed: false, reason: 'الشات العام مفتوح أثناء النقاش والتصويت فقط' };
  }
  if (stage !== 'lobby' && mutedPlayerIdToday === player.id) {
    return { allowed: false, reason: 'تم إخراسك هذا النهار — لا يمكنك الكتابة' };
  }
  if (stage !== 'lobby' && defenseTimer && defenseTimer.playerId !== player.id) {
    return {
      allowed: false,
      reason: `الشات مقفل مؤقتاً أثناء دفاع ${defenseTimer.playerName}`,
    };
  }
  return { allowed: true };
}

/**
 * Returns the exact list of player IDs authorized to RECEIVE a chat message on a channel.
 * Guarantees zero leakage of Mafia chat to non-Mafia and Ghost chat to alive players.
 */
export function getAuthorizedChatRecipientIds(
  channel: ChatChannel,
  players: Pick<Player, 'id' | 'role' | 'alive'>[]
): string[] {
  if (channel === 'public') {
    return players.map((p) => p.id);
  }
  if (channel === 'mafia') {
    return players
      .filter((p) => p.alive && isMafiaTeam(p.role))
      .map((p) => p.id);
  }
  // ghost
  return players.filter((p) => !p.alive).map((p) => p.id);
}

/**
 * Determines whether the Host should broadcast synchronized NARRATOR_PLAY commands
 * to all connected guest devices.
 */
export function shouldBroadcastNarratorAudio(
  playMode: RoomPlayMode,
  voiceEnabled: boolean
): boolean {
  return playMode === 'remote' && voiceEnabled;
}

/**
 * Future Voice/Mic auto-mute policy derived from the exact same game rules.
 */
export function getVoiceMicChannelForPlayer(
  ctx: ChatRuleContext
): ChatChannel | 'muted' {
  if (!ctx.player) return 'muted';
  if (!ctx.player.alive) return 'ghost';
  if (canPlayerSendChat('mafia', ctx).allowed) return 'mafia';
  if (canPlayerSendChat('public', ctx).allowed) return 'public';
  return 'muted';
}

// Lightweight anti-spam rate limit (1.2s between messages per player)
export const CHAT_RATE_LIMIT_MS = 1200;
const lastChatAtMap = new Map<string, number>();

export function checkChatRateLimit(senderId: string, now = Date.now()): boolean {
  const prev = lastChatAtMap.get(senderId);
  if (prev !== undefined && now - prev < CHAT_RATE_LIMIT_MS) {
    return false;
  }
  lastChatAtMap.set(senderId, now);
  return true;
}

export function clearChatRateLimits(): void {
  lastChatAtMap.clear();
}

/**
 * Builds an authorized FULL_STATE_SYNC payload for a reconnecting player
 * so they recover their exact role, stage, and ONLY the chat channels permitted to them.
 */
export function buildFullStateSyncMessage(params: {
  playerId: string;
  player: Pick<Player, 'id' | 'role' | 'alive'> | null | undefined;
  snapshot: RoomPublicSnapshot;
  privateRole?: PrivateRolePayload;
  publicChat: RoomChatMessage[];
  mafiaChat: RoomChatMessage[];
  ghostChat: RoomChatMessage[];
  ghostReveal?: {
    allRoles: GhostRoleEntry[];
    liveFeed: string[];
    deadChat: DeadChatMessage[];
  };
}): Extract<HostToClientMsg, { type: 'FULL_STATE_SYNC' }> {
  const {
    playerId,
    player,
    snapshot,
    privateRole,
    publicChat,
    mafiaChat,
    ghostChat,
    ghostReveal,
  } = params;

  const canSeeMafia = Boolean(player && player.alive && isMafiaTeam(player.role));
  const canSeeGhost = Boolean(player && !player.alive);

  return {
    type: 'FULL_STATE_SYNC',
    playerId,
    snapshot,
    privateRole,
    publicChat: [...publicChat],
    mafiaChat: canSeeMafia ? [...mafiaChat] : undefined,
    ghostChat: canSeeGhost ? [...ghostChat] : undefined,
    ghostReveal: canSeeGhost ? ghostReveal : undefined,
  };
}

// --- Host Room Snapshot Persistence (Background & Reload Protection) ---

const HOST_SNAPSHOT_KEY = 'laylat_almafia_host_snapshot_v1';
const HOST_SNAPSHOT_TTL_MS = 3 * 60 * 60 * 1000; // 3 hours

export interface PersistedHostPeer {
  peerId: string;
  playerId: string;
  name: string;
  connected: boolean;
  profileId?: string;
}

export interface PersistedHostSnapshot {
  version: 1;
  savedAt: number;
  roomCode: string;
  playMode: RoomPlayMode;
  nightStepTimeoutSec: number;
  nextPlayerSeq: number;
  peers: PersistedHostPeer[];
  settings: GameSettings;
  players: Player[];
  stage: RoomStage;
  round: number;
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
  readyPlayerIds: string[];
  history: RoundLog[];
  winner: WinnerInfo | null;
  ghostLiveFeed: string[];
  deadChat: DeadChatMessage[];
  unlockedGhostIds: string[];
  publicChat: RoomChatMessage[];
  mafiaChat: RoomChatMessage[];
  ghostChat: RoomChatMessage[];
}

export function saveHostRoomSnapshot(data: Omit<PersistedHostSnapshot, 'version' | 'savedAt'>): void {
  if (typeof window === 'undefined') return;
  try {
    const payload: PersistedHostSnapshot = {
      ...data,
      version: 1,
      savedAt: Date.now(),
    };
    const serialized = JSON.stringify(payload);
    sessionStorage.setItem(HOST_SNAPSHOT_KEY, serialized);
    localStorage.setItem(HOST_SNAPSHOT_KEY, serialized);
  } catch {
    // ignore storage quota errors
  }
}

export function loadHostRoomSnapshot(): PersistedHostSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw =
      sessionStorage.getItem(HOST_SNAPSHOT_KEY) || localStorage.getItem(HOST_SNAPSHOT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedHostSnapshot>;
    if (
      parsed.version !== 1 ||
      typeof parsed.roomCode !== 'string' ||
      parsed.roomCode.length !== 4 ||
      typeof parsed.savedAt !== 'number' ||
      Date.now() - parsed.savedAt > HOST_SNAPSHOT_TTL_MS ||
      !Array.isArray(parsed.peers)
    ) {
      clearHostRoomSnapshot();
      return null;
    }
    return parsed as PersistedHostSnapshot;
  } catch {
    clearHostRoomSnapshot();
    return null;
  }
}

export function clearHostRoomSnapshot(): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.removeItem(HOST_SNAPSHOT_KEY);
    localStorage.removeItem(HOST_SNAPSHOT_KEY);
  } catch {
    // ignore
  }
}

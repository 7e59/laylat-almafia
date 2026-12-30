import { computeRoundAwards } from '../engine/awards';
import { isMafiaTeam, ROLES } from '../engine/roles';
import { isPlaceholderDisplayName } from './socialClient';
import { buildDawnNewspaperHeadline } from '../utils/dawnNewspaper';

/**
 * Authoritative host-badge check: strictly matches `snapshot.hostId` when present
 * (never relies on local `isHost` session state or array index 0).
 */
export function isPlayerRoomHost(
  player: { id: string; isHost?: boolean },
  hostId?: string | null
): boolean {
  if (hostId) return player.id === hostId;
  return Boolean(player.isHost);
}

/**
 * Resolves the best real display name for the Host across local input, saved storage,
 * and Supabase profile — never letting generic placeholders ("المضيف" / "لاعب") override a real name.
 */
export function resolveRoomHostName(params: {
  inputName?: string | null;
  savedName?: string | null;
  profileName?: string | null;
  fallback?: string;
}): string {
  const candidates = [params.inputName, params.savedName, params.profileName];
  for (const raw of candidates) {
    const clean = (raw ?? '').trim().slice(0, 24);
    if (clean && !isPlaceholderDisplayName(clean)) {
      return clean;
    }
  }
  return params.fallback ?? 'صديقك';
}
import type {
  ChaosEvent,
  DayVoteOutcome,
  GameSettings,
  NightOutcome,
  Player,
  RoundLog,
  VoteRecord,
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
  PublicTvState,
  RoomChatMessage,
  RoomPlayMode,
  RoomPublicSnapshot,
  RoomStage,
  TvPublicPlayer,
  TvStage,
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
 * Determines whether narrator audio commands should be routed to connected TV displays.
 */
export function shouldSendNarratorToTv(
  tvDisplayCount: number,
  voiceEnabled: boolean
): boolean {
  return tvDisplayCount > 0 && voiceEnabled;
}

/**
 * Anti-echo rule: in `in_person` mode when a TV display is connected, automatically
 * mute the Host phone's local narrator speaker unless the Host explicitly overrides it.
 */
export function shouldMuteHostLocalNarrator(
  playMode: RoomPlayMode,
  tvDisplayCount: number,
  hostLocalOverride = false
): boolean {
  return playMode === 'in_person' && tvDisplayCount > 0 && !hostLocalOverride;
}

/**
 * Sequential Audio Queue for TV Display so incoming NARRATOR_PLAY commands
 * NEVER cut off an actively playing night_start or role wake clip.
 */
export class SequentialTvAudioQueue {
  private chain: Promise<void> = Promise.resolve();
  private generation = 0;

  public enqueue(task: () => Promise<void>): Promise<void> {
    const myGen = this.generation;
    const next = this.chain.then(async () => {
      if (this.generation !== myGen) return;
      await task();
    });
    this.chain = next.catch(() => {});
    return next;
  }

  public clear(): void {
    this.generation += 1;
    this.chain = Promise.resolve();
  }
}

/**
 * Host-side synchronization helper: waits for TV's `NARRATOR_ENDED` ack for `requestId`
 * with a generous fallback timeout (clip duration + safety margin) so clips never cut off.
 */
export function waitForTvNarratorAck(params: {
  requestId: string;
  registerWaiter: (requestId: string, resolve: () => void) => void;
  clearWaiter: (requestId: string) => void;
  fallbackMs?: number;
}): Promise<void> {
  const { requestId, registerWaiter, clearWaiter, fallbackMs = 9500 } = params;
  return new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      clearWaiter(requestId);
      resolve();
    };
    const timer = setTimeout(finish, fallbackMs);
    registerWaiter(requestId, finish);
  });
}

const GENERIC_TV_NIGHT_LABELS: Record<NightRoleStepId, string> = {
  mafia: 'دور المافيا…',
  silencer: 'دور المُعطّل…',
  muter: 'دور المُخرِس…',
  spy: 'دور الجاسوس…',
  serial_killer: 'دور القاتل المتسلسل…',
  sniper: 'دور القنّاص…',
  doctor: 'دور الطبيب…',
  bodyguard: 'دور الحارس…',
  detective: 'دور المحقق…',
  gambler: 'دور المراهن…',
};

/**
 * Determines whether an incoming `PUBLIC_TV_STATE` / `FULL_TV_SYNC` packet should replace
 * the current TV state. Strictly prioritizes higher `matchId` (even if `seq` resets)
 * so new-round packets are NEVER dropped, while ignoring stale out-of-order packets.
 */
export function shouldAcceptTvState(
  current: PublicTvState | null,
  incoming: PublicTvState
): boolean {
  if (!current) return true;
  const curMatch = current.matchId ?? 1;
  const incMatch = incoming.matchId ?? 1;
  if (incMatch > curMatch) return true;
  if (incMatch < curMatch) return false;

  if (typeof incoming.seq === 'number' && typeof current.seq === 'number') {
    return incoming.seq >= current.seq;
  }
  return true;
}

/**
 * Builds a STRICTLY PUBLIC TV state packet (`PUBLIC_TV_STATE`).
 * Guarantees zero leakage of secret roles, night actions, mafia/ghost chat, or detective results
 * before `gameover`.
 */
export function buildPublicTvState(params: {
  snapshot: RoomPublicSnapshot;
  joinUrl: string;
  votes?: VoteRecord[];
  fullPlayersForGameOver?: Player[];
}): PublicTvState {
  const { snapshot, joinUrl, votes = [], fullPlayersForGameOver } = params;
  const isGameOver = snapshot.stage === 'game_over';

  // Never leak individual live vote counts during secret voting; show counts only after voting ends
  const voteCounts = new Map<string, number>();
  const canExposeIndividualVotes =
    snapshot.stage === 'vote_result' ||
    (snapshot.stage === 'voting' && snapshot.settings.votingMode === 'quick');
  if (canExposeIndividualVotes) {
    for (const v of votes) {
      if (v.targetId) {
        voteCounts.set(v.targetId, (voteCounts.get(v.targetId) ?? 0) + (v.weight || 1));
      }
    }
  }

  const tvPlayers: TvPublicPlayer[] = snapshot.players.map((p) => {
    const fullP = isGameOver
      ? fullPlayersForGameOver?.find((fp) => fp.id === p.id)
      : undefined;
    return {
      id: p.id,
      seatNumber: p.seatNumber,
      name: p.name,
      avatarId: p.avatarId,
      isHost: isPlayerRoomHost(p, snapshot.hostId),
      isAlive: p.alive,
      isSilenced: p.alive && snapshot.mutedPlayerIdToday === p.id,
      isConnected: p.connected,
      mayorRevealed: p.mayorRevealed,
      ghostVoteUsed: p.ghostVoteUsed,
      voteCount: voteCounts.get(p.id) ?? 0,
      revealedRole: isGameOver
        ? fullP?.role ?? p.revealedRole
        : p.mayorRevealed
        ? 'mayor'
        : p.revealedRole,
      revealedLastWill: !p.alive ? p.revealedLastWill : undefined,
    };
  });

  let tvStage: TvStage;
  if (snapshot.defenseTimer && snapshot.stage === 'discussion') {
    tvStage = 'defense';
  } else if (snapshot.stage === 'night_result') {
    tvStage = 'dawn';
  } else if (snapshot.stage === 'game_over') {
    tvStage = 'gameover';
  } else {
    tvStage = snapshot.stage;
  }

  const nightLabel =
    snapshot.stage === 'night'
      ? snapshot.activeNightStep
        ? GENERIC_TV_NIGHT_LABELS[snapshot.activeNightStep]
        : 'حلّ الليل على المدينة… أغمضوا أعينكم جميعاً'
      : '';

  const dawnKilledWills =
    snapshot.lastNightOutcome?.killedPlayerIds
      .map((id) => snapshot.players.find((p) => p.id === id))
      .filter((p): p is NonNullable<typeof p> => Boolean(p && p.revealedLastWill))
      .map((p) => ({ name: p.name, will: p.revealedLastWill! })) ?? [];

  const voteSummaryLine = snapshot.lastVoteOutcome
    ? snapshot.lastVoteOutcome.eliminatedPlayerId
      ? (() => {
          const elim = snapshot.players.find(
            (p) => p.id === snapshot.lastVoteOutcome?.eliminatedPlayerId
          );
          if (!elim) return 'تم الإقصاء بالتصويت';
          const roleSuffix = elim.revealedRole
            ? ` — دوره: ${ROLES[elim.revealedRole].name}`
            : '';
          return `تم إقصاء ${elim.name}${roleSuffix}`;
        })()
      : 'لم يُقصَ أحد في التصويت'
    : null;

  const awards =
    isGameOver &&
    snapshot.winner &&
    fullPlayersForGameOver &&
    fullPlayersForGameOver.length > 0
      ? computeRoundAwards(fullPlayersForGameOver, snapshot.winner, snapshot.history).map(
          (a) => ({
            title: a.title,
            playerName: a.playerName,
            subtitle: a.detail,
          })
        )
      : [];

  return {
    roomCode: snapshot.roomCode,
    matchId: snapshot.matchId,
    seq: snapshot.seq,
    hostId: snapshot.hostId ?? snapshot.players.find((p) => p.isHost)?.id,
    joinUrl,
    playMode: snapshot.playMode,
    stage: tvStage,
    round: snapshot.round,
    players: tvPlayers,
    readyCount: snapshot.readyPlayerIds.length,
    votedCount: snapshot.votedPlayerIds.length,
    nightLabel,
    discussionEndsAt: snapshot.discussionEndsAt,
    defenseTimer: snapshot.defenseTimer,
    activeChaosEvent: snapshot.activeChaosEvent,
    dawnNewspaper:
      tvStage === 'dawn'
        ? buildDawnNewspaperHeadline(snapshot.lastNightOutcome)
        : null,
    dawnSummaryLines: snapshot.lastNightOutcome?.summaryLines ?? [],
    dawnKilledWills,
    voteSummaryLine,
    winner: isGameOver ? snapshot.winner : null,
    awards,
    gameTimeline: isGameOver ? snapshot.history : undefined,
    sessionRoundsCompleted: snapshot.sessionRoundsCompleted ?? 0,
    sessionHighlights: snapshot.sessionHighlights ?? [],
  };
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

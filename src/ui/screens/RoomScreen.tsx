import React, { useEffect, useRef, useState } from 'react';
import {
  CountdownBadge,
  DefenseCountdownCard,
  DiscussionCountdownBox,
  LiveReactionsBar,
} from '../components/CountdownTimer';
import {
  getNarratorCaption,
  playNarratorClip,
  playNarratorSequence,
  stopNarrator,
  unlockNarratorAudio,
  type NarratorClipId,
} from '../../audio/narrator';
import {
  playAlert,
  playConfirm,
  playCountdownTick,
  playGavelReveal,
  playMorning,
  playVictory,
  setSoundMuted,
  startNightAmbience,
  stopNightAmbience,
  triggerHaptic,
  triggerHeartbeatHaptic,
  isSoundMuted,
} from '../../audio/soundEngine';
import { computeRoundAwards } from '../../engine/awards';
import {
  assignPlayers,
  buildPrivateRoleForPlayer,
  canPlayerCastGhostVote,
  canPlayerPerformNightStep,
  checkTeamWinner,
  computeAutoBalancedSettings,
  countRoleSlots,
  createDefaultSettings,
  createEmptyNightActions,
  GAME_PRESETS,
  getAlivePlayers,
  getEffectiveVoteWeight,
  getMaxMafiaForPlayers,
  getPublicRevealedRole,
  getRoleMinPlayers,
  getRoleSeatCost,
  inspectPlayerForDetective,
  inspectPlayerForSpy,
  normalizeRoleConfig,
  resolveDayVotes,
  resolveHunterRevenge,
  resolveNightPhase,
  revealMayorIdentity,
  sanitizeNightActionTargets,
  sanitizeSettings,
  validateRoleDistribution,
} from '../../engine/gameEngine';
import { isMafiaTeam, ROLES, SPECIAL_ROLE_ORDER } from '../../engine/roles';
import { KOFI_URL, openExternalUrl } from '../../utils/externalLinks';
import { shareOrDownloadRecapCard } from '../../utils/recapCard';
import { releaseScreenWakeLock, requestScreenWakeLock } from '../../utils/wakeLock';
import type {
  ChaosEvent,
  GameSettings,
  NarratorStyle,
  NightActionState,
  Player,
  RoleId,
  RoundLog,
  SpecialRoleId,
  SpyNightChoice,
  VoteRecord,
} from '../../engine/types';
import {
  createHostRoom,
  joinHostRoom,
  joinRoomAsTv,
  type ClientRoomController,
  type HostRoomController,
} from '../../network/peerRoom';
import type {
  ClientToHostMsg,
  DeadChatMessage,
  DefenseTimerState,
  GhostRoleEntry,
  HostToClientMsg,
  LiveReactionEvent,
  MafiaDraftMap,
  NightRoleStepId,
  PrivateRolePayload,
  PublicPlayerView,
  PublicTvState,
  RoomChatMessage,
  RoomPlayMode,
  RoomPublicSnapshot,
} from '../../network/roomProtocol';
import { LIVE_REACTION_LABELS } from '../../network/roomProtocol';
import {
  computeSessionHighlights,
  createEmptySessionLeaderboard,
  recordRoundInSessionLeaderboard,
  type SessionLeaderboardState,
} from '../../services/sessionLeaderboard';
import { buildDawnNewspaperHeadline } from '../../utils/dawnNewspaper';
import { HoldToPeekCard } from '../components/HoldToPeekCard';
import { getDefaultAvatarId, NOIR_AVATARS, NoirAvatar } from '../icons/NoirAvatars';
import { GhostPanel } from '../components/GhostPanel';
import { FriendsPanel } from '../components/FriendsPanel';
import { InviteBanner } from '../components/InviteBanner';
import { InviteFriendsModal } from '../components/InviteFriendsModal';
import { ModalPortal } from '../components/ModalPortal';
import { countUnreadChatMessages, RoomChatDrawer } from '../components/RoomChatDrawer';
import {
  buildFullStateSyncMessage,
  buildPublicTvState,
  canPlayerSendChat,
  checkChatRateLimit,
  clearHostRoomSnapshot,
  getAuthorizedChatRecipientIds,
  isPlayerRoomHost,
  loadHostRoomSnapshot,
  resolveRoomHostName,
  saveHostRoomSnapshot,
  SequentialTvAudioQueue,
  shouldAcceptTvState,
  shouldBroadcastNarratorAudio,
  shouldMuteHostLocalNarrator,
  shouldSendNarratorToTv,
  waitForTvNarratorAck,
  type PersistedHostSnapshot,
} from '../../services/roomComms';
import {
  ensureSilentIdentity,
  fetchFriendsAndRequests,
  fetchRecentPlayers,
  isPlaceholderDisplayName,
  loadSavedDisplayName,
  markInviteStatus,
  recordRecentPlayers,
  saveSavedDisplayName,
  subscribeToPresenceAndInvites,
  updateSocialDisplayName,
  type FriendEntry,
  type IncomingRoomInvite,
  type RecentPlayerEntry,
  type SocialProfile,
} from '../../services/socialClient';
import { PeekCard } from '../components/PeekCard';
import { RoleModal } from '../components/RoleModal';
import { TopBar } from '../components/TopBar';
import { TvDisplayView } from '../components/TvDisplayView';
import {
  BallotIcon,
  CheckIcon,
  ChevronDownIcon,
  CloseIcon,
  CoffeeIcon,
  EyeIcon,
  InfoIcon,
  MoonIcon,
  RoleCrest,
  SettingsIcon,
  ShareIcon,
  SkullIcon,
  SunIcon,
  SunriseIcon,
  TrophyIcon,
  UsersIcon,
  VolumeOffIcon,
  VolumeOnIcon,
} from '../icons/Icons';

const PUBLIC_WEB_URL = 'https://7e59.github.io/laylat-almafia/';
const SESSION_KEY = 'laylat_almafia_room_session_v1';
const TV_SESSION_KEY = 'laylat_almafia_tv_session_v1';

interface SavedRoomSession {
  roomCode: string;
  playerId: string;
  name: string;
  ts?: number;
}

function loadSavedRoomSession(): SavedRoomSession | null {
  try {
    const raw =
      sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedRoomSession>;
    if (
      typeof parsed.roomCode === 'string' &&
      typeof parsed.playerId === 'string' &&
      typeof parsed.name === 'string'
    ) {
      return parsed as SavedRoomSession;
    }
    return null;
  } catch {
    return null;
  }
}

function clearRoomQueryParam(): void {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.has('room') || url.searchParams.has('autoJoin') || url.searchParams.has('tv')) {
      url.searchParams.delete('room');
      url.searchParams.delete('autoJoin');
      url.searchParams.delete('tv');
      const nextUrl = `${url.pathname}${url.search}${url.hash}`;
      window.history.replaceState({}, '', nextUrl);
    }
  } catch {
    // ignore
  }
}

function saveRoomSession(session: SavedRoomSession | null): void {
  try {
    if (!session) {
      localStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem(SESSION_KEY);
    } else {
      const payload = JSON.stringify({ ...session, ts: Date.now() });
      localStorage.setItem(SESSION_KEY, payload);
      sessionStorage.setItem(SESSION_KEY, payload);
    }
  } catch {
    // ignore
  }
}

interface RoomScreenProps {
  initialRoomCode?: string;
  autoJoin?: boolean;
  autoReconnect?: boolean;
  initialTvMode?: boolean;
  onExit: () => void;
}

interface HostTvRecord {
  peerId: string;
  tvId: string;
  connected: boolean;
  lastSeen: number;
}

interface HostPeerRecord {
  peerId: string; // 'HOST' for host self
  playerId: string;
  name: string;
  avatarId?: string;
  connected: boolean;
  profileId?: string;
  lastSeen?: number;
}

function stepWakeClip(step: NightRoleStepId): NarratorClipId {
  return `${step}_wake` as NarratorClipId;
}

function stepSleepClip(step: NightRoleStepId): NarratorClipId {
  return `${step}_sleep` as NarratorClipId;
}

function formatNightsCount(n: number): string {
  if (n === 1) return 'ليلة واحدة';
  if (n === 2) return 'ليلتين';
  if (n >= 3 && n <= 10) return `${n} ليالٍ`;
  return `${n} ليلة`;
}

/**
 * Pure helper for Room Mode night step coordination:
 * Guarantees that if an actor (including the Host) submits their night action
 * WHILE the wake narrator audio is still playing, the completion signal is never lost,
 * waits for wake audio + comfortable read time (for detective/spy), then proceeds to sleep.
 */
export async function runRoomNightStepWithAudio(params: {
  step: NightRoleStepId;
  actorAlive: boolean;
  voiceEnabled: boolean;
  playWakeClip: () => Promise<void>;
  registerActionResolver: (resolve: () => void) => void;
  clearActionResolver: (resolve: () => void) => void;
  decoyWaitMs?: number;
  timeoutMs?: number;
  inspectReadDelayMs?: number;
  minWakeDurationMs?: number;
}): Promise<void> {
  const {
    step,
    actorAlive,
    voiceEnabled,
    playWakeClip,
    registerActionResolver,
    clearActionResolver,
    decoyWaitMs = 4500,
    timeoutMs = 45000,
    inspectReadDelayMs = 2500,
    minWakeDurationMs = 2400,
  } = params;

  let actionDoneAt: number | null = null;
  let actionPromise: Promise<void>;

  if (actorAlive) {
    actionPromise = new Promise<void>((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        actionDoneAt = Date.now();
        clearActionResolver(done);
        resolve();
      };
      // Register BEFORE starting wake audio so early submissions are NEVER lost!
      registerActionResolver(done);
      setTimeout(done, timeoutMs);
    });
  } else {
    actionPromise = new Promise<void>((r) => setTimeout(r, decoyWaitMs));
  }

  const wakePromise = voiceEnabled ? playWakeClip() : Promise.resolve();
  // Ensure wake audio is never prematurely cut off when bots or fast players submit in <2s
  const minWakePromise =
    voiceEnabled && minWakeDurationMs > 0
      ? new Promise<void>((r) => setTimeout(r, minWakeDurationMs))
      : Promise.resolve();
  await Promise.all([wakePromise, actionPromise, minWakePromise]);

  // Give Detective / Spy a comfortable read window if they submitted before wake audio finished
  if (actorAlive && (step === 'detective' || step === 'spy') && actionDoneAt !== null && inspectReadDelayMs > 0) {
    const elapsed = Date.now() - actionDoneAt;
    if (elapsed < inspectReadDelayMs) {
      await new Promise<void>((r) => setTimeout(r, inspectReadDelayMs - elapsed));
    }
  }
}

export function getNightDecoyForRound(
  guesses: Record<number, string>,
  round: number
): string | null {
  return guesses[round] ?? null;
}

export function setNightDecoyForRound(
  guesses: Record<number, string>,
  round: number,
  targetId: string
): Record<number, string> {
  return { ...guesses, [round]: targetId };
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => window.setTimeout(r, ms));
}

function appendRoundLog(history: RoundLog[], round: number, events: string[]): RoundLog[] {
  if (events.length === 0) return history;
  const idx = history.findIndex((h) => h.round === round);
  if (idx >= 0) {
    const copy = [...history];
    copy[idx] = { ...copy[idx], events: [...copy[idx].events, ...events] };
    return copy;
  }
  return [...history, { round, events: [...events] }];
}

export const RoomScreen: React.FC<RoomScreenProps> = ({
  initialRoomCode = '',
  autoJoin = false,
  autoReconnect = false,
  initialTvMode = false,
  onExit,
}) => {
  const [entryMode, setEntryMode] = useState<'choose' | 'host' | 'guest' | 'tv_join' | 'tv_active'>(
    initialTvMode ? 'tv_join' : initialRoomCode || autoReconnect ? 'guest' : 'choose'
  );
  const [savedSession, setSavedSession] = useState<SavedRoomSession | null>(() =>
    loadSavedRoomSession()
  );
  const [myName, setMyName] = useState(
    () => loadSavedDisplayName() || loadSavedRoomSession()?.name || ''
  );
  const [joinCode, setJoinCode] = useState(initialRoomCode);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  // Shared state view (for both Host and Guest UI)
  const [myPlayerId, setMyPlayerId] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<RoomPublicSnapshot | null>(null);
  const [privateRole, setPrivateRole] = useState<PrivateRolePayload | null>(null);
  const [privateFeedback, setPrivateFeedback] = useState<{
    title: string;
    detail: string;
    isAlert?: boolean;
  } | null>(null);

  // Local UI selections
  const [peekedRole, setPeekedRole] = useState(false);
  const [sentRoleReady, setSentRoleReady] = useState(false);
  const [nightTargets, setNightTargets] = useState<string[]>([]);
  const [spyChoice, setSpyChoice] = useState<SpyNightChoice | null>(null);
  const [submittedNightStep, setSubmittedNightStep] = useState<string | null>(null);
  const [voteSelection, setVoteSelection] = useState<string | 'skip' | null>(null);
  const [voteSubmitting, setVoteSubmitting] = useState(false);
  const [nightSubmitting, setNightSubmitting] = useState(false);
  const [hunterSelection, setHunterSelection] = useState<string | null>(null);
  const [lobbySettingsOpen, setLobbySettingsOpen] = useState(false);
  const [infoRole, setInfoRole] = useState<RoleId | null>(null);
  const [lobbyDisabledHint, setLobbyDisabledHint] = useState<string | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);
  const [shareRecapStatus, setShareRecapStatus] = useState<string | null>(null);
  const lastQrUrlRef = useRef<string | null>(null);
  const lastStandaloneQrUrlRef = useRef<string | null>(null);

  // Ghost Mode, Last Will, TV Mode & Timeline UI states
  const [ghostRoles, setGhostRoles] = useState<GhostRoleEntry[] | null>(null);
  const [ghostLiveFeed, setGhostLiveFeed] = useState<string[]>([]);
  const [deadChat, setDeadChat] = useState<DeadChatMessage[]>([]);
  const [myGhostGuessIds, setMyGhostGuessIds] = useState<string[]>([]);
  const [lastWillOpen, setLastWillOpen] = useState(false);
  const [myLastWillDraft, setMyLastWillDraft] = useState('');
  const [lastWillSavedToast, setLastWillSavedToast] = useState(false);
  const [tvModeOpen, setTvModeOpen] = useState(false);
  const [privacyShieldOpen, setPrivacyShieldOpen] = useState(false);
  const [nightDecoyGuesses, setNightDecoyGuesses] = useState<Record<number, string>>({});
  const [hostMigrationNotice, setHostMigrationNotice] = useState<string | null>(null);
  const [timelineOpen, setTimelineOpen] = useState(false);
  const lastHostSeenRef = useRef<number>(Date.now());
  const snapshotRef = useRef<RoomPublicSnapshot | null>(null);
  snapshotRef.current = snapshot;
  const [connectionLost, setConnectionLost] = useState(false);
  const [managePlayersOpen, setManagePlayersOpen] = useState(false);
  const [confirmKickPlayerId, setConfirmKickPlayerId] = useState<string | null>(null);
  const autoReconnectedRef = useRef(false);
  const autoJoinedRef = useRef(false);

  // Silent Online Social Identity (Supabase + Realtime Presence + Invites)
  const [socialProfile, setSocialProfile] = useState<SocialProfile | null>(null);
  const [friends, setFriends] = useState<FriendEntry[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<FriendEntry[]>([]);
  const [recentPlayers, setRecentPlayers] = useState<RecentPlayerEntry[]>([]);
  const [onlineIds, setOnlineIds] = useState<Set<string>>(() => new Set());
  const [incomingInvite, setIncomingInvite] = useState<IncomingRoomInvite | null>(null);
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const socialProfileRef = useRef<SocialProfile | null>(null);
  socialProfileRef.current = socialProfile;

  // Remote Online Mode: Chat, Mafia Draft Coordination, Unified Mute & Host Recovery
  const [publicChat, setPublicChat] = useState<RoomChatMessage[]>([]);
  const [mafiaChat, setMafiaChat] = useState<RoomChatMessage[]>([]);
  const [ghostChat, setGhostChat] = useState<RoomChatMessage[]>([]);
  const [chatDrawerOpen, setChatDrawerOpen] = useState(false);
  const [chatRequestedChannel, setChatRequestedChannel] = useState<'public' | 'mafia' | 'ghost' | null>(null);
  const [seenChatIds, setSeenChatIds] = useState<Set<string>>(() => new Set());
  const [mafiaDrafts, setMafiaDrafts] = useState<MafiaDraftMap>({});
  const [localNarratorMuted, setLocalNarratorMuted] = useState(() => isSoundMuted());
  const localNarratorMutedRef = useRef(localNarratorMuted);
  localNarratorMutedRef.current = localNarratorMuted;
  const [savedHostSnapshot, setSavedHostSnapshot] = useState<PersistedHostSnapshot | null>(() =>
    loadHostRoomSnapshot()
  );

  // Dedicated TV Display Mode state (standalone TV & Host anti-echo controls)
  const [tvDisplayCount, setTvDisplayCount] = useState(0);
  const [hostOverridePlayLocal, setHostOverridePlayLocal] = useState(false);
  const hostOverridePlayLocalRef = useRef(hostOverridePlayLocal);
  hostOverridePlayLocalRef.current = hostOverridePlayLocal;
  const [standaloneTvState, setStandaloneTvState] = useState<PublicTvState | null>(null);
  const standaloneTvStateRef = useRef<PublicTvState | null>(null);
  standaloneTvStateRef.current = standaloneTvState;
  const standaloneTvIdRef = useRef<string | undefined>(undefined);
  const lastTvSyncAtRef = useRef<number>(Date.now());
  const [standaloneTvMuted, setStandaloneTvMuted] = useState(false);
  const standaloneTvMutedRef = useRef(standaloneTvMuted);
  standaloneTvMutedRef.current = standaloneTvMuted;
  const [standaloneTvQr, setStandaloneTvQr] = useState<string | null>(null);
  const autoTvJoinedRef = useRef(false);
  const tvAudioQueueRef = useRef<SequentialTvAudioQueue>(new SequentialTvAudioQueue());
  const tvNarratorWaitersRef = useRef<Map<string, () => void>>(new Map());

  // v3.0.0 Cinema Upgrades: Avatars, Live Reactions, Mayor Reveal Banner & Session Leaderboard
  const [myAvatarId, setMyAvatarId] = useState<string>(() => getDefaultAvatarId(0));
  const [liveReactions, setLiveReactions] = useState<LiveReactionEvent[]>([]);
  const [mayorBanner, setMayorBanner] = useState<string | null>(null);
  const sessionLeaderboardRef = useRef<SessionLeaderboardState>(createEmptySessionLeaderboard());
  const recordedGameOverKeyRef = useRef<string | null>(null);
  const reactionCooldownMapRef = useRef<Map<string, number>>(new Map());
  const prevAliveForHapticRef = useRef<boolean | null>(null);
  const prevMyNightTurnRef = useRef<boolean>(false);
  const prevDefenseMeRef = useRef<boolean>(false);

  const pushLocalLiveReaction = (reaction: LiveReactionEvent) => {
    setLiveReactions((prev) => [...prev.slice(-10), reaction]);
    window.setTimeout(() => {
      setLiveReactions((prev) => prev.filter((r) => r.id !== reaction.id));
    }, 3800);
  };

  // Controllers & Host authoritative refs
  const hostCtrlRef = useRef<HostRoomController | null>(null);
  const clientCtrlRef = useRef<ClientRoomController | null>(null);
  const tvCtrlRef = useRef<ClientRoomController | null>(null);
  const connectTimeoutRef = useRef<number | null>(null);
  const voiceEnabledRef = useRef(voiceEnabled);
  voiceEnabledRef.current = voiceEnabled;
  const nightSequenceRunningRef = useRef(false);
  const nightSequenceMatchIdRef = useRef<number | null>(null);
  const startingMatchAtRef = useRef(0);
  const nightResultShownAtRef = useRef(0);

  const clearConnectTimeout = () => {
    if (connectTimeoutRef.current !== null) {
      window.clearTimeout(connectTimeoutRef.current);
      connectTimeoutRef.current = null;
    }
  };

  const destroyActiveControllers = () => {
    clearConnectTimeout();
    if (hostCtrlRef.current) {
      try {
        hostCtrlRef.current.destroy();
      } catch {
        // ignore
      }
      hostCtrlRef.current = null;
    }
    if (clientCtrlRef.current) {
      try {
        clientCtrlRef.current.destroy();
      } catch {
        // ignore
      }
      clientCtrlRef.current = null;
    }
    if (tvCtrlRef.current) {
      try {
        tvCtrlRef.current.destroy();
      } catch {
        // ignore
      }
      tvCtrlRef.current = null;
    }
  };

  const hostStateRef = useRef<{
    roomCode: string;
    matchId: number;
    seq: number;
    playMode: RoomPlayMode;
    nightStepTimeoutSec: number;
    nightStepEndsAt: number | null;
    nextPlayerSeq: number;
    peers: HostPeerRecord[];
    settings: GameSettings;
    players: Player[];
    stage: RoomPublicSnapshot['stage'];
    round: number;
    activeNightStep: NightRoleStepId | null;
    narratorCaption: string;
    discussionEndsAt: number | null;
    defenseTimer: DefenseTimerState | null;
    activeChaosEvent: ChaosEvent | null;
    nightQueue: NightRoleStepId[];
    nightActions: NightActionState;
    lastDoctorTargetId: string | null;
    lastMutedTargetId: string | null;
    mutedPlayerIdToday: string | null;
    runoffCandidateIds: string[] | null;
    lastNightOutcome: RoomPublicSnapshot['lastNightOutcome'];
    votes: VoteRecord[];
    lastVoteOutcome: RoomPublicSnapshot['lastVoteOutcome'];
    pendingHunterId: string | null;
    readyPlayerIds: Set<string>;
    history: RoundLog[];
    winner: RoomPublicSnapshot['winner'];
    nightStepDoneResolver: (() => void) | null;
    ghostLiveFeed: string[];
    deadChat: DeadChatMessage[];
    unlockedGhostIds: Set<string>;
    publicChat: RoomChatMessage[];
    mafiaChat: RoomChatMessage[];
    ghostChat: RoomChatMessage[];
    mafiaDrafts: MafiaDraftMap;
    tvDisplays: HostTvRecord[];
  }>({
    roomCode: '',
    matchId: 1,
    seq: 0,
    playMode: 'in_person',
    nightStepTimeoutSec: 30,
    nightStepEndsAt: null,
    nextPlayerSeq: 2,
    peers: [],
    settings: createDefaultSettings(),
    players: [],
    stage: 'lobby',
    round: 1,
    activeNightStep: null,
    narratorCaption: '',
    discussionEndsAt: null,
    defenseTimer: null,
    activeChaosEvent: null,
    nightQueue: [],
    nightActions: createEmptyNightActions(),
    lastDoctorTargetId: null,
    lastMutedTargetId: null,
    mutedPlayerIdToday: null,
    runoffCandidateIds: null,
    lastNightOutcome: null,
    votes: [],
    lastVoteOutcome: null,
    pendingHunterId: null,
    readyPlayerIds: new Set(),
    history: [],
    winner: null,
    nightStepDoneResolver: null,
    ghostLiveFeed: [],
    deadChat: [],
    unlockedGhostIds: new Set(),
    publicChat: [],
    mafiaChat: [],
    ghostChat: [],
    mafiaDrafts: {},
    tvDisplays: [],
  });

  const refreshSocialLists = async (profileId: string) => {
    const [fr, rec] = await Promise.all([
      fetchFriendsAndRequests(profileId),
      fetchRecentPlayers(profileId),
    ]);
    setFriends(fr.accepted);
    setIncomingRequests(fr.incoming);
    setRecentPlayers(rec);
  };

  // Sync a non-placeholder name immediately to localStorage + Supabase profiles.display_name
  const syncMyNameToProfile = (rawName: string) => {
    const clean = rawName.trim().slice(0, 24);
    if (!clean || isPlaceholderDisplayName(clean)) return;
    saveSavedDisplayName(clean);
    const prof = socialProfileRef.current;
    if (prof) {
      if (prof.display_name === clean) return;
      void updateSocialDisplayName(prof.id, clean).then((res) => {
        if (res.ok) {
          setSocialProfile((prev) =>
            prev && prev.id === prof.id ? { ...prev, display_name: clean } : prev
          );
        }
      });
    } else {
      void ensureSilentIdentity(clean).then((loaded) => {
        if (loaded) setSocialProfile(loaded);
      });
    }
  };

  // Debounced auto-sync (~500ms) whenever player edits "اسمك في الجلسة"
  useEffect(() => {
    const clean = myName.trim().slice(0, 24);
    if (!clean || isPlaceholderDisplayName(clean)) return;
    saveSavedDisplayName(clean);
    if (!socialProfile?.id || socialProfile.display_name === clean) return;
    const timer = window.setTimeout(() => {
      syncMyNameToProfile(clean);
    }, 500);
    return () => window.clearTimeout(timer);
  }, [myName, socialProfile?.id, socialProfile?.display_name]);

  // Silent anonymous identity + Realtime Presence & Room Invites (gracefully no-ops offline)
  useEffect(() => {
    let cancelled = false;
    let unsubscribe = () => {};
    void ensureSilentIdentity(myName).then((prof) => {
      if (cancelled || !prof) return;
      setSocialProfile(prof);
      if (!myName.trim() && prof.display_name && !isPlaceholderDisplayName(prof.display_name)) {
        setMyName(prof.display_name);
        saveSavedDisplayName(prof.display_name);
      } else if (myName.trim() && !isPlaceholderDisplayName(myName) && prof.display_name !== myName.trim()) {
        void updateSocialDisplayName(prof.id, myName.trim()).then((res) => {
          if (!cancelled && res.ok) {
            setSocialProfile((prev) =>
              prev && prev.id === prof.id ? { ...prev, display_name: myName.trim().slice(0, 24) } : prev
            );
          }
        });
      }
      void refreshSocialLists(prof.id);
      unsubscribe = subscribeToPresenceAndInvites({
        profileId: prof.id,
        onOnlineIdsChange: setOnlineIds,
        onIncomingInvite: (inv) => {
          playMorning();
          setIncomingInvite(inv);
        },
        onFriendshipsChanged: () => {
          void refreshSocialLists(prof.id);
        },
      });
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  // If Host's real name resolves after opening the room (e.g. from Supabase profile or editing),
  // immediately replace any placeholder host name ("المضيف"/"لاعب") and broadcast to all guests & TVs
  useEffect(() => {
    if (entryMode !== 'host') return;
    const hs = hostStateRef.current;
    const hostPeer = hs.peers.find((p) => p.peerId === 'HOST');
    if (!hostPeer) return;
    const realName = resolveRoomHostName({
      inputName: myName,
      savedName: loadSavedDisplayName(),
      profileName: socialProfile?.display_name,
      fallback: '',
    });
    if (!realName || hostPeer.name === realName) return;
    if (isPlaceholderDisplayName(hostPeer.name) || hs.stage === 'lobby') {
      hostPeer.name = realName;
      const hostPlayer = hs.players.find((p) => p.id === hostPeer.playerId);
      if (hostPlayer) hostPlayer.name = realName;
      broadcastState();
    }
  }, [entryMode, myName, socialProfile?.display_name]);

  // Auto-record recent peers when a match starts or finishes
  useEffect(() => {
    if (!socialProfile || !snapshot) return;
    if (snapshot.stage !== 'role_reveal' && snapshot.stage !== 'game_over') return;
    const peerProfileIds = snapshot.players
      .map((p) => p.profileId)
      .filter((id): id is string => Boolean(id) && id !== socialProfile.id);
    if (peerProfileIds.length > 0) {
      void recordRecentPlayers(socialProfile.id, peerProfileIds).then(() =>
        refreshSocialLists(socialProfile.id)
      );
    }
  }, [snapshot?.stage, socialProfile?.id]);

  useEffect(() => {
    if (initialTvMode && initialRoomCode.length === 4 && !autoTvJoinedRef.current) {
      autoTvJoinedRef.current = true;
      setJoinCode(initialRoomCode);
      let prevTvId: string | undefined;
      try {
        const raw = sessionStorage.getItem(TV_SESSION_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as { roomCode?: string; tvId?: string };
          if (parsed.roomCode === initialRoomCode) prevTvId = parsed.tvId;
        }
      } catch {
        // ignore
      }
      handleJoinTvDisplay(initialRoomCode, prevTvId);
    } else if (autoReconnect && savedSession && !autoReconnectedRef.current) {
      autoReconnectedRef.current = true;
      setJoinCode(savedSession.roomCode);
      setMyName(savedSession.name);
      handleJoinGuest(savedSession.roomCode, savedSession.name, savedSession.playerId);
    } else if (autoJoin && initialRoomCode.length === 4 && !autoJoinedRef.current) {
      autoJoinedRef.current = true;
      const preferredName = myName.trim() || savedSession?.name || 'لاعب';
      setJoinCode(initialRoomCode);
      handleJoinGuest(initialRoomCode, preferredName);
    }
  }, [initialTvMode, autoReconnect, autoJoin, initialRoomCode, savedSession]);

  // Host heartbeat monitor: mark silent guests as disconnected after 26s
  useEffect(() => {
    if (entryMode !== 'host' || !snapshot) return;
    const id = window.setInterval(() => {
      const hs = hostStateRef.current;
      const now = Date.now();
      let changed = false;
      for (const p of hs.peers) {
        if (p.peerId === 'HOST') continue;
        if (p.connected && p.lastSeen && now - p.lastSeen > 26000) {
          p.connected = false;
          changed = true;
        }
      }
      if (changed) {
        broadcastState();
      }
    }, 8000);
    return () => window.clearInterval(id);
  }, [entryMode, Boolean(snapshot)]);

  // Handle Android hardware Back button inside Room Mode
  const hasSnapshot = Boolean(snapshot);
  useEffect(() => {
    const onRoomBack = () => {
      if (privacyShieldOpen) {
        setPrivacyShieldOpen(false);
        return;
      }
      if (tvModeOpen) {
        setTvModeOpen(false);
        return;
      }
      if (!hasSnapshot) {
        if (entryMode !== 'choose') {
          setEntryMode('choose');
        } else {
          onExit();
        }
        return;
      }
      setConfirmLeaveOpen(true);
    };
    window.addEventListener('room-back-pressed', onRoomBack);
    return () => window.removeEventListener('room-back-pressed', onRoomBack);
  }, [privacyShieldOpen, tvModeOpen, hasSnapshot, entryMode, onExit]);

  useEffect(() => {
    return () => {
      stopNarrator();
      stopNightAmbience();
      void releaseScreenWakeLock();
      destroyActiveControllers();
    };
  }, []);

  // Ambient night audio & automatic Screen Wake Lock (TV Mode, Host session, Night & Discussion)
  useEffect(() => {
    if (snapshot?.stage === 'night') {
      startNightAmbience();
    } else {
      stopNightAmbience();
    }
    const shouldKeepAwake =
      tvModeOpen ||
      (entryMode === 'host' && Boolean(snapshot)) ||
      snapshot?.stage === 'night' ||
      snapshot?.stage === 'discussion';
    if (shouldKeepAwake) {
      void requestScreenWakeLock();
    } else {
      void releaseScreenWakeLock();
    }
  }, [snapshot?.stage, Boolean(snapshot), tvModeOpen, entryMode]);

  // Audio countdown ticks ONLY (no setState / zero parent re-renders every second)
  const defenseEndsAt = snapshot?.defenseTimer?.endsAt ?? null;
  const discussionEndsAt =
    snapshot?.stage === 'discussion' ? snapshot.discussionEndsAt ?? null : null;
  useEffect(() => {
    if (!defenseEndsAt && !discussionEndsAt) return;
    const id = window.setInterval(() => {
      const now = Date.now();
      if (defenseEndsAt) {
        const dRem = Math.ceil((defenseEndsAt - now) / 1000);
        if (dRem <= 5 && dRem > 0) {
          playCountdownTick();
        } else if (dRem === 0) {
          playAlert();
        }
      } else if (discussionEndsAt) {
        const rem = Math.ceil((discussionEndsAt - now) / 1000);
        if (rem <= 10 && rem > 0) {
          playCountdownTick();
        } else if (rem === 0) {
          playAlert();
        }
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [defenseEndsAt, discussionEndsAt]);

  // Auto-close chat drawer on critical full-screen reports (Dawn Report & Game Over)
  useEffect(() => {
    if (snapshot?.stage === 'night_result' || snapshot?.stage === 'game_over') {
      setChatDrawerOpen(false);
      setChatRequestedChannel(null);
    }
  }, [snapshot?.stage]);

  // Deterministic client-side UI reset whenever a new match starts in the same room
  useEffect(() => {
    if (!snapshot?.matchId) return;
    stopNarrator();
    setPeekedRole(false);
    setSentRoleReady(false);
    setPrivateFeedback(null);
    setVoteSelection(null);
    setVoteSubmitting(false);
    setNightTargets([]);
    setSpyChoice(null);
    setNightSubmitting(false);
    setSubmittedNightStep(null);
    setHunterSelection(null);
    setLastWillOpen(false);
    setMyLastWillDraft('');
    setTimelineOpen(false);
    setChatDrawerOpen(false);
    setChatRequestedChannel(null);
    setLiveReactions([]);
    setMayorBanner(null);
    setGhostRoles(null);
    setGhostLiveFeed([]);
    setDeadChat([]);
    setPublicChat([]);
    setMafiaChat([]);
    setGhostChat([]);
    setMafiaDrafts({});
    setMyGhostGuessIds([]);
    setNightDecoyGuesses({});
    setPrivacyShieldOpen(false);
  }, [snapshot?.matchId]);

  // Mark visible chat messages as seen while the unified chat drawer is open
  useEffect(() => {
    if (!chatDrawerOpen) return;
    const allIds = [
      ...publicChat.map((m) => m.id),
      ...mafiaChat.map((m) => m.id),
      ...ghostChat.map((m) => m.id),
    ];
    if (allIds.length === 0) return;
    setSeenChatIds((prev) => {
      let changed = false;
      const next = new Set(prev);
      for (const id of allIds) {
        if (!next.has(id)) {
          next.add(id);
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [chatDrawerOpen, publicChat, mafiaChat, ghostChat]);

  // Host background/network recovery: restore Wake Lock and reconnect without destroying the room
  useEffect(() => {
    if (entryMode !== 'host' || !snapshot) return;
    const handleHostResume = () => {
      if (document.visibilityState === 'hidden') return;
      void requestScreenWakeLock();
      if (connectionLost) {
        hostCtrlRef.current?.reconnect();
      }
    };
    document.addEventListener('visibilitychange', handleHostResume);
    window.addEventListener('online', handleHostResume);
    window.addEventListener('pageshow', handleHostResume);
    return () => {
      document.removeEventListener('visibilitychange', handleHostResume);
      window.removeEventListener('online', handleHostResume);
      window.removeEventListener('pageshow', handleHostResume);
    };
  }, [entryMode, Boolean(snapshot), connectionLost]);

  // Self-Healing Auto-Sync for Standalone TV Display:
  // Requests immediate TV_SYNC_REQUEST on network/tab return and pulses every 4.5s while in lobby or stale
  useEffect(() => {
    if (entryMode !== 'tv_active') return;
    const sendSync = () => {
      tvCtrlRef.current?.send({
        type: 'TV_SYNC_REQUEST',
        tvId: standaloneTvIdRef.current,
      });
    };
    const handleTvResume = () => {
      if (document.visibilityState === 'hidden') return;
      sendSync();
    };
    window.addEventListener('online', sendSync);
    document.addEventListener('visibilitychange', handleTvResume);
    const intervalId = window.setInterval(() => {
      const st = standaloneTvStateRef.current;
      const staleMs = Date.now() - lastTvSyncAtRef.current;
      if (!st || st.stage === 'lobby' || staleMs >= 4500) {
        sendSync();
      }
    }, 4500);
    return () => {
      window.removeEventListener('online', sendSync);
      document.removeEventListener('visibilitychange', handleTvResume);
      window.clearInterval(intervalId);
    };
  }, [entryMode]);

  const buildSnapshot = (): RoomPublicSnapshot => {
    const hs = hostStateRef.current;
    const isGameOver = hs.stage === 'game_over';
    const hostPlayerId = hs.peers.find((p) => p.peerId === 'HOST')?.playerId;
    const publicPlayers: PublicPlayerView[] =
      hs.stage === 'lobby'
        ? hs.peers.map((p, idx) => ({
            id: p.playerId,
            seatNumber: idx + 1,
            name: p.name,
            avatarId: p.avatarId ?? getDefaultAvatarId(idx),
            alive: true,
            isHost: p.peerId === 'HOST',
            connected: p.connected,
            profileId: p.profileId,
          }))
        : hs.players.map((p) => {
            const peer = hs.peers.find((x) => x.playerId === p.id);
            return {
              id: p.id,
              seatNumber: p.seatNumber,
              name: p.name,
              avatarId: p.avatarId ?? peer?.avatarId ?? getDefaultAvatarId(p.seatNumber - 1),
              alive: p.alive,
              isHost: peer?.peerId === 'HOST',
              connected: peer?.connected ?? false,
              mayorRevealed: p.mayorRevealed,
              ghostVoteUsed: p.ghostVoteUsed,
              profileId: peer?.profileId,
              eliminatedRound: p.eliminatedRound,
              eliminationOrder: p.eliminationOrder,
              revealedRole: getPublicRevealedRole(
                p,
                isGameOver,
                hs.settings.revealEliminatedRole
              ),
              revealedLastWill: !p.alive && p.lastWill ? p.lastWill : undefined,
            };
          });

    if (isGameOver && hs.winner) {
      const key = `${hs.roomCode}_${hs.round}_${hs.winner.type}_${hs.players.length}`;
      if (recordedGameOverKeyRef.current !== key) {
        recordedGameOverKeyRef.current = key;
        sessionLeaderboardRef.current = recordRoundInSessionLeaderboard(
          sessionLeaderboardRef.current,
          {
            players: hs.players,
            winner: hs.winner,
          }
        );
      }
    } else if (hs.stage === 'role_reveal') {
      recordedGameOverKeyRef.current = null;
    }

    const sessionHighlights = computeSessionHighlights(sessionLeaderboardRef.current);
    hs.seq += 1;

    return {
      roomCode: hs.roomCode,
      matchId: hs.matchId,
      seq: hs.seq,
      hostId: hostPlayerId,
      playMode: hs.playMode,
      nightStepTimeoutSec: hs.nightStepTimeoutSec,
      nightStepEndsAt: hs.nightStepEndsAt,
      stage: hs.stage,
      round: hs.round,
      settings: hs.settings,
      players: publicPlayers,
      activeNightStep: hs.activeNightStep,
      narratorCaption: hs.narratorCaption,
      discussionEndsAt: hs.discussionEndsAt,
      defenseTimer: hs.defenseTimer,
      activeChaosEvent: hs.activeChaosEvent,
      lastDoctorTargetId: hs.lastDoctorTargetId,
      lastMutedTargetId: hs.lastMutedTargetId,
      mutedPlayerIdToday: hs.mutedPlayerIdToday,
      runoffCandidateIds: hs.runoffCandidateIds,
      lastNightOutcome: hs.lastNightOutcome,
      lastVoteOutcome: hs.lastVoteOutcome,
      pendingHunterId: hs.pendingHunterId,
      votedPlayerIds: hs.votes.map((v) => v.voterId),
      readyPlayerIds: Array.from(hs.readyPlayerIds),
      history: hs.history,
      winner: hs.winner,
      sessionRoundsCompleted: sessionLeaderboardRef.current.roundsCompleted,
      sessionHighlights,
    };
  };

  const persistHostState = () => {
    const hs = hostStateRef.current;
    if (!hs.roomCode || hs.peers.length === 0) return;
    saveHostRoomSnapshot({
      roomCode: hs.roomCode,
      playMode: hs.playMode,
      nightStepTimeoutSec: hs.nightStepTimeoutSec,
      nextPlayerSeq: hs.nextPlayerSeq,
      peers: hs.peers.map((p) => ({
        peerId: p.peerId,
        playerId: p.playerId,
        name: p.name,
        connected: p.connected,
        profileId: p.profileId,
      })),
      settings: hs.settings,
      players: hs.players,
      stage: hs.stage,
      round: hs.round,
      activeNightStep: hs.activeNightStep,
      narratorCaption: hs.narratorCaption,
      discussionEndsAt: hs.discussionEndsAt,
      defenseTimer: hs.defenseTimer,
      activeChaosEvent: hs.activeChaosEvent,
      lastDoctorTargetId: hs.lastDoctorTargetId,
      lastMutedTargetId: hs.lastMutedTargetId,
      mutedPlayerIdToday: hs.mutedPlayerIdToday,
      runoffCandidateIds: hs.runoffCandidateIds,
      lastNightOutcome: hs.lastNightOutcome,
      lastVoteOutcome: hs.lastVoteOutcome,
      pendingHunterId: hs.pendingHunterId,
      readyPlayerIds: Array.from(hs.readyPlayerIds),
      history: hs.history,
      winner: hs.winner,
      ghostLiveFeed: hs.ghostLiveFeed,
      deadChat: hs.deadChat,
      unlockedGhostIds: Array.from(hs.unlockedGhostIds),
      publicChat: hs.publicChat,
      mafiaChat: hs.mafiaChat,
      ghostChat: hs.ghostChat,
    });
  };

  const buildCurrentPublicTvState = (snap: RoomPublicSnapshot): PublicTvState => {
    const hs = hostStateRef.current;
    return buildPublicTvState({
      snapshot: snap,
      joinUrl: `${PUBLIC_WEB_URL}?room=${snap.roomCode}`,
      votes: hs.votes,
      fullPlayersForGameOver: snap.stage === 'game_over' ? hs.players : undefined,
    });
  };

  const broadcastState = () => {
    const snap = buildSnapshot();
    setSnapshot(snap);
    hostCtrlRef.current?.broadcast({ type: 'state', snapshot: snap });
    const tvStatePacket = buildCurrentPublicTvState(snap);
    // Always broadcast strictly-public TV state on dedicated /tv topic so TVs NEVER stall on lobby
    hostCtrlRef.current?.broadcastTv({
      type: 'PUBLIC_TV_STATE',
      state: tvStatePacket,
    });
    const hs = hostStateRef.current;
    const connectedTvs = hs.tvDisplays.filter((t) => t.connected);
    if (connectedTvs.length > 0) {
      for (const tv of connectedTvs) {
        hostCtrlRef.current?.sendTo(tv.peerId, {
          type: 'PUBLIC_TV_STATE',
          state: tvStatePacket,
        });
      }
    }
    persistHostState();
  };

  const hostPlayNarratorClip = async (clipId: NarratorClipId): Promise<void> => {
    const hs = hostStateRef.current;
    const connectedTvs = hs.tvDisplays.filter((t) => t.connected);
    const requestId = `nr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const audioPacket: HostToClientMsg = {
      type: 'NARRATOR_PLAY',
      clipId,
      requestId,
      timestamp: Date.now(),
    };
    const muteLocalForTv = shouldMuteHostLocalNarrator(
      hs.playMode,
      connectedTvs.length,
      hostOverridePlayLocalRef.current
    );
    const waitTvPromise =
      muteLocalForTv && connectedTvs.length > 0 && voiceEnabledRef.current
        ? waitForTvNarratorAck({
            requestId,
            registerWaiter: (id, resolve) => tvNarratorWaitersRef.current.set(id, resolve),
            clearWaiter: (id) => tvNarratorWaitersRef.current.delete(id),
            fallbackMs: 9500,
          })
        : null;

    if (shouldBroadcastNarratorAudio(hs.playMode, voiceEnabledRef.current)) {
      hostCtrlRef.current?.broadcast(audioPacket);
    } else if (shouldSendNarratorToTv(connectedTvs.length, voiceEnabledRef.current)) {
      for (const tv of connectedTvs) {
        hostCtrlRef.current?.sendTo(tv.peerId, audioPacket);
      }
    }

    if (voiceEnabledRef.current && !localNarratorMutedRef.current && !muteLocalForTv) {
      await playNarratorClip(clipId);
    } else if (waitTvPromise) {
      await waitTvPromise;
    } else if (voiceEnabledRef.current) {
      await sleep(5500);
    }
  };

  const hostPlayNarratorSequence = async (
    clips: NarratorClipId[],
    gapMs = 500
  ): Promise<void> => {
    const hs = hostStateRef.current;
    const connectedTvs = hs.tvDisplays.filter((t) => t.connected);
    const requestId = `nrs_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const audioPacket: HostToClientMsg = {
      type: 'NARRATOR_PLAY',
      sequence: clips,
      gapMs,
      requestId,
      timestamp: Date.now(),
    };
    const muteLocalForTv = shouldMuteHostLocalNarrator(
      hs.playMode,
      connectedTvs.length,
      hostOverridePlayLocalRef.current
    );
    const waitTvPromise =
      muteLocalForTv && connectedTvs.length > 0 && voiceEnabledRef.current
        ? waitForTvNarratorAck({
            requestId,
            registerWaiter: (id, resolve) => tvNarratorWaitersRef.current.set(id, resolve),
            clearWaiter: (id) => tvNarratorWaitersRef.current.delete(id),
            fallbackMs: Math.max(9500, clips.length * 8500),
          })
        : null;

    if (shouldBroadcastNarratorAudio(hs.playMode, voiceEnabledRef.current)) {
      hostCtrlRef.current?.broadcast(audioPacket);
    } else if (shouldSendNarratorToTv(connectedTvs.length, voiceEnabledRef.current)) {
      for (const tv of connectedTvs) {
        hostCtrlRef.current?.sendTo(tv.peerId, audioPacket);
      }
    }

    if (voiceEnabledRef.current && !localNarratorMutedRef.current && !muteLocalForTv) {
      await playNarratorSequence(clips, gapMs);
    } else if (waitTvPromise) {
      await waitTvPromise;
    }
  };

  const hostStopNarrator = () => {
    stopNarrator();
    for (const resolve of tvNarratorWaitersRef.current.values()) {
      resolve();
    }
    tvNarratorWaitersRef.current.clear();
    const hs = hostStateRef.current;
    if (hs.playMode === 'remote') {
      hostCtrlRef.current?.broadcast({ type: 'NARRATOR_STOP' });
    } else {
      for (const tv of hs.tvDisplays) {
        if (tv.connected) {
          hostCtrlRef.current?.sendTo(tv.peerId, { type: 'NARRATOR_STOP' });
        }
      }
    }
  };

  const relayChatMessage = (message: RoomChatMessage) => {
    const hs = hostStateRef.current;
    if (message.channel === 'public') {
      hs.publicChat = [...hs.publicChat.slice(-99), message];
    } else if (message.channel === 'mafia') {
      hs.mafiaChat = [...hs.mafiaChat.slice(-99), message];
    } else {
      hs.ghostChat = [...hs.ghostChat.slice(-99), message];
    }

    const recipients =
      hs.stage === 'lobby'
        ? hs.peers.map((p) => p.playerId)
        : getAuthorizedChatRecipientIds(message.channel, hs.players);

    for (const recipientId of recipients) {
      const peer = hs.peers.find((x) => x.playerId === recipientId);
      if (!peer) continue;
      if (peer.peerId === 'HOST') {
        if (message.channel === 'public') setPublicChat([...hs.publicChat]);
        else if (message.channel === 'mafia') setMafiaChat([...hs.mafiaChat]);
        else setGhostChat([...hs.ghostChat]);
      } else if (peer.connected) {
        hostCtrlRef.current?.sendTo(peer.peerId, { type: 'chat_msg', message });
      }
    }
    persistHostState();
  };

  const broadcastMafiaDrafts = () => {
    const hs = hostStateRef.current;
    const mafiaIds = getAuthorizedChatRecipientIds('mafia', hs.players);
    for (const recipientId of mafiaIds) {
      const peer = hs.peers.find((x) => x.playerId === recipientId);
      if (!peer) continue;
      if (peer.peerId === 'HOST') {
        setMafiaDrafts({ ...hs.mafiaDrafts });
      } else if (peer.connected) {
        hostCtrlRef.current?.sendTo(peer.peerId, {
          type: 'mafia_drafts',
          drafts: hs.mafiaDrafts,
        });
      }
    }
  };

  const pushGhostFeed = (text: string) => {
    const hs = hostStateRef.current;
    hs.ghostLiveFeed.push(text);
    for (const p of hs.players) {
      if (p.alive) continue;
      const peer = hs.peers.find((x) => x.playerId === p.id);
      if (peer?.peerId === 'HOST') {
        setGhostLiveFeed([...hs.ghostLiveFeed]);
      } else if (peer && peer.connected) {
        hostCtrlRef.current?.sendTo(peer.peerId, { type: 'ghost_feed_item', text });
      }
    }
  };

  const sendGhostRevealToPlayer = (playerId: string) => {
    const hs = hostStateRef.current;
    const player = hs.players.find((p) => p.id === playerId);
    if (!player || player.alive) return;
    if (!hs.settings.ghostRevealEnabled) return;
    const allRoles: GhostRoleEntry[] = hs.players.map((p) => ({
      id: p.id,
      name: p.name,
      role: p.role,
      alive: p.alive,
    }));
    const peer = hs.peers.find((x) => x.playerId === playerId);
    if (peer?.peerId === 'HOST') {
      setGhostRoles(allRoles);
      setGhostLiveFeed([...hs.ghostLiveFeed]);
      setDeadChat([...hs.deadChat]);
    } else if (peer && peer.connected) {
      hostCtrlRef.current?.sendTo(peer.peerId, {
        type: 'ghost_reveal',
        allRoles,
        liveFeed: hs.ghostLiveFeed,
        deadChat: hs.deadChat,
      });
    }
  };

  const broadcastDeadChat = (message: DeadChatMessage) => {
    const hs = hostStateRef.current;
    hs.deadChat.push(message);
    for (const p of hs.players) {
      if (p.alive) continue;
      const peer = hs.peers.find((x) => x.playerId === p.id);
      if (peer?.peerId === 'HOST') {
        setDeadChat([...hs.deadChat]);
      } else if (peer && peer.connected) {
        hostCtrlRef.current?.sendTo(peer.peerId, { type: 'dead_chat_msg', message });
      }
    }
  };

  const getActiveStepsForNight = (
    players: Player[],
    round: number,
    revealEliminatedRole = true
  ): NightRoleStepId[] => {
    const steps: NightRoleStepId[] = ['mafia'];
    // If eliminated roles are publicly revealed, skip calling roles whose owners are all dead
    const sourcePlayers = revealEliminatedRole ? getAlivePlayers(players) : players;
    const activeRoles = new Set(sourcePlayers.map((p) => p.role));
    if (activeRoles.has('silencer')) steps.push('silencer');
    if (activeRoles.has('muter')) steps.push('muter');
    if (activeRoles.has('spy')) steps.push('spy');
    if (activeRoles.has('serial_killer')) steps.push('serial_killer');
    const aliveSniper = getAlivePlayers(players).find(
      (p) => p.role === 'sniper' && !p.sniperShotUsed
    );
    if (aliveSniper) steps.push('sniper');
    if (activeRoles.has('doctor')) steps.push('doctor');
    if (activeRoles.has('bodyguard')) steps.push('bodyguard');
    if (activeRoles.has('detective')) steps.push('detective');
    if (activeRoles.has('gambler') && round === 1) steps.push('gambler');
    return steps;
  };

  const hasAliveActorForStep = (players: Player[], step: NightRoleStepId): boolean => {
    const alive = getAlivePlayers(players);
    if (step === 'mafia') return alive.some((p) => p.role === 'mafia' || p.role === 'godfather');
    if (step === 'sniper') return alive.some((p) => p.role === 'sniper' && !p.sniperShotUsed);
    return alive.some((p) => p.role === step);
  };

  const runAutomatedNightSequence = async () => {
    // Single-flight guard scoped to current matchId so stale prior rounds never block Round 2
    const hs = hostStateRef.current;
    const myMatchId = hs.matchId;
    if (nightSequenceRunningRef.current && nightSequenceMatchIdRef.current === myMatchId) return;
    nightSequenceRunningRef.current = true;
    nightSequenceMatchIdRef.current = myMatchId;
    try {
      hs.stage = 'night';
      hs.defenseTimer = null;
      hs.activeChaosEvent = null;
      hs.nightActions = createEmptyNightActions();
      hs.activeNightStep = null;
      hs.narratorCaption = getNarratorCaption('night_start', hs.settings.narratorStyle);
      broadcastState();
      pushGhostFeed(`بدأت الليلة ${hs.round}`);

      if (voiceEnabledRef.current) {
        await hostPlayNarratorClip('night_start');
        if (hs.matchId !== myMatchId || hs.stage !== 'night') return;
        await sleep(1500);
      } else {
        await sleep(1400);
      }
      if (hs.matchId !== myMatchId || hs.stage !== 'night') return;

      const steps = getActiveStepsForNight(
        hs.players,
        hs.round,
        hs.settings.revealEliminatedRole
      );

      for (const step of steps) {
        if (hs.matchId !== myMatchId || hs.stage !== 'night') return;

        hs.activeNightStep = step;
        hs.mafiaDrafts = {};
        setMafiaDrafts({});
        const stepTimeoutMs =
          hs.playMode === 'remote' ? hs.nightStepTimeoutSec * 1000 : 45000;
        hs.nightStepEndsAt =
          hs.playMode === 'remote' ? Date.now() + stepTimeoutMs : null;
        hs.narratorCaption = getNarratorCaption(stepWakeClip(step), hs.settings.narratorStyle);

        const actorAlive = hasAliveActorForStep(hs.players, step);
        let broadcastSent = false;
        await runRoomNightStepWithAudio({
          step,
          actorAlive,
          voiceEnabled: voiceEnabledRef.current,
          timeoutMs: stepTimeoutMs,
          registerActionResolver: (resolve) => {
            hs.nightStepDoneResolver = resolve;
            if (!broadcastSent) {
              broadcastSent = true;
              broadcastState();
            }
          },
          clearActionResolver: (resolve) => {
            if (hs.nightStepDoneResolver === resolve) {
              hs.nightStepDoneResolver = null;
            }
          },
          playWakeClip: () => {
            if (!broadcastSent) {
              broadcastSent = true;
              broadcastState();
            }
            return hostPlayNarratorClip(stepWakeClip(step));
          },
        });
        if (!broadcastSent && hs.matchId === myMatchId) {
          broadcastState();
        }

        if (hs.matchId !== myMatchId || hs.stage !== 'night') return;

        hs.activeNightStep = null;
        hs.nightStepEndsAt = null;
        hs.mafiaDrafts = {};
        setMafiaDrafts({});
        hs.narratorCaption = getNarratorCaption(stepSleepClip(step), hs.settings.narratorStyle);
        broadcastState();

        if (voiceEnabledRef.current) {
          // Brief calm gap after wake clip completes, then play full sleep clip + 1.5s safety pause
          await sleep(250);
          if (hs.matchId !== myMatchId || hs.stage !== 'night') return;
          await hostPlayNarratorClip(stepSleepClip(step));
          if (hs.matchId !== myMatchId || hs.stage !== 'night') return;
          // Tail buffer + calm eyes-closed safety pause (1.5s) before next role OR before Dawn
          await sleep(1500);
        } else {
          await sleep(900);
        }
        if (hs.matchId !== myMatchId || hs.stage !== 'night') return;
      }

      if (hs.matchId !== myMatchId || hs.stage !== 'night') return;

      // Resolve night & announce morning (ALWAYS enter night_result even if Host is a Ghost!)
      const resolved = resolveNightPhase({
        phase: 'night',
        round: hs.round,
        settings: hs.settings,
        players: hs.players,
        currentTurnIndex: 0,
        nightActions: hs.nightActions,
        lastDoctorTargetId: hs.lastDoctorTargetId,
        lastMutedTargetId: hs.lastMutedTargetId,
        mutedPlayerIdToday: null,
        activeChaosEvent: null,
        lastNightOutcome: null,
        dayVotes: [],
        runoffCandidateIds: null,
        lastVoteOutcome: null,
        pendingHunterId: null,
        history: hs.history,
        correctMafiaVoterIds: [],
        winner: null,
      });

      if (hs.matchId !== myMatchId) return;

      hs.players = resolved.players;
      hs.lastDoctorTargetId = hs.nightActions.doctorTargetId ?? null;
      hs.lastMutedTargetId = resolved.outcome.mutedPlayerId ?? null;
      hs.mutedPlayerIdToday = resolved.outcome.mutedPlayerId ?? null;
      hs.activeChaosEvent = resolved.outcome.chaosEvent ?? null;
      hs.lastNightOutcome = resolved.outcome;
      hs.history = appendRoundLog(hs.history, hs.round, resolved.outcome.timelineEvents);
      hs.winner = resolved.winner;
      hs.stage = 'night_result';
      nightResultShownAtRef.current = Date.now();
      hs.narratorCaption = getNarratorCaption('morning_wake', hs.settings.narratorStyle);
      broadcastState();
      for (const id of hs.unlockedGhostIds) {
        sendGhostRevealToPlayer(id);
      }
      pushGhostFeed(`صباح الجولة ${hs.round}: ${resolved.outcome.summaryLines.join(' — ')}`);

      if (voiceEnabledRef.current) {
        const dawnQueue: NarratorClipId[] = resolved.outcome.mutedPlayerId
          ? ['morning_wake', 'morning_muted']
          : ['morning_wake'];
        await hostPlayNarratorSequence(dawnQueue, 500);
      } else if (resolved.outcome.killedPlayerIds.length > 0) {
        playAlert();
      } else {
        playMorning();
      }
    } finally {
      if (nightSequenceMatchIdRef.current === myMatchId) {
        nightSequenceRunningRef.current = false;
        nightSequenceMatchIdRef.current = null;
      }
    }
  };

  const finalizeDayVotingHost = () => {
    const hs = hostStateRef.current;
    const resolved = resolveDayVotes(
      {
        phase: 'voting',
        round: hs.round,
        settings: hs.settings,
        players: hs.players,
        currentTurnIndex: 0,
        nightActions: createEmptyNightActions(),
        lastDoctorTargetId: hs.lastDoctorTargetId,
        lastMutedTargetId: hs.lastMutedTargetId,
        mutedPlayerIdToday: hs.mutedPlayerIdToday,
        activeChaosEvent: hs.activeChaosEvent,
        lastNightOutcome: hs.lastNightOutcome,
        dayVotes: hs.votes,
        runoffCandidateIds: hs.runoffCandidateIds,
        lastVoteOutcome: null,
        pendingHunterId: null,
        history: hs.history,
        correctMafiaVoterIds: [],
        winner: null,
      },
      hs.votes,
      false,
      hs.runoffCandidateIds !== null
    );

    hs.players = resolved.players;
    hs.votes = [];
    hs.runoffCandidateIds = resolved.outcome.runoffRequired
      ? resolved.outcome.tiedCandidateIds
      : null;
    hs.lastVoteOutcome = resolved.outcome;
    hs.history = appendRoundLog(hs.history, hs.round, resolved.outcome.timelineEvents);
    hs.pendingHunterId = resolved.pendingHunterId;
    hs.winner = resolved.winner;
    hs.stage = 'vote_result';
    broadcastState();
    for (const id of hs.unlockedGhostIds) {
      sendGhostRevealToPlayer(id);
    }
    if (resolved.outcome.eliminatedPlayerId) {
      const elim = hs.players.find((p) => p.id === resolved.outcome.eliminatedPlayerId);
      if (elim) pushGhostFeed(`نتيجة التصويت: تم إقصاء ${elim.name}`);
    } else {
      pushGhostFeed('نتيجة التصويت: لم يُقصَ أحد');
    }
  };

  const handleHostForceSkipNightStep = () => {
    const hs = hostStateRef.current;
    const resolver = hs.nightStepDoneResolver;
    hs.nightStepDoneResolver = null;
    resolver?.();
  };
  const handleHostActionFromPlayer = (playerId: string, msg: ClientToHostMsg) => {
    const hs = hostStateRef.current;

    if (msg.type === 'select_avatar') {
      const valid = NOIR_AVATARS.some((a) => a.id === msg.avatarId);
      if (!valid) return;
      const peer = hs.peers.find((x) => x.playerId === playerId);
      if (peer) peer.avatarId = msg.avatarId;
      const player = hs.players.find((x) => x.id === playerId);
      if (player) player.avatarId = msg.avatarId;
      broadcastState();
      return;
    }

    if (msg.type === 'mayor_reveal' && (hs.stage === 'discussion' || hs.stage === 'voting')) {
      const res = revealMayorIdentity(hs.players, playerId);
      if (!res.revealed) return;
      hs.players = res.players;
      const mayor = hs.players.find((p) => p.id === playerId);
      if (res.timelineEvent) {
        hs.history = appendRoundLog(hs.history, hs.round, [res.timelineEvent]);
        pushGhostFeed(res.timelineEvent);
      }
      if (mayor) {
        playGavelReveal();
        setMayorBanner(`كشف ${mayor.name} هويته كعمدة للمدينة — صوته يُحسب بصوتين!`);
        window.setTimeout(() => setMayorBanner(null), 5000);
        const evt: HostToClientMsg = {
          type: 'MAYOR_REVEALED_EVENT',
          playerId: mayor.id,
          playerName: mayor.name,
        };
        for (const p of hs.peers) {
          if (p.peerId !== 'HOST' && p.connected) {
            hostCtrlRef.current?.sendTo(p.peerId, evt);
          }
        }
        for (const tv of hs.tvDisplays) {
          if (tv.connected) {
            hostCtrlRef.current?.sendTo(tv.peerId, evt);
          }
        }
      }
      broadcastState();
      return;
    }

    if (msg.type === 'send_reaction' && hs.stage === 'discussion') {
      const label = LIVE_REACTION_LABELS[msg.reactionId];
      if (!label) return;
      const now = Date.now();
      const prevAt = reactionCooldownMapRef.current.get(playerId) ?? 0;
      if (now - prevAt < 2800) return;
      reactionCooldownMapRef.current.set(playerId, now);
      const reaction: LiveReactionEvent = {
        id: `rx_${now}_${Math.random().toString(36).slice(2, 6)}`,
        reactionId: msg.reactionId,
        label,
        timestamp: now,
      };
      pushLocalLiveReaction(reaction);
      for (const tv of hs.tvDisplays) {
        if (tv.connected) {
          hostCtrlRef.current?.sendTo(tv.peerId, { type: 'TV_REACTION', reaction });
        }
      }
      return;
    }

    if (msg.type === 'set_last_will') {
      const player = hs.players.find((p) => p.id === playerId && p.alive);
      if (player) {
        player.lastWill = msg.text.trim().slice(0, 140);
      }
      return;
    }

    if (msg.type === 'ghost_unlock') {
      const player = hs.players.find((p) => p.id === playerId && !p.alive);
      if (!player) return;
      hs.unlockedGhostIds.add(playerId);
      sendGhostRevealToPlayer(playerId);
      return;
    }

    if (msg.type === 'dead_chat') {
      const player = hs.players.find((p) => p.id === playerId && !p.alive);
      const cleanText = msg.text.trim().slice(0, 120);
      if (!player || !cleanText) return;
      const now = Date.now();
      const id = `dc_${now}_${Math.random().toString(36).slice(2, 6)}`;
      broadcastDeadChat({
        id,
        senderName: player.name,
        text: cleanText,
        timestamp: now,
      });
      relayChatMessage({
        id,
        channel: 'ghost',
        senderId: player.id,
        senderName: player.name,
        text: cleanText,
        timestamp: now,
      });
      return;
    }

    if (msg.type === 'chat_send') {
      const cleanText = msg.text.trim().slice(0, 140);
      if (!cleanText) return;
      if (!checkChatRateLimit(playerId)) return;

      const lobbyPeer = hs.peers.find((p) => p.playerId === playerId);
      const playerObj =
        hs.stage === 'lobby'
          ? lobbyPeer
            ? { id: lobbyPeer.playerId, name: lobbyPeer.name, role: 'citizen' as RoleId, alive: true }
            : null
          : hs.players.find((p) => p.id === playerId) ?? null;

      if (!playerObj) return;

      const perm = canPlayerSendChat(msg.channel, {
        playMode: hs.playMode,
        stage: hs.stage,
        activeNightStep: hs.activeNightStep,
        player: playerObj,
        mutedPlayerIdToday: hs.mutedPlayerIdToday,
        defenseTimer: hs.defenseTimer,
      });
      if (!perm.allowed) return;

      const now = Date.now();
      const id = `ch_${now}_${Math.random().toString(36).slice(2, 6)}`;
      relayChatMessage({
        id,
        channel: msg.channel,
        senderId: playerObj.id,
        senderName: playerObj.name,
        text: cleanText,
        timestamp: now,
      });
      if (msg.channel === 'ghost') {
        broadcastDeadChat({
          id,
          senderName: playerObj.name,
          text: cleanText,
          timestamp: now,
        });
      }
      return;
    }

    if (msg.type === 'mafia_draft_target') {
      if (hs.playMode !== 'remote' || hs.stage !== 'night' || hs.activeNightStep !== 'mafia') {
        return;
      }
      const actor = hs.players.find((p) => p.id === playerId && p.alive && isMafiaTeam(p.role));
      if (!actor) return;
      const cleanIds = Array.isArray(msg.targetIds)
        ? msg.targetIds.filter((id) => typeof id === 'string').slice(0, 2)
        : [];
      hs.mafiaDrafts[actor.id] = {
        playerName: actor.name,
        targetIds: cleanIds,
      };
      broadcastMafiaDrafts();
      return;
    }

    if (msg.type === 'ready_role' && hs.stage === 'role_reveal') {
      hs.readyPlayerIds.add(playerId);
      broadcastState();
      if (hs.readyPlayerIds.size >= hs.players.length) {
        runAutomatedNightSequence();
      }
      return;
    }

    if (msg.type === 'night_action' && hs.stage === 'night' && hs.activeNightStep === msg.step) {
      const actor = hs.players.find((p) => p.id === playerId && p.alive);
      if (!canPlayerPerformNightStep(actor, msg.step)) return;
      if (!actor) return;

      const aliveIds = new Set(getAlivePlayers(hs.players).map((p) => p.id));
      const mafiaIds = new Set(
        hs.players.filter((p) => isMafiaTeam(p.role)).map((p) => p.id)
      );
      const safeTargets = sanitizeNightActionTargets({
        step: msg.step,
        rawTargets: Array.isArray(msg.targets) ? msg.targets : [],
        actorId: actor.id,
        maxKills: hs.settings.killsPerNight,
        allowDoctorSelfSave: hs.settings.allowDoctorSelfSave,
        lastDoctorTargetId: hs.lastDoctorTargetId,
        preventConsecutiveDoctorSave: hs.settings.preventConsecutiveDoctorSave,
        lastMutedTargetId: hs.lastMutedTargetId,
        alivePlayerIds: aliveIds,
        mafiaPlayerIds: mafiaIds,
        allowSelfAndAllyTargeting: hs.settings.allowSelfAndAllyTargeting !== false,
        spyChoice: msg.spyChoice,
      });
      const isMafiaSkip = msg.step === 'mafia' && Boolean(msg.skipKill);
      if (safeTargets.length === 0 && msg.step !== 'sniper' && !isMafiaSkip) return;

      const targetNames = (ids: string[]) =>
        ids
          .map((id) => hs.players.find((p) => p.id === id)?.name)
          .filter(Boolean)
          .join(' و ');

      if (msg.step === 'mafia') {
        if (isMafiaSkip) {
          hs.nightActions.mafiaTargets = [];
          hs.nightActions.mafiaSkippedKill = true;
          hs.nightActions.mafiaActorId = actor.id;
          pushGhostFeed('اختارت المافيا الصمت وتخطي القتل هذه الليلة');
        } else {
          hs.nightActions.mafiaTargets = safeTargets;
          hs.nightActions.mafiaSkippedKill = false;
          hs.nightActions.mafiaActorId = actor.id;
          pushGhostFeed(`المافيا استهدفت: ${targetNames(safeTargets)}`);
        }
      } else if (msg.step === 'silencer') {
        hs.nightActions.silencerTargetId = safeTargets[0];
        if (hs.nightActions.mafiaTargets.length === 0 && !hs.nightActions.mafiaSkippedKill) {
          hs.nightActions.mafiaTargets = [safeTargets[0]];
        }
        pushGhostFeed(`المُعطّل عطّل قدرة: ${targetNames([safeTargets[0]])}`);
      } else if (msg.step === 'muter') {
        hs.nightActions.muterTargetId = safeTargets[0];
        hs.nightActions.muterActorId = actor.id;
        pushGhostFeed(`المُخرِس أخرس: ${targetNames([safeTargets[0]])}`);
      } else if (msg.step === 'serial_killer') {
        hs.nightActions.serialKillerTargetId = safeTargets[0];
        pushGhostFeed(`القاتل المتسلسل استهدف: ${targetNames([safeTargets[0]])}`);
      } else if (msg.step === 'sniper') {
        if (safeTargets.length > 0) {
          hs.nightActions.sniperTargetId = safeTargets[0];
          pushGhostFeed(`القنّاص استهدف: ${targetNames([safeTargets[0]])}`);
        } else {
          pushGhostFeed('احتفظ القنّاص برصاصته لهذه الليلة');
        }
      } else if (msg.step === 'spy') {
        hs.nightActions.spyChoice = msg.spyChoice;
        if (msg.spyChoice === 'kill') {
          hs.nightActions.mafiaTargets = safeTargets.slice(0, hs.settings.killsPerNight);
          hs.nightActions.mafiaSkippedKill = false;
          hs.nightActions.mafiaActorId = actor.id;
          pushGhostFeed(`الجاسوس شارك في استهداف: ${targetNames(hs.nightActions.mafiaTargets)}`);
        } else if (msg.spyChoice === 'spy') {
          hs.nightActions.spyTargetId = safeTargets[0];
          const target = hs.players.find((p) => p.id === safeTargets[0]);
          if (target) {
            const info = inspectPlayerForSpy(target);
            pushGhostFeed(`الجاسوس فحص ${target.name} ← (${info.roleName})`);
            const fb = {
              title: `دور ${target.name}: ${info.roleName}`,
              detail: info.teamLabel,
              isAlert: false,
            };
            const peer = hs.peers.find((x) => x.playerId === playerId);
            if (peer?.peerId === 'HOST') {
              setPrivateFeedback(fb);
            } else if (peer) {
              hostCtrlRef.current?.sendTo(peer.peerId, { type: 'private_feedback', ...fb });
            }
          }
        }
      } else if (msg.step === 'doctor') {
        hs.nightActions.doctorTargetId = safeTargets[0];
        pushGhostFeed(`الطبيب حمى: ${targetNames([safeTargets[0]])}`);
      } else if (msg.step === 'bodyguard') {
        hs.nightActions.bodyguardTargetId = safeTargets[0];
        pushGhostFeed(`الحارس راقب: ${targetNames([safeTargets[0]])}`);
      } else if (msg.step === 'detective') {
        hs.nightActions.detectiveTargetId = safeTargets[0];
        const target = hs.players.find((p) => p.id === safeTargets[0]);
        if (target) {
          const silenced = hs.nightActions.silencerTargetId === actor.id;
          const fb = silenced
            ? {
                title: 'تم تعطيل قدرتك الليلة',
                detail: 'عطّل المُعطّل تحقيقك هذه الليلة',
                isAlert: true,
              }
            : (() => {
                const res = inspectPlayerForDetective(target);
                return {
                  title: `نتيجة التحقيق: ${res.label}`,
                  detail: `اللاعب ${target.name} يظهر لك أنه ${res.label}`,
                  isAlert: res.isMafia,
                };
              })();
          pushGhostFeed(
            silenced
              ? `المحقق حاول فحص ${target.name} لكنه كان مُعطّلاً`
              : `المحقق فحص ${target.name} ← ${fb.title}`
          );
          const peer = hs.peers.find((x) => x.playerId === playerId);
          if (peer?.peerId === 'HOST') {
            setPrivateFeedback(fb);
          } else if (peer) {
            hostCtrlRef.current?.sendTo(peer.peerId, { type: 'private_feedback', ...fb });
          }
        }
      } else if (msg.step === 'gambler') {
        actor.gamblerTargetId = safeTargets[0];
        pushGhostFeed(`المراهن راهن على: ${targetNames([safeTargets[0]])}`);
      }

      const resolver = hs.nightStepDoneResolver;
      hs.nightStepDoneResolver = null;
      resolver?.();
      return;
    }

    if (msg.type === 'cast_vote' && hs.stage === 'voting') {
      const voter = hs.players.find((p) => p.id === playerId);
      if (!voter) return;
      if (hs.votes.some((v) => v.voterId === playerId)) return;

      if (!voter.alive) {
        if (!canPlayerCastGhostVote(voter, hs.settings)) return;
        hs.votes.push({
          voterId: playerId,
          targetId: msg.targetId,
          weight: 1,
          isGhostVote: true,
        });
        broadcastState();
        return;
      }

      hs.votes.push({
        voterId: playerId,
        targetId: msg.targetId,
        weight: getEffectiveVoteWeight(voter),
        isGhostVote: false,
      });

      const aliveIds = new Set(getAlivePlayers(hs.players).map((p) => p.id));
      const aliveVotedCount = hs.votes.filter((v) => aliveIds.has(v.voterId)).length;
      if (aliveVotedCount < aliveIds.size) {
        broadcastState();
        return;
      }

      finalizeDayVotingHost();
      return;
    }

    if (msg.type === 'hunter_shoot' && hs.stage === 'hunter_revenge' && hs.pendingHunterId === playerId) {
      const resolved = resolveHunterRevenge(
        {
          phase: 'hunter_revenge',
          round: hs.round,
          settings: hs.settings,
          players: hs.players,
          currentTurnIndex: 0,
          nightActions: createEmptyNightActions(),
          lastDoctorTargetId: hs.lastDoctorTargetId,
          lastMutedTargetId: hs.lastMutedTargetId,
          mutedPlayerIdToday: hs.mutedPlayerIdToday,
          activeChaosEvent: hs.activeChaosEvent,
          lastNightOutcome: hs.lastNightOutcome,
          dayVotes: [],
          runoffCandidateIds: null,
          lastVoteOutcome: hs.lastVoteOutcome,
          pendingHunterId: hs.pendingHunterId,
          history: hs.history,
          correctMafiaVoterIds: [],
          winner: null,
        },
        msg.targetId
      );
      hs.players = resolved.players;
      hs.history = appendRoundLog(hs.history, hs.round, resolved.timelineEvents);
      hs.pendingHunterId = null;
      hs.winner = resolved.winner;
      if (resolved.winner) {
        hs.stage = 'game_over';
        playVictory();
        broadcastState();
      } else {
        hs.round += 1;
        runAutomatedNightSequence();
      }
    }
  };

  const handleStartHost = (
    takeoverSnapshot?: RoomPublicSnapshot,
    restoredHost?: PersistedHostSnapshot
  ) => {
    unlockNarratorAudio();
    destroyActiveControllers();
    const cleanName = resolveRoomHostName({
      inputName: myName,
      savedName: loadSavedDisplayName(),
      profileName: socialProfileRef.current?.display_name,
      fallback: 'لاعب 1',
    });
    if (!isPlaceholderDisplayName(cleanName) && !myName.trim()) {
      setMyName(cleanName);
    }
    setErrorMsg(null);
    setConnecting(!takeoverSnapshot && !restoredHost);

    if (!takeoverSnapshot && !restoredHost) {
      connectTimeoutRef.current = window.setTimeout(() => {
        destroyActiveControllers();
        setConnecting(false);
        setErrorMsg('تعذّر الاتصال — تأكد من الاتصال بالإنترنت ثم اضغط إعادة المحاولة');
      }, 10000);
    }

    const ctrl = createHostRoom({
      onOpen: (code) => {
        clearConnectTimeout();
        setConnecting(false);
        const hs = hostStateRef.current;
        hs.roomCode = code;
        if (restoredHost) {
          hs.playMode = restoredHost.playMode;
          hs.nightStepTimeoutSec = restoredHost.nightStepTimeoutSec;
          hs.nightStepEndsAt = null;
          hs.nextPlayerSeq = restoredHost.nextPlayerSeq;
          hs.peers = restoredHost.peers.map((p) => ({
            ...p,
            lastSeen: Date.now(),
          }));
          hs.settings = restoredHost.settings;
          hs.players = restoredHost.players;
          hs.stage = restoredHost.stage;
          hs.round = restoredHost.round;
          hs.activeNightStep = restoredHost.activeNightStep;
          hs.narratorCaption = restoredHost.narratorCaption;
          hs.discussionEndsAt = restoredHost.discussionEndsAt;
          hs.defenseTimer = restoredHost.defenseTimer;
          hs.activeChaosEvent = restoredHost.activeChaosEvent;
          hs.lastDoctorTargetId = restoredHost.lastDoctorTargetId;
          hs.lastMutedTargetId = restoredHost.lastMutedTargetId;
          hs.mutedPlayerIdToday = restoredHost.mutedPlayerIdToday;
          hs.runoffCandidateIds = restoredHost.runoffCandidateIds;
          hs.lastNightOutcome = restoredHost.lastNightOutcome;
          hs.lastVoteOutcome = restoredHost.lastVoteOutcome;
          hs.pendingHunterId = restoredHost.pendingHunterId;
          hs.readyPlayerIds = new Set(restoredHost.readyPlayerIds);
          hs.history = restoredHost.history;
          hs.winner = restoredHost.winner;
          hs.ghostLiveFeed = restoredHost.ghostLiveFeed;
          hs.deadChat = restoredHost.deadChat;
          hs.unlockedGhostIds = new Set(restoredHost.unlockedGhostIds);
          hs.publicChat = restoredHost.publicChat;
          hs.mafiaChat = restoredHost.mafiaChat;
          hs.ghostChat = restoredHost.ghostChat;
          hs.mafiaDrafts = {};

          const hostPeer = hs.peers.find((p) => p.peerId === 'HOST');
          if (hostPeer && isPlaceholderDisplayName(hostPeer.name) && !isPlaceholderDisplayName(cleanName)) {
            hostPeer.name = cleanName;
            const hp = hs.players.find((p) => p.id === hostPeer.playerId);
            if (hp) hp.name = cleanName;
          }
          const hostPlayerId = hostPeer?.playerId ?? 'p_1';
          setMyPlayerId(hostPlayerId);
          setPublicChat([...hs.publicChat]);
          setMafiaChat([...hs.mafiaChat]);
          setGhostChat([...hs.ghostChat]);
          setDeadChat([...hs.deadChat]);
          setGhostLiveFeed([...hs.ghostLiveFeed]);
          if (hs.stage !== 'lobby') {
            const payload = buildPrivateRoleForPlayer(hs.players, hostPlayerId);
            if (payload) setPrivateRole(payload);
          }
          setEntryMode('host');
          setHostMigrationNotice('تمت استعادة الغرفة وحالتها المحفوظة بنجاح');
          window.setTimeout(() => setHostMigrationNotice(null), 4000);
          broadcastState();
        } else if (takeoverSnapshot && myPlayerId) {
          hs.playMode = takeoverSnapshot.playMode ?? 'in_person';
          hs.nightStepTimeoutSec = takeoverSnapshot.nightStepTimeoutSec ?? 30;
          hs.nightStepEndsAt = takeoverSnapshot.nightStepEndsAt ?? null;
          hs.stage = takeoverSnapshot.stage;
          hs.round = takeoverSnapshot.round;
          hs.settings = takeoverSnapshot.settings;
          hs.history = takeoverSnapshot.history;
          hs.winner = takeoverSnapshot.winner;
          hs.discussionEndsAt = takeoverSnapshot.discussionEndsAt;
          hs.defenseTimer = takeoverSnapshot.defenseTimer;
          hs.activeChaosEvent = takeoverSnapshot.activeChaosEvent;
          hs.lastDoctorTargetId = takeoverSnapshot.lastDoctorTargetId;
          hs.lastMutedTargetId = takeoverSnapshot.lastMutedTargetId;
          hs.mutedPlayerIdToday = takeoverSnapshot.mutedPlayerIdToday;
          hs.lastNightOutcome = takeoverSnapshot.lastNightOutcome;
          hs.lastVoteOutcome = takeoverSnapshot.lastVoteOutcome;
          hs.nextPlayerSeq = Math.max(20, takeoverSnapshot.players.length + 5);
          hs.peers = takeoverSnapshot.players
            .filter((p) => !p.isHost)
            .map((p) => ({
              peerId: p.id === myPlayerId ? 'HOST' : `migrated_${p.id}`,
              playerId: p.id,
              name: p.name,
              connected: true,
              lastSeen: Date.now(),
            }));
          hs.players = takeoverSnapshot.players
            .filter((p) => !p.isHost)
            .map((p) => ({
              id: p.id,
              seatNumber: p.seatNumber,
              name: p.name,
              role:
                p.id === myPlayerId && privateRole
                  ? privateRole.role
                  : p.revealedRole ?? 'citizen',
              alive: p.alive,
              eliminatedRound: p.eliminatedRound,
            }));
          setEntryMode('host');
          setHostMigrationNotice('انقطع المضيف السابق — انتقلت إدارة الغرفة إليك تلقائياً');
          window.setTimeout(() => setHostMigrationNotice(null), 5000);
          broadcastState();
        } else {
          hs.nextPlayerSeq = 2;
          hs.stage = 'lobby';
          hs.settings = createDefaultSettings();
          hs.publicChat = [];
          hs.mafiaChat = [];
          hs.ghostChat = [];
          hs.mafiaDrafts = {};
          setPublicChat([]);
          setMafiaChat([]);
          setGhostChat([]);
          setSeenChatIds(new Set());
          setMafiaDrafts({});
          hs.peers = [
            {
              peerId: 'HOST',
              playerId: 'p_1',
              name: cleanName,
              connected: true,
              profileId: socialProfileRef.current?.id,
            },
          ];
          syncMyNameToProfile(cleanName);
          setMyPlayerId('p_1');
          broadcastState();
        }

        const joinUrl = `${PUBLIC_WEB_URL}?room=${code}`;
        if (lastQrUrlRef.current !== joinUrl) {
          lastQrUrlRef.current = joinUrl;
          void import('qrcode')
            .then((m) =>
              m.default.toDataURL(joinUrl, {
                width: 196,
                margin: 1,
                color: { dark: '#0d0c0e', light: '#ffffff' },
              })
            )
            .then(setQrDataUrl)
            .catch(() => {});
        }
      },
      onClientMessage: (peerId, msg) => {
        const hs = hostStateRef.current;
        if (msg.type === 'NARRATOR_ENDED') {
          if (msg.requestId) {
            const waiter = tvNarratorWaitersRef.current.get(msg.requestId);
            if (waiter) {
              tvNarratorWaitersRef.current.delete(msg.requestId);
              waiter();
            }
          }
          return;
        }
        if (msg.type === 'JOIN_AS_TV' || msg.type === 'TV_SYNC_REQUEST') {
          // Strictly isolated from hs.peers and hs.players — TV NEVER gets a role or vote!
          const existingTv = hs.tvDisplays.find(
            (t) => t.peerId === peerId || (msg.tvId && t.tvId === msg.tvId)
          );
          const tvId = existingTv?.tvId ?? msg.tvId ?? `tv_${Date.now().toString(36)}`;
          if (existingTv) {
            existingTv.peerId = peerId;
            existingTv.connected = true;
            existingTv.lastSeen = Date.now();
          } else {
            hs.tvDisplays.push({
              peerId,
              tvId,
              connected: true,
              lastSeen: Date.now(),
            });
          }
          setTvDisplayCount(hs.tvDisplays.filter((t) => t.connected).length);
          const snap = buildSnapshot();
          ctrl.sendTo(peerId, {
            type: 'FULL_TV_SYNC',
            tvId,
            state: buildCurrentPublicTvState(snap),
          });
          return;
        }
        if (msg.type === 'join') {
          // Support seamless reconnect during an active match (even before stale WebRTC socket times out!)
          if (hs.stage !== 'lobby') {
            const trimmedName = msg.name.trim().toLowerCase();
            const match =
              (msg.reconnectPlayerId
                ? hs.peers.find(
                    (p) => p.playerId === msg.reconnectPlayerId && p.peerId !== 'HOST'
                  )
                : undefined) ??
              hs.peers.find(
                (p) =>
                  p.name.trim().toLowerCase() === trimmedName &&
                  p.peerId !== 'HOST'
              );

            if (!match) {
              ctrl.sendTo(peerId, {
                type: 'error',
                message: 'الجولة بدأت بالفعل — إذا خرجت بالغلط أدخل نفس اسمك للعودة لدورك',
              });
              return;
            }

            match.peerId = peerId;
            match.connected = true;
            match.lastSeen = Date.now();
            const snap = buildSnapshot();
            setSnapshot(snap);

            const playerObj = hs.players.find((p) => p.id === match.playerId);
            const privatePayload = playerObj
              ? buildPrivateRoleForPlayer(hs.players, playerObj.id) ?? undefined
              : undefined;
            const ghostRevealData =
              playerObj &&
              !playerObj.alive &&
              hs.settings.ghostRevealEnabled &&
              hs.unlockedGhostIds.has(playerObj.id)
                ? {
                    allRoles: hs.players.map((p) => ({
                      id: p.id,
                      name: p.name,
                      role: p.role,
                      alive: p.alive,
                    })),
                    liveFeed: hs.ghostLiveFeed,
                    deadChat: hs.deadChat,
                  }
                : undefined;

            // Atomic FULL_STATE_SYNC restores role, stage, and authorized chat histories seamlessly
            ctrl.sendTo(
              peerId,
              buildFullStateSyncMessage({
                playerId: match.playerId,
                player: playerObj,
                snapshot: snap,
                privateRole: privatePayload,
                publicChat: hs.publicChat,
                mafiaChat: hs.mafiaChat,
                ghostChat: hs.ghostChat,
                ghostReveal: ghostRevealData,
              })
            );
            broadcastState();
            return;
          }

          if (hs.peers.length >= 20) {
            ctrl.sendTo(peerId, { type: 'error', message: 'الغرفة ممتلئة' });
            return;
          }
          const existing = hs.peers.find((p) => p.peerId === peerId);
          const assignedId = existing?.playerId ?? `p_${hs.nextPlayerSeq++}`;
          if (!existing) {
            hs.peers.push({
              peerId,
              playerId: assignedId,
              name: msg.name.trim() || `لاعب ${hs.peers.length + 1}`,
              connected: true,
              profileId: msg.profileId,
              lastSeen: Date.now(),
            });
          } else {
            existing.connected = true;
            if (msg.profileId) existing.profileId = msg.profileId;
            existing.lastSeen = Date.now();
          }
          // Keep host settings strictly synchronized with Lobby switches (single source of truth)
          hs.settings = sanitizeSettings({
            ...hs.settings,
            playerCount: Math.max(4, hs.peers.length),
          });
          const snap = buildSnapshot();
          setSnapshot(snap);
          ctrl.sendTo(peerId, { type: 'joined', playerId: assignedId, snapshot: snap });
          if (hs.publicChat.length > 0) {
            ctrl.sendTo(peerId, { type: 'chat_history', publicChat: hs.publicChat });
          }
          broadcastState();
          return;
        }

        const peer = hs.peers.find((p) => p.peerId === peerId);
        if (peer) {
          peer.connected = true;
          peer.lastSeen = Date.now();
          handleHostActionFromPlayer(peer.playerId, msg);
        }
      },
      onClientHeartbeat: (peerId) => {
        const hs = hostStateRef.current;
        const tv = hs.tvDisplays.find((t) => t.peerId === peerId);
        if (tv) {
          tv.connected = true;
          tv.lastSeen = Date.now();
          setTvDisplayCount(hs.tvDisplays.filter((t) => t.connected).length);
          return;
        }
        const peer = hs.peers.find((p) => p.peerId === peerId);
        if (peer) {
          const wasOffline = !peer.connected;
          peer.connected = true;
          peer.lastSeen = Date.now();
          if (wasOffline) broadcastState();
        }
      },
      onConnectionStateChange: (ok) => {
        setConnectionLost(!ok);
      },
      onClientDisconnect: (peerId) => {
        const hs = hostStateRef.current;
        const tvIdx = hs.tvDisplays.findIndex((t) => t.peerId === peerId);
        if (tvIdx >= 0) {
          hs.tvDisplays.splice(tvIdx, 1);
          setTvDisplayCount(hs.tvDisplays.filter((t) => t.connected).length);
          return;
        }
        if (hs.stage === 'lobby') {
          hs.peers = hs.peers.filter((p) => p.peerId !== peerId);
          hs.settings = sanitizeSettings({
            ...hs.settings,
            playerCount: Math.max(4, hs.peers.length),
          });
          broadcastState();
        } else {
          const peer = hs.peers.find((p) => p.peerId === peerId);
          if (peer) {
            peer.connected = false;
            broadcastState();
          }
        }
      },
      onError: (msg) => {
        clearConnectTimeout();
        setConnecting(false);
        setErrorMsg(msg);
      },
    }, restoredHost?.roomCode ?? takeoverSnapshot?.roomCode);

    hostCtrlRef.current = ctrl;
  };

  const tryAutoMigrateHost = () => {
    const snap = snapshotRef.current;
    if (!snap || !myPlayerId || entryMode === 'host') return;
    const candidates = snap.players
      .filter((p) => !p.isHost && p.connected)
      .sort((a, b) => a.seatNumber - b.seatNumber);
    const nextHost = candidates[0];
    if (!nextHost) return;
    if (nextHost.id === myPlayerId) {
      clientCtrlRef.current?.destroy();
      clientCtrlRef.current = null;
      handleStartHost(snap);
    } else {
      setHostMigrationNotice(`انتقلت إدارة الغرفة تلقائياً إلى ${nextHost.name}`);
      window.setTimeout(() => setHostMigrationNotice(null), 5000);
    }
  };

  // Guest watchdog: detect silent host drop (>28s) and trigger automatic host migration
  useEffect(() => {
    if (entryMode !== 'guest' || !snapshot) return;
    lastHostSeenRef.current = Date.now();
    const id = window.setInterval(() => {
      if (Date.now() - lastHostSeenRef.current > 28000) {
        lastHostSeenRef.current = Date.now();
        tryAutoMigrateHost();
      }
    }, 6000);
    return () => window.clearInterval(id);
  }, [entryMode, Boolean(snapshot), myPlayerId]);

  // Smart Haptics: heartbeat on night turn / 20s defense start, heavy on elimination
  useEffect(() => {
    if (!snapshot || !myPlayerId) return;
    const me = snapshot.players.find((p) => p.id === myPlayerId);
    if (me) {
      if (prevAliveForHapticRef.current === true && !me.alive) {
        triggerHaptic('heavy');
      }
      prevAliveForHapticRef.current = me.alive;
    }
    const isDefendingMe = Boolean(
      snapshot.defenseTimer && snapshot.defenseTimer.playerId === myPlayerId
    );
    if (isDefendingMe && !prevDefenseMeRef.current) {
      triggerHeartbeatHaptic();
    }
    prevDefenseMeRef.current = isDefendingMe;

    const myNightTurn = Boolean(
      snapshot.stage === 'night' &&
        snapshot.activeNightStep &&
        me?.alive &&
        privateRole &&
        canPlayerPerformNightStep(
          { alive: me.alive, role: privateRole.role },
          snapshot.activeNightStep
        )
    );
    if (myNightTurn && !prevMyNightTurnRef.current) {
      triggerHeartbeatHaptic();
    }
    prevMyNightTurnRef.current = myNightTurn;
  }, [
    snapshot?.stage,
    snapshot?.activeNightStep,
    snapshot?.defenseTimer?.playerId,
    snapshot?.players,
    myPlayerId,
    privateRole?.role,
  ]);

  const handleJoinGuest = (overrideCode?: string, overrideName?: string, reconnectId?: string) => {
    unlockNarratorAudio();
    const code = (overrideCode ?? joinCode).replace(/\D/g, '');
    const playerNameToUse = (overrideName ?? myName).trim() || 'لاعب';
    if (code.length !== 4) {
      setErrorMsg('أدخل رمز الغرفة المكوّن من 4 أرقام');
      return;
    }
    destroyActiveControllers();
    setErrorMsg(null);
    setConnecting(true);

    connectTimeoutRef.current = window.setTimeout(() => {
      destroyActiveControllers();
      setConnecting(false);
      setErrorMsg('تعذّر الاتصال — تأكد أن المضيف فتح الغرفة وأن الرمز صحيح');
    }, 10000);

    const matchingReconnectId =
      reconnectId ??
      (savedSession?.roomCode === code ? savedSession.playerId : undefined);

    syncMyNameToProfile(playerNameToUse);

    const ctrl = joinHostRoom(
      code,
      playerNameToUse,
      {
        onConnected: () => {
          clearConnectTimeout();
          setConnecting(false);
          setConnectionLost(false);
          lastHostSeenRef.current = Date.now();
        },
        onHostActivity: () => {
          lastHostSeenRef.current = Date.now();
        },
        onHostGone: () => {
          tryAutoMigrateHost();
        },
        onConnectionStateChange: (ok) => {
          setConnectionLost(!ok);
        },
        onMessage: (msg: HostToClientMsg) => {
          if (msg.type === 'joined') {
            setMyPlayerId(msg.playerId);
            setSnapshot(msg.snapshot);
            const nextSession: SavedRoomSession = {
              roomCode: code,
              playerId: msg.playerId,
              name: playerNameToUse,
            };
            saveRoomSession(nextSession);
            setSavedSession(nextSession);
          } else if (msg.type === 'FULL_STATE_SYNC') {
            setMyPlayerId(msg.playerId);
            setSnapshot(msg.snapshot);
            if (msg.privateRole) setPrivateRole(msg.privateRole);
            setPublicChat(msg.publicChat);
            if (msg.mafiaChat) setMafiaChat(msg.mafiaChat);
            if (msg.ghostChat) setGhostChat(msg.ghostChat);
            if (msg.ghostReveal) {
              setGhostRoles(msg.ghostReveal.allRoles);
              setGhostLiveFeed(msg.ghostReveal.liveFeed);
              setDeadChat(msg.ghostReveal.deadChat);
            }
            const nextSession: SavedRoomSession = {
              roomCode: code,
              playerId: msg.playerId,
              name: playerNameToUse,
            };
            saveRoomSession(nextSession);
            setSavedSession(nextSession);
          } else if (msg.type === 'NARRATOR_PLAY') {
            if (!localNarratorMutedRef.current) {
              if (msg.sequence && msg.sequence.length > 0) {
                void playNarratorSequence(msg.sequence, msg.gapMs ?? 500);
              } else if (msg.clipId) {
                void playNarratorClip(msg.clipId);
              }
            }
          } else if (msg.type === 'NARRATOR_STOP') {
            stopNarrator();
          } else if (msg.type === 'chat_msg') {
            const ch = msg.message.channel;
            if (ch === 'public') {
              setPublicChat((prev) =>
                prev.some((x) => x.id === msg.message.id) ? prev : [...prev.slice(-99), msg.message]
              );
            } else if (ch === 'mafia') {
              setMafiaChat((prev) =>
                prev.some((x) => x.id === msg.message.id) ? prev : [...prev.slice(-99), msg.message]
              );
            } else {
              setGhostChat((prev) =>
                prev.some((x) => x.id === msg.message.id) ? prev : [...prev.slice(-99), msg.message]
              );
            }
          } else if (msg.type === 'chat_history') {
            setPublicChat(msg.publicChat);
            if (msg.mafiaChat) setMafiaChat(msg.mafiaChat);
            if (msg.ghostChat) setGhostChat(msg.ghostChat);
          } else if (msg.type === 'mafia_drafts') {
            setMafiaDrafts(msg.drafts);
          } else if (msg.type === 'state') {
            setSnapshot(msg.snapshot);
            if (msg.snapshot.activeNightStep !== 'mafia') {
              setMafiaDrafts({});
            }
            if (msg.snapshot.stage === 'game_over') {
              playVictory();
            }
          } else if (msg.type === 'private_role') {
            setPrivateRole(msg.payload);
            setPeekedRole(false);
            setSentRoleReady(false);
            setPrivateFeedback(null);
            setGhostRoles(null);
            setGhostLiveFeed([]);
            setDeadChat([]);
            setPublicChat([]);
            setMafiaChat([]);
            setGhostChat([]);
            setMafiaDrafts({});
            setMyGhostGuessIds([]);
            setNightDecoyGuesses({});
            setMyLastWillDraft('');
            setTimelineOpen(false);
          } else if (msg.type === 'private_feedback') {
            setPrivateFeedback({
              title: msg.title,
              detail: msg.detail,
              isAlert: msg.isAlert,
            });
          } else if (msg.type === 'ghost_reveal') {
            setGhostRoles(msg.allRoles);
            setGhostLiveFeed(msg.liveFeed);
            setDeadChat(msg.deadChat);
          } else if (msg.type === 'ghost_feed_item') {
            setGhostLiveFeed((prev) => [...prev, msg.text]);
          } else if (msg.type === 'dead_chat_msg') {
            setDeadChat((prev) => [...prev, msg.message]);
          } else if (msg.type === 'error') {
            setErrorMsg(msg.message);
            if (msg.message.includes('إزالتك من الغرفة')) {
              saveRoomSession(null);
              setSavedSession(null);
              setSnapshot(null);
              setEntryMode('choose');
            }
          }
        },
        onDisconnect: () => {
          saveRoomSession(null);
          setSavedSession(null);
          setErrorMsg('أغلق المضيف الغرفة — يمكنك إنشاء غرفة جديدة أو الانضمام لغرفة أخرى');
          setSnapshot(null);
          setEntryMode('choose');
        },
        onError: (msg) => {
          clearConnectTimeout();
          setConnecting(false);
          setErrorMsg(msg);
          if (autoReconnect) {
            saveRoomSession(null);
            setSavedSession(null);
            setEntryMode('choose');
          }
        },
      },
      matchingReconnectId,
      socialProfileRef.current?.id
    );

    clientCtrlRef.current = ctrl;
  };

  const handleJoinTvDisplay = (overrideCode?: string, reconnectTvId?: string) => {
    unlockNarratorAudio();
    const code = (overrideCode ?? joinCode).replace(/\D/g, '');
    if (code.length !== 4) {
      setErrorMsg('أدخل رمز الغرفة المكوّن من 4 أرقام');
      return;
    }
    destroyActiveControllers();
    setErrorMsg(null);
    setConnecting(true);

    connectTimeoutRef.current = window.setTimeout(() => {
      destroyActiveControllers();
      setConnecting(false);
      setErrorMsg('تعذّر ربط شاشة العرض — تأكد أن المضيف فتح الغرفة وأن الرمز صحيح');
    }, 10000);

    const ctrl = joinRoomAsTv(
      code,
      {
        onConnected: () => {
          clearConnectTimeout();
          setConnecting(false);
          setConnectionLost(false);
          setEntryMode('tv_active');
        },
        onConnectionStateChange: (ok) => {
          setConnectionLost(!ok);
        },
        onMessage: (msg: HostToClientMsg) => {
          if (msg.type === 'FULL_TV_SYNC' || msg.type === 'TV_JOINED') {
            lastTvSyncAtRef.current = Date.now();
            standaloneTvIdRef.current = msg.tvId;
            setStandaloneTvState((prev) =>
              shouldAcceptTvState(prev, msg.state) ? msg.state : prev
            );
            setEntryMode('tv_active');
            try {
              sessionStorage.setItem(
                TV_SESSION_KEY,
                JSON.stringify({ roomCode: code, tvId: msg.tvId })
              );
            } catch {
              // ignore
            }
            if (lastStandaloneQrUrlRef.current !== msg.state.joinUrl) {
              lastStandaloneQrUrlRef.current = msg.state.joinUrl;
              void import('qrcode')
                .then((m) =>
                  m.default.toDataURL(msg.state.joinUrl, {
                    width: 420,
                    margin: 1,
                    color: { dark: '#0d0c0e', light: '#ffffff' },
                  })
                )
                .then(setStandaloneTvQr)
                .catch(() => {});
            }
          } else if (msg.type === 'PUBLIC_TV_STATE') {
            lastTvSyncAtRef.current = Date.now();
            setStandaloneTvState((prev) =>
              shouldAcceptTvState(prev, msg.state) ? msg.state : prev
            );
            if (msg.state.stage === 'gameover') {
              playVictory();
            }
          } else if (msg.type === 'NARRATOR_PLAY') {
            void tvAudioQueueRef.current.enqueue(async () => {
              if (!standaloneTvMutedRef.current) {
                if (msg.sequence && msg.sequence.length > 0) {
                  await playNarratorSequence(msg.sequence, msg.gapMs ?? 500);
                } else if (msg.clipId) {
                  await playNarratorClip(msg.clipId);
                }
              }
              tvCtrlRef.current?.send({
                type: 'NARRATOR_ENDED',
                clipId: msg.clipId,
                requestId: msg.requestId,
              });
            });
          } else if (msg.type === 'NARRATOR_STOP') {
            tvAudioQueueRef.current.clear();
            stopNarrator();
          } else if (msg.type === 'TV_REACTION') {
            pushLocalLiveReaction(msg.reaction);
          } else if (msg.type === 'MAYOR_REVEALED_EVENT') {
            playGavelReveal();
          } else if (msg.type === 'error') {
            setErrorMsg(msg.message);
          }
        },
        onError: (msg) => {
          clearConnectTimeout();
          setConnecting(false);
          setErrorMsg(msg);
        },
      },
      reconnectTvId
    );
    tvCtrlRef.current = ctrl;
  };

  const sendAction = (msg: ClientToHostMsg) => {
    playConfirm();
    if (entryMode === 'host' && myPlayerId) {
      handleHostActionFromPlayer(myPlayerId, msg);
    } else {
      clientCtrlRef.current?.send(msg);
    }
  };

  const handleHostUpdateSettings = (patch: Partial<GameSettings>) => {
    const hs = hostStateRef.current;
    const effectiveCount = Math.max(4, hs.peers.length);
    hs.settings = sanitizeSettings({
      ...hs.settings,
      ...patch,
      playerCount: effectiveCount,
    });
    broadcastState();
  };

  const handleHostToggleRole = (roleId: SpecialRoleId) => {
    const hs = hostStateRef.current;
    const effectiveCount = Math.max(4, hs.peers.length);
    const current = sanitizeSettings({ ...hs.settings, playerCount: effectiveCount });
    const currentlyOn = current.specialRoles[roleId];
    if (!currentlyOn) {
      const minPlayers = getRoleMinPlayers(roleId);
      if (effectiveCount < minPlayers) {
        setLobbyDisabledHint(
          `دور «${ROLES[roleId].name}» يتطلب ${minPlayers} لاعبين على الأقل`
        );
        return;
      }
      const slots = countRoleSlots(current);
      const mafiaRole = isMafiaTeam(roleId);
      const cost = getRoleSeatCost(roleId);
      if (mafiaRole && slots.mafiaSpecials >= current.mafiaCount) {
        setLobbyDisabledHint(
          `لتفعيل «${ROLES[roleId].name}»، ارفع عدد المافيا أو عطّل دور مافيا خاصاً آخر`
        );
        return;
      }
      if (!mafiaRole && slots.citizensRemaining < cost) {
        setLobbyDisabledHint(
          cost === 2
            ? `دور «${ROLES[roleId].name}» يتطلب مقعدين متاحين من المواطنين على الأقل`
            : `لتفعيل «${ROLES[roleId].name}»، انتظر انضمام لاعب إضافي أو عطّل دوراً خاصاً آخر`
        );
        return;
      }
    }
    setLobbyDisabledHint(null);
    hs.settings = sanitizeSettings({
      ...current,
      specialRoles: {
        ...current.specialRoles,
        [roleId]: !currentlyOn,
      },
    });
    broadcastState();
  };

  const handleShareRoomLink = async (roomCode: string) => {
    const url = `${PUBLIC_WEB_URL}?room=${roomCode}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: 'ليلة المافيا',
          text: `انضم إلى غرفتي في ليلة المافيا (الرمز: ${roomCode})`,
          url,
        });
        return;
      }
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        const ta = document.createElement('textarea');
        ta.value = url;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      playConfirm();
      setLinkCopied(true);
      window.setTimeout(() => setLinkCopied(false), 2500);
    } catch {
      // ignore user cancel
    }
  };

  const handleHostSkipPlayer = (playerId: string) => {
    const hs = hostStateRef.current;
    playConfirm();
    if (hs.stage === 'role_reveal') {
      hs.readyPlayerIds.add(playerId);
      broadcastState();
      if (hs.readyPlayerIds.size >= hs.players.length) {
        runAutomatedNightSequence();
      }
      return;
    }
    if (hs.stage === 'night' && hs.nightStepDoneResolver) {
      const resolver = hs.nightStepDoneResolver;
      hs.nightStepDoneResolver = null;
      resolver();
      return;
    }
    if (hs.stage === 'voting') {
      const player = hs.players.find((p) => p.id === playerId && p.alive);
      if (!player) return;
      if (!hs.votes.some((v) => v.voterId === playerId)) {
        hs.votes.push({ voterId: playerId, targetId: null, weight: 1 });
      }
      const aliveCount = getAlivePlayers(hs.players).length;
      if (hs.votes.length >= aliveCount) {
        finalizeDayVotingHost();
      } else {
        broadcastState();
      }
    }
  };

  const handleHostKickPlayerConfirmed = (playerId: string) => {
    const hs = hostStateRef.current;
    const targetPeer = hs.peers.find((p) => p.playerId === playerId && p.peerId !== 'HOST');
    if (targetPeer) {
      hostCtrlRef.current?.sendTo(targetPeer.peerId, {
        type: 'error',
        message: 'تمت إزالتك من الغرفة بواسطة المضيف',
      });
    }
    hs.peers = hs.peers.filter((p) => p.playerId !== playerId);

    if (hs.stage === 'lobby') {
      setConfirmKickPlayerId(null);
      broadcastState();
      return;
    }

    // Mid-match kick: eliminate player, log event, re-check win conditions & unblock stuck phase
    const targetPlayer = hs.players.find((p) => p.id === playerId);
    if (targetPlayer && targetPlayer.alive) {
      targetPlayer.alive = false;
      targetPlayer.eliminatedRound = hs.round;
      hs.history = appendRoundLog(hs.history, hs.round, [
        `تم إخراج ${targetPlayer.name} من الغرفة بواسطة المضيف`,
      ]);
      pushGhostFeed(`تم إخراج ${targetPlayer.name} من الغرفة بواسطة المضيف`);
    }

    setConfirmKickPlayerId(null);

    const winnerAfterKick = checkTeamWinner(hs.players);
    if (winnerAfterKick) {
      hs.winner = winnerAfterKick;
      hs.stage = 'game_over';
      hs.discussionEndsAt = null;
      hs.defenseTimer = null;
      playVictory();
      broadcastState();
      return;
    }

    if (hs.stage === 'role_reveal') {
      hs.readyPlayerIds.add(playerId);
      if (hs.readyPlayerIds.size >= getAlivePlayers(hs.players).length) {
        runAutomatedNightSequence();
        return;
      }
    } else if (hs.stage === 'voting') {
      const aliveCount = getAlivePlayers(hs.players).length;
      const validVotes = hs.votes.filter((v) =>
        hs.players.some((p) => p.id === v.voterId && p.alive)
      );
      hs.votes = validVotes;
      if (hs.votes.length >= aliveCount) {
        finalizeDayVotingHost();
        return;
      }
    } else if (
      hs.stage === 'night' &&
      hs.activeNightStep &&
      !hasAliveActorForStep(hs.players, hs.activeNightStep) &&
      hs.nightStepDoneResolver
    ) {
      const resolver = hs.nightStepDoneResolver;
      hs.nightStepDoneResolver = null;
      resolver();
      return;
    }

    broadcastState();
  };

  const handleHostReturnToLobby = () => {
    hostStopNarrator();
    stopNightAmbience();
    const hs = hostStateRef.current;
    if (hs.nightStepDoneResolver) {
      const resolvePending = hs.nightStepDoneResolver;
      hs.nightStepDoneResolver = null;
      resolvePending();
    }
    nightSequenceRunningRef.current = false;
    nightSequenceMatchIdRef.current = null;
    hs.stage = 'lobby';
    hs.round = 1;
    hs.winner = null;
    hs.history = [];
    hs.votes = [];
    hs.nightActions = createEmptyNightActions();
    hs.activeNightStep = null;
    hs.narratorCaption = '';
    hs.discussionEndsAt = null;
    hs.defenseTimer = null;
    hs.nightStepEndsAt = null;
    hs.activeChaosEvent = null;
    hs.runoffCandidateIds = null;
    hs.lastDoctorTargetId = null;
    hs.lastMutedTargetId = null;
    hs.mutedPlayerIdToday = null;
    hs.lastNightOutcome = null;
    hs.lastVoteOutcome = null;
    hs.pendingHunterId = null;
    hs.readyPlayerIds = new Set();
    hs.ghostLiveFeed = [];
    hs.deadChat = [];
    hs.publicChat = [];
    hs.mafiaChat = [];
    hs.ghostChat = [];
    hs.mafiaDrafts = {};
    hs.unlockedGhostIds = new Set();
    setGhostRoles(null);
    setGhostLiveFeed([]);
    setDeadChat([]);
    setPublicChat([]);
    setMafiaChat([]);
    setGhostChat([]);
    setMafiaDrafts({});
    setMyGhostGuessIds([]);
    setNightDecoyGuesses({});
    setMyLastWillDraft('');
    setTimelineOpen(false);
    setLiveReactions([]);
    const seenIds = new Set<string>();
    hs.peers = hs.peers.filter((p) => {
      if (!(p.connected || p.peerId === 'HOST')) return false;
      if (seenIds.has(p.playerId)) return false;
      seenIds.add(p.playerId);
      return true;
    });
    hs.settings = normalizeRoleConfig(hs.settings, hs.peers.length);
    broadcastState();
  };

  const handleHostStartMatch = () => {
    // Idempotent double-click guard (prevents double-dealing roles on rapid taps)
    const now = Date.now();
    if (now - startingMatchAtRef.current < 800) return;
    startingMatchAtRef.current = now;

    unlockNarratorAudio();
    hostStopNarrator();
    stopNightAmbience();

    const hs = hostStateRef.current;
    // Cancel any lingering async night step waiter from a prior match before incrementing matchId
    if (hs.nightStepDoneResolver) {
      const resolvePending = hs.nightStepDoneResolver;
      hs.nightStepDoneResolver = null;
      resolvePending();
    }
    nightSequenceRunningRef.current = false;
    nightSequenceMatchIdRef.current = null;

    // Strictly deduplicate active connected peers (plus Host) and exclude any stale/TV entries
    const seenIds = new Set<string>();
    const activePeers = hs.peers.filter((p) => {
      if (!(p.connected || p.peerId === 'HOST')) return false;
      if (seenIds.has(p.playerId)) return false;
      seenIds.add(p.playerId);
      return true;
    });
    hs.peers = activePeers;
    if (activePeers.length < 4) return;

    const cleanSettings = normalizeRoleConfig(hs.settings, activePeers.length);
    hs.settings = cleanSettings;
    const names = activePeers.map((p) => p.name);
    const players = assignPlayers(names, cleanSettings);
    // Align player IDs and avatars with active lobby peers
    players.forEach((p, idx) => {
      p.id = activePeers[idx].playerId;
      p.avatarId = activePeers[idx].avatarId ?? getDefaultAvatarId(idx);
      p.alive = true;
      p.eliminatedRound = undefined;
      p.eliminationOrder = undefined;
      p.lastWill = undefined;
      p.ghostVoteUsed = false;
      p.sniperShotUsed = false;
      p.mayorRevealed = false;
    });
    // Relink lovers after ID alignment
    const lovers = players.filter((p) => p.role === 'lovers');
    if (lovers.length === 2) {
      lovers[0].loverPartnerId = lovers[1].id;
      lovers[1].loverPartnerId = lovers[0].id;
    }

    const validation = validateRoleDistribution(players, cleanSettings);
    if (!validation.valid) {
      setErrorMsg('تعذّر التحقق من توازن الأدوار — يُرجى مراجعة إعدادات الغرفة');
      return;
    }

    hs.matchId += 1;
    hs.players = players;
    hs.round = 1;
    hs.history = [];
    hs.winner = null;
    hs.votes = [];
    hs.nightActions = createEmptyNightActions();
    hs.activeNightStep = null;
    hs.narratorCaption = '';
    hs.discussionEndsAt = null;
    hs.defenseTimer = null;
    hs.activeChaosEvent = null;
    hs.runoffCandidateIds = null;
    hs.pendingHunterId = null;
    hs.lastDoctorTargetId = null;
    hs.lastMutedTargetId = null;
    hs.mutedPlayerIdToday = null;
    hs.lastNightOutcome = null;
    hs.lastVoteOutcome = null;
    hs.ghostLiveFeed = [];
    hs.deadChat = [];
    hs.publicChat = [];
    hs.mafiaChat = [];
    hs.ghostChat = [];
    hs.mafiaDrafts = {};
    hs.nightStepEndsAt = null;
    hs.unlockedGhostIds = new Set();
    hs.readyPlayerIds = new Set();
    hs.stage = 'role_reveal';

    setGhostRoles(null);
    setGhostLiveFeed([]);
    setDeadChat([]);
    setPublicChat([]);
    setMafiaChat([]);
    setGhostChat([]);
    setMafiaDrafts({});
    setMyGhostGuessIds([]);
    setNightDecoyGuesses({});
    setMyLastWillDraft('');
    setLastWillOpen(false);
    setTimelineOpen(false);
    setChatDrawerOpen(false);
    setChatRequestedChannel(null);
    setLiveReactions([]);
    setMayorBanner(null);
    setVoteSelection(null);
    setVoteSubmitting(false);
    setNightTargets([]);
    setSpyChoice(null);
    setNightSubmitting(false);
    setSubmittedNightStep(null);
    setHunterSelection(null);

    // Deliver each player's secret role privately (strictly scoped by unique playerId)
    for (const p of players) {
      const payload = buildPrivateRoleForPlayer(players, p.id);
      if (!payload) continue;
      const peer = activePeers.find((x) => x.playerId === p.id);
      if (peer?.peerId === 'HOST') {
        setPrivateRole(payload);
        setPeekedRole(false);
        setSentRoleReady(false);
        setPrivateFeedback(null);
      } else if (peer) {
        hostCtrlRef.current?.sendTo(peer.peerId, { type: 'private_role', payload });
      }
    }

    broadcastState();
  };

  const handleHostAdvanceFromNightResult = () => {
    // Prevent accidental immediate tap (<1.2s) from skipping Dawn Report & cutting off morning_wake
    if (Date.now() - nightResultShownAtRef.current < 1200) return;
    hostStopNarrator();
    const hs = hostStateRef.current;
    if (hs.winner) {
      hs.stage = 'game_over';
      hs.discussionEndsAt = null;
      hs.defenseTimer = null;
      playVictory();
    } else {
      hs.stage = 'discussion';
      hs.defenseTimer = null;
      const baseSec = hs.settings.discussionSeconds;
      const effectiveSec =
        hs.activeChaosEvent?.id === 'quick_trial' && baseSec > 0
          ? Math.max(30, Math.floor(baseSec / 2))
          : baseSec;
      hs.discussionEndsAt =
        effectiveSec > 0 ? Date.now() + effectiveSec * 1000 : null;
    }
    broadcastState();
  };

  const handleHostExtendDiscussion = () => {
    const hs = hostStateRef.current;
    const base = hs.discussionEndsAt && hs.discussionEndsAt > Date.now()
      ? hs.discussionEndsAt
      : Date.now();
    hs.discussionEndsAt = base + 30000;
    playConfirm();
    broadcastState();
  };

  const handleHostStartDefense = (playerId: string, playerName: string) => {
    const hs = hostStateRef.current;
    hs.defenseTimer = {
      playerId,
      playerName,
      endsAt: Date.now() + 20000,
    };
    playConfirm();
    broadcastState();
  };

  const handleHostStopDefense = () => {
    const hs = hostStateRef.current;
    hs.defenseTimer = null;
    broadcastState();
  };

  const handleHostStartVoting = () => {
    const hs = hostStateRef.current;
    hs.votes = [];
    hs.defenseTimer = null;
    hs.runoffCandidateIds = null;
    hs.stage = 'voting';
    broadcastState();
  };

  const handleHostContinueAfterVote = () => {
    const hs = hostStateRef.current;
    if (hs.winner) {
      hs.stage = 'game_over';
      playVictory();
      broadcastState();
      return;
    }
    if (hs.lastVoteOutcome?.runoffRequired && hs.runoffCandidateIds) {
      hs.votes = [];
      hs.stage = 'voting';
      broadcastState();
      return;
    }
    if (hs.pendingHunterId) {
      hs.stage = 'hunter_revenge';
      broadcastState();
      return;
    }
    hs.round += 1;
    hs.mutedPlayerIdToday = null;
    hs.runoffCandidateIds = null;
    runAutomatedNightSequence();
  };

  // Reset local selections, double-tap locks, and scroll-to-top when stage, round, or night step changes
  const activeStepKey = `${snapshot?.round}-${snapshot?.activeNightStep}`;
  useEffect(() => {
    setNightTargets([]);
    setSpyChoice(null);
    setSubmittedNightStep(null);
    setNightSubmitting(false);
    setVoteSelection(null);
    setVoteSubmitting(false);
    setHunterSelection(null);
    if (snapshot?.stage !== 'night') {
      setPrivateFeedback(null);
    }
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    }
  }, [snapshot?.stage, activeStepKey]);

  const isHost = entryMode === 'host';
  const myPublic = snapshot?.players.find((p) => p.id === myPlayerId) ?? null;

  const inviteBannerNode = (
    <InviteBanner
      invite={incomingInvite}
      onAccept={(inv) => {
        setIncomingInvite(null);
        void markInviteStatus(inv.id, 'accepted');
        destroyActiveControllers();
        setSnapshot(null);
        setEntryMode('guest');
        setJoinCode(inv.roomCode);
        handleJoinGuest(inv.roomCode, myName.trim() || socialProfile?.display_name || 'لاعب');
      }}
      onDismiss={(inv) => {
        setIncomingInvite(null);
        void markInviteStatus(inv.id, 'expired');
      }}
    />
  );

  /* 0. Dedicated Standalone TV / Projector Display (Connected via JOIN_AS_TV) */
  if (entryMode === 'tv_active' && standaloneTvState) {
    return (
      <TvDisplayView
        tvState={standaloneTvState}
        qrDataUrl={standaloneTvQr}
        liveReactions={liveReactions}
        isStandaloneTv
        tvMuted={standaloneTvMuted}
        onToggleTvMute={() => {
          unlockNarratorAudio();
          setStandaloneTvMuted((prev) => {
            const next = !prev;
            if (next) stopNarrator();
            return next;
          });
        }}
        onRequestSync={() => {
          tvCtrlRef.current?.send({
            type: 'TV_SYNC_REQUEST',
            tvId: standaloneTvIdRef.current,
          });
        }}
        connectionLost={connectionLost}
        onCloseTvMode={() => {
          stopNarrator();
          destroyActiveControllers();
          clearRoomQueryParam();
          try {
            sessionStorage.removeItem(TV_SESSION_KEY);
          } catch {
            // ignore
          }
          setStandaloneTvState(null);
          setEntryMode('choose');
        }}
      />
    );
  }

  /* 1. Entry Choose / Host Form / Guest Form / TV Join Form */
  if (!snapshot) {
    return (
      <>
        {inviteBannerNode}
        <TopBar
          title="غرفة جماعية"
          onBack={() => {
            destroyActiveControllers();
            clearRoomQueryParam();
            onExit();
          }}
        />
        <main className="screen" style={{ paddingTop: 20 }}>
          {entryMode === 'choose' && (
            <div className="stack-md" style={{ marginBlock: 'auto' }}>
              <div className="stack-xs" style={{ textAlign: 'center', alignItems: 'center' }}>
                <div className="role-crest-box" style={{ width: 64, height: 64 }}>
                  <UsersIcon size={28} />
                </div>
                <h1 className="heading-xl">كل لاعب بجواله</h1>
                <p className="text-secondary" style={{ margin: 0, maxWidth: 320 }}>
                  العبوا معاً من الأندرويد والآيفون في نفس الغرفة برمز من 4 أرقام مع الراوي الصوتي التلقائي
                </p>
              </div>

              <div className="stack-xs">
                <label className="section-label" htmlFor="room-player-name">
                  اسمك في الجلسة
                </label>
                <input
                  id="room-player-name"
                  type="text"
                  className="text-input"
                  value={myName}
                  maxLength={20}
                  placeholder="اكتب اسمك"
                  onChange={(e) => setMyName(e.target.value)}
                  onBlur={() => syncMyNameToProfile(myName)}
                />
              </div>

              {savedHostSnapshot && (
                <div className="surface-card brass-tint stack-xs">
                  <span style={{ fontWeight: 600, fontSize: 15 }}>
                    لديك غرفة مضيف محفوظة ({savedHostSnapshot.roomCode})
                  </span>
                  <div className="row-between" style={{ gap: 8 }}>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{
                        flex: 1,
                        borderColor: 'var(--brass-border)',
                        color: 'var(--brass)',
                        background: 'rgba(202, 162, 74, 0.12)',
                        fontWeight: 600,
                      }}
                      disabled={connecting}
                      onClick={() => {
                        setEntryMode('host');
                        handleStartHost(undefined, savedHostSnapshot);
                      }}
                    >
                      استئناف الغرفة كمضيف
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ minHeight: 40, paddingInline: 12, fontSize: 13 }}
                      onClick={() => {
                        clearHostRoomSnapshot();
                        setSavedHostSnapshot(null);
                      }}
                    >
                      تجاهل
                    </button>
                  </div>
                </div>
              )}

              {savedSession && (
                <div className="surface-card brass-tint stack-xs">
                  <span style={{ fontWeight: 600, fontSize: 15 }}>
                    هل خرجت بالغلط من الغرفة {savedSession.roomCode}؟
                  </span>
                  <button
                    type="button"
                    className="btn btn-primary btn-full"
                    disabled={connecting}
                    onClick={() => {
                      setEntryMode('guest');
                      setJoinCode(savedSession.roomCode);
                      setMyName(savedSession.name);
                      handleJoinGuest(
                        savedSession.roomCode,
                        savedSession.name,
                        savedSession.playerId
                      );
                    }}
                  >
                    العودة لنفس دوري كـ <bdi>{savedSession.name}</bdi>
                  </button>
                </div>
              )}

              <div className="stack-xs">
                {errorMsg && (
                  <div className="surface-card accent-tint" style={{ fontSize: 14 }}>
                    {errorMsg}
                  </div>
                )}
                <button
                  type="button"
                  className="btn btn-primary btn-full"
                  disabled={connecting}
                  onClick={() => {
                    setEntryMode('host');
                    handleStartHost();
                  }}
                >
                  {connecting ? 'جاري فتح الغرفة…' : 'إنشاء غرفة جديدة (أنت المضيف)'}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-full"
                  disabled={connecting}
                  onClick={() => {
                    setErrorMsg(null);
                    setEntryMode('guest');
                  }}
                >
                  الانضمام إلى غرفة برمز
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-full"
                  disabled={connecting}
                  style={{ borderColor: 'var(--brass-border)', color: 'var(--brass)' }}
                  onClick={() => {
                    setErrorMsg(null);
                    setEntryMode('tv_join');
                  }}
                >
                  شاشة عرض (TV) للمجلس
                </button>
              </div>

              <FriendsPanel
                profile={socialProfile}
                currentDisplayName={myName}
                friends={friends}
                incomingRequests={incomingRequests}
                recentPlayers={recentPlayers}
                onlineIds={onlineIds}
                onRefresh={() => {
                  if (socialProfile) void refreshSocialLists(socialProfile.id);
                }}
              />
            </div>
          )}

          {entryMode === 'host' && (
            <div className="stack-md" style={{ marginBlock: 'auto' }}>
              <h2 className="heading-lg">إنشاء غرفة جديدة</h2>
              <div className="stack-xs">
                <label className="section-label" htmlFor="host-name">
                  اسم المضيف
                </label>
                <input
                  id="host-name"
                  type="text"
                  className="text-input"
                  value={myName}
                  maxLength={20}
                  placeholder="اكتب اسمك"
                  onChange={(e) => setMyName(e.target.value)}
                  onBlur={() => syncMyNameToProfile(myName)}
                />
              </div>
              {errorMsg && (
                <div className="surface-card accent-tint" style={{ fontSize: 14 }}>
                  {errorMsg}
                </div>
              )}
              <button
                type="button"
                className="btn btn-primary btn-full"
                disabled={connecting}
                onClick={() => handleStartHost()}
              >
                {connecting
                  ? 'جاري فتح الغرفة…'
                  : errorMsg
                  ? 'إعادة المحاولة'
                  : 'فتح الغرفة الآن'}
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-full"
                onClick={() => {
                  destroyActiveControllers();
                  clearRoomQueryParam();
                  setConnecting(false);
                  setErrorMsg(null);
                  setEntryMode('choose');
                }}
              >
                رجوع
              </button>
            </div>
          )}

          {entryMode === 'tv_join' && (
            <div className="stack-md" style={{ marginBlock: 'auto' }}>
              <div className="stack-xs">
                <h2 className="heading-lg">ربط شاشة عرض (TV)</h2>
                <p className="text-secondary" style={{ margin: 0, fontSize: 14 }}>
                  تعمل هذه الشاشة للعرض السينمائي وصوت الراوي فقط — لا تشارك كلاعب ولا تكشف أي دور سري.
                </p>
              </div>
              <div className="stack-xs">
                <label className="section-label" htmlFor="tv-room-code">
                  رمز الغرفة (4 أرقام)
                </label>
                <input
                  id="tv-room-code"
                  type="tel"
                  inputMode="numeric"
                  dir="ltr"
                  className="text-input tabular"
                  style={{ textAlign: 'center', fontSize: 22, fontWeight: 600 }}
                  value={joinCode}
                  maxLength={4}
                  placeholder="4821"
                  onChange={(e) => setJoinCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
                />
              </div>
              {errorMsg && (
                <div className="surface-card accent-tint" style={{ fontSize: 14 }}>
                  {errorMsg}
                </div>
              )}
              <button
                type="button"
                className="btn btn-primary btn-full"
                disabled={connecting || joinCode.replace(/\D/g, '').length !== 4}
                onClick={() => handleJoinTvDisplay()}
              >
                {connecting ? 'جاري ربط شاشة العرض…' : 'فتح شاشة العرض (TV)'}
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-full"
                onClick={() => {
                  destroyActiveControllers();
                  clearRoomQueryParam();
                  setConnecting(false);
                  setErrorMsg(null);
                  setEntryMode('choose');
                }}
              >
                رجوع
              </button>
            </div>
          )}

          {entryMode === 'guest' && (
            <div className="stack-md" style={{ marginBlock: 'auto' }}>
              <h2 className="heading-lg">الانضمام إلى غرفة</h2>
              <div className="stack-xs">
                <label className="section-label" htmlFor="guest-name">
                  اسمك
                </label>
                <input
                  id="guest-name"
                  type="text"
                  className="text-input"
                  value={myName}
                  maxLength={20}
                  placeholder="اكتب اسمك"
                  onChange={(e) => setMyName(e.target.value)}
                  onBlur={() => syncMyNameToProfile(myName)}
                />
              </div>
              <div className="stack-xs">
                <label className="section-label" htmlFor="guest-code">
                  رمز الغرفة (4 أرقام)
                </label>
                <input
                  id="guest-code"
                  type="tel"
                  inputMode="numeric"
                  dir="ltr"
                  className="text-input tabular"
                  style={{ textAlign: 'center', fontSize: 22, fontWeight: 600 }}
                  value={joinCode}
                  maxLength={4}
                  placeholder="4821"
                  onChange={(e) => setJoinCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
                />
              </div>
              {errorMsg && (
                <div className="surface-card accent-tint" style={{ fontSize: 14 }}>
                  {errorMsg}
                </div>
              )}
              <button
                type="button"
                className="btn btn-primary btn-full"
                disabled={connecting || joinCode.length !== 4}
                onClick={() => handleJoinGuest()}
              >
                {connecting
                  ? 'جاري الاتصال…'
                  : errorMsg
                  ? 'إعادة المحاولة'
                  : 'انضمام للغرفة'}
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-full"
                onClick={() => {
                  destroyActiveControllers();
                  clearRoomQueryParam();
                  setJoinCode('');
                  setConnecting(false);
                  setErrorMsg(null);
                  setEntryMode('choose');
                }}
              >
                رجوع
              </button>
            </div>
          )}
        </main>
      </>
    );
  }

  const requestLeaveRoom = () => setConfirmLeaveOpen(true);

  if (isHost && tvModeOpen) {
    return (
      <TvDisplayView
        snapshot={snapshot}
        qrDataUrl={qrDataUrl}
        liveReactions={liveReactions}
        onCloseTvMode={() => setTvModeOpen(false)}
      />
    );
  }

  if (privacyShieldOpen) {
    return (
      <div
        className="screen"
        style={{
          minHeight: '100dvh',
          justifyContent: 'center',
          alignItems: 'center',
          textAlign: 'center',
          padding: 24,
        }}
      >
        <div className="surface-card stack-md" style={{ width: '100%', maxWidth: 360, alignItems: 'center', padding: 28 }}>
          <div className="role-crest-box" style={{ width: 64, height: 64 }}>
            <EyeIcon size={28} />
          </div>
          <h2 className="heading-lg">الشاشة مخفية للخصوصية</h2>
          <p className="text-secondary" style={{ margin: 0 }}>
            دورك السري محمي من أنظار الجالسين بجانبك. اضغط أدناه عند الحاجة للإظهار.
          </p>
          <button
            type="button"
            className="btn btn-primary btn-full"
            onClick={() => setPrivacyShieldOpen(false)}
          >
            إظهار شاشتي
          </button>
        </div>
      </div>
    );
  }

  const quickHideBtn = myPublic?.alive ? (
    <button
      type="button"
      className="icon-btn"
      onClick={() => setPrivacyShieldOpen(true)}
      aria-label="إخفاء الدور للخصوصية"
      title="إخفاء الشاشة للخصوصية"
    >
      <EyeIcon size={18} />
    </button>
  ) : null;

  const lastWillModalNode = (
    <ModalPortal
      open={lastWillOpen}
      onClose={() => setLastWillOpen(false)}
      labelledBy="last-will-title"
    >
      <h2 id="last-will-title" className="heading-lg">
        وصيتي الأخيرة
      </h2>
      <p className="text-secondary" style={{ margin: 0, fontSize: 14 }}>
        تُكشف تلقائياً للجميع إذا أُقصيت ليلاً أو بالتصويت. يمكنك تعديلها في أي وقت (ويمكن للمافيا كتابة وصية للخداع).
      </p>
      <textarea
        aria-label="وصيتي الأخيرة"
        name="lastWill"
        className="text-input"
        rows={3}
        maxLength={140}
        style={{
          height: 'auto',
          minHeight: 96,
          padding: '14px 12px',
          lineHeight: 1.65,
          resize: 'none',
        }}
        value={myLastWillDraft}
        placeholder="اكتب وصيتك هنا (حتى 140 حرفاً)…"
        onFocus={(e) => {
          const el = e.currentTarget;
          window.setTimeout(() => {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }, 120);
        }}
        onChange={(e) => setMyLastWillDraft(e.target.value)}
      />
      <div className="stack-xs">
        <button
          type="button"
          className="btn btn-primary btn-full"
          onClick={() => {
            sendAction({ type: 'set_last_will', text: myLastWillDraft });
            setLastWillOpen(false);
            setLastWillSavedToast(true);
            window.setTimeout(() => setLastWillSavedToast(false), 2000);
          }}
        >
          حفظ الوصية
        </button>
        <button
          type="button"
          className="btn btn-secondary btn-full"
          onClick={() => setLastWillOpen(false)}
        >
          إغلاق
        </button>
      </div>
    </ModalPortal>
  );

  const lastWillTriggerButton =
    myPublic?.alive && snapshot.stage !== 'lobby' && snapshot.stage !== 'game_over' ? (
      <button
        type="button"
        className="btn btn-secondary btn-full"
        style={{ minHeight: 40, fontSize: 13 }}
        onClick={() => setLastWillOpen(true)}
      >
        {lastWillSavedToast
          ? 'تم حفظ وصيتك الأخيرة'
          : myLastWillDraft.trim()
          ? 'تعديل وصيتي الأخيرة'
          : 'كتابة وصيتي الأخيرة'}
      </button>
    ) : null;

  const ghostPanelNode =
    myPublic && !myPublic.alive ? (
      <GhostPanel
        players={snapshot.players}
        myPlayerId={myPublic.id}
        ghostRevealEnabled={snapshot.settings.ghostRevealEnabled}
        revealedRoles={ghostRoles}
        liveFeed={ghostLiveFeed}
        deadChat={deadChat}
        myGuessIds={myGhostGuessIds}
        onSaveGuess={(ids) => setMyGhostGuessIds(ids)}
        onUnlockReveal={() => sendAction({ type: 'ghost_unlock' })}
        onSendDeadChat={(text) => sendAction({ type: 'dead_chat', text })}
        onOpenUnifiedGhostChat={() => {
          setChatRequestedChannel('ghost');
          setChatDrawerOpen(true);
        }}
        ghostChatCount={ghostChat.length}
      />
    ) : null;

  const connectionBannerNode = (
    <>
      {hostMigrationNotice && (
        <div
          className="surface-card brass-tint"
          role="status"
          style={{
            padding: '10px 14px',
            marginInline: 16,
            marginTop: 10,
            textAlign: 'center',
            fontSize: 13,
            fontWeight: 600,
            color: 'var(--brass)',
          }}
        >
          {hostMigrationNotice}
        </div>
      )}
      {connectionLost && (
        <div
          className="surface-card accent-tint row-between"
          role="status"
          style={{
            padding: '10px 14px',
            marginInline: 16,
            marginTop: 10,
          }}
        >
          <span style={{ fontSize: 13, fontWeight: 600 }}>
            انقطع الاتصال مؤقتاً — جاري إعادة الاتصال…
          </span>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ minHeight: 34, paddingInline: 12, fontSize: 12 }}
            onClick={() => {
              if (entryMode === 'host') {
                hostCtrlRef.current?.reconnect();
              } else if (entryMode === 'guest') {
                clientCtrlRef.current?.forceReconnect();
              }
            }}
          >
            إعادة المحاولة
          </button>
        </div>
      )}
      {myPublic && (
        <RoomChatDrawer
          open={chatDrawerOpen}
          onClose={() => {
            setChatDrawerOpen(false);
            setChatRequestedChannel(null);
          }}
          requestedChannel={chatRequestedChannel}
          playMode={snapshot.playMode}
          stage={snapshot.stage}
          activeNightStep={snapshot.activeNightStep}
          myPlayerId={myPublic.id}
          myRole={privateRole?.role}
          myAlive={myPublic.alive}
          mutedPlayerIdToday={snapshot.mutedPlayerIdToday}
          defenseTimer={snapshot.defenseTimer}
          publicChat={publicChat}
          mafiaChat={mafiaChat}
          ghostChat={ghostChat}
          onSend={(channel, text) => sendAction({ type: 'chat_send', channel, text })}
        />
      )}
    </>
  );

  const canOpenRoomChat = Boolean(
    myPublic && (snapshot.playMode === 'remote' || !myPublic.alive)
  );
  const canSeePublicChatNow =
    snapshot.playMode === 'remote' &&
    (snapshot.stage === 'lobby' ||
      snapshot.stage === 'discussion' ||
      snapshot.stage === 'voting' ||
      snapshot.stage === 'night_result' ||
      snapshot.stage === 'vote_result' ||
      snapshot.stage === 'game_over' ||
      !myPublic?.alive);
  const visibleChatMessages = [
    ...(canSeePublicChatNow ? publicChat : []),
    ...(snapshot.playMode === 'remote' &&
    myPublic?.alive &&
    privateRole &&
    isMafiaTeam(privateRole.role) &&
    snapshot.stage === 'night' &&
    snapshot.activeNightStep === 'mafia'
      ? mafiaChat
      : []),
    ...(!myPublic?.alive ? ghostChat : []),
  ];
  const unreadChatCount =
    myPublic && !chatDrawerOpen
      ? countUnreadChatMessages(visibleChatMessages, myPublic.id, seenChatIds)
      : 0;

  const chatHeaderBtn = canOpenRoomChat ? (
    <button
      type="button"
      className="icon-btn"
      aria-label="فتح الشات"
      title="الشات"
      onClick={() => {
        setChatRequestedChannel(null);
        setChatDrawerOpen(true);
      }}
      style={{ position: 'relative' }}
    >
      <svg
        width="17"
        height="17"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
      </svg>
      {unreadChatCount > 0 && (
        <span
          className="tabular"
          style={{
            position: 'absolute',
            top: -4,
            insetInlineEnd: -4,
            minWidth: 18,
            height: 18,
            paddingInline: 4,
            borderRadius: 999,
            background: 'var(--accent)',
            color: '#fff',
            fontSize: 10,
            fontWeight: 700,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {unreadChatCount > 99 ? '99+' : unreadChatCount}
        </span>
      )}
    </button>
  ) : null;

  const unifiedSoundBtn = (
    <button
      type="button"
      className="icon-btn"
      aria-label={localNarratorMuted ? 'تشغيل الصوت والراوي' : 'كتم الصوت والراوي'}
      title={localNarratorMuted ? 'تشغيل الصوت' : 'كتم الصوت'}
      onClick={() => {
        unlockNarratorAudio();
        setLocalNarratorMuted((prev) => {
          const next = !prev;
          setSoundMuted(next);
          if (next) stopNarrator();
          return next;
        });
      }}
    >
      {localNarratorMuted ? <VolumeOffIcon size={17} /> : <VolumeOnIcon size={17} />}
    </button>
  );

  const roomHeaderControls = (
    <div className="row-center" style={{ gap: 6 }}>
      {chatHeaderBtn}
      {unifiedSoundBtn}
    </div>
  );

  const quickRoleTooltipNode =
    privateRole && myPublic?.alive ? (
      <HoldToPeekCard
        roleId={privateRole.role}
        playerName={myPublic.name}
        teammates={privateRole.teammates}
        loverPartnerName={privateRole.loverPartner?.name}
        isSilencedToday={snapshot.mutedPlayerIdToday === myPublic.id}
        isMayorRevealed={Boolean(myPublic.mayorRevealed)}
        compact
      />
    ) : null;

  const liveReactionsBarNode =
    snapshot.stage === 'discussion' && myPublic ? (
      <LiveReactionsBar
        onSend={(rxId) => sendAction({ type: 'send_reaction', reactionId: rxId })}
      />
    ) : null;

  const mayorRevealButtonNode =
    privateRole?.role === 'mayor' &&
    myPublic?.alive &&
    !myPublic.mayorRevealed &&
    (snapshot.stage === 'discussion' || snapshot.stage === 'voting') ? (
      <button
        type="button"
        className="btn btn-secondary btn-full"
        style={{
          borderColor: 'var(--brass)',
          color: 'var(--brass)',
          background: 'rgba(202, 162, 74, 0.12)',
          fontWeight: 600,
        }}
        onClick={() => {
          playGavelReveal();
          sendAction({ type: 'mayor_reveal' });
        }}
      >
        <RoleCrest role="mayor" size={18} />
        <span>كشف الهوية كعمدة (يُحسب صوتك بصوتين)</span>
      </button>
    ) : null;

  const hostManageModalNode =
    isHost && snapshot ? (
      <ModalPortal
        open={managePlayersOpen}
        onClose={() => {
          setConfirmKickPlayerId(null);
          setManagePlayersOpen(false);
        }}
        labelledBy="host-manage-title"
      >
        <div className="row-between">
          <h2 id="host-manage-title" className="heading-lg" style={{ fontSize: 19 }}>
            إدارة اللاعبين ({snapshot.players.length})
          </h2>
          <button
            type="button"
            className="icon-btn"
            onClick={() => {
              setConfirmKickPlayerId(null);
              setManagePlayersOpen(false);
            }}
            aria-label="إغلاق"
          >
            <CloseIcon size={18} />
          </button>
        </div>

        <div className="stack-xs">
          {snapshot.players.map((p) => {
            const canSkip =
              p.alive &&
              !p.isHost &&
              (snapshot.stage === 'role_reveal' ||
                snapshot.stage === 'night' ||
                (snapshot.stage === 'voting' &&
                  !snapshot.votedPlayerIds.includes(p.id)));
            const isConfirmingKick = confirmKickPlayerId === p.id;
            return (
              <div key={p.id} className="surface-card stack-xs" style={{ padding: '10px 12px' }}>
                <div className="row-between">
                  <div className="row-center" style={{ gap: 8, minWidth: 0 }}>
                    <span className="seat-badge" style={{ width: 28, height: 28, fontSize: 12 }}>
                      {p.seatNumber}
                    </span>
                    <span style={{ fontWeight: 600, fontSize: 14 }}>
                      <bdi>{p.name}</bdi>
                    </span>
                  </div>
                  <span className={`team-tag ${p.connected ? 'citizens' : 'mafia'}`}>
                    {p.connected ? 'متصل' : 'يعيد الاتصال…'}
                  </span>
                </div>

                {!p.isHost && !isConfirmingKick && (
                  <div className="row-center" style={{ gap: 8, justifyContent: 'flex-end' }}>
                    {canSkip && (
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ minHeight: 34, paddingInline: 10, fontSize: 12 }}
                        onClick={() => handleHostSkipPlayer(p.id)}
                      >
                        تخطي الدور
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{
                        minHeight: 34,
                        paddingInline: 10,
                        fontSize: 12,
                        color: '#f08a8a',
                        borderColor: 'var(--accent-border)',
                      }}
                      onClick={() => setConfirmKickPlayerId(p.id)}
                    >
                      إخراج من الغرفة
                    </button>
                  </div>
                )}

                {isConfirmingKick && (
                  <div className="surface-card accent-tint stack-xs" style={{ padding: 10 }}>
                    <span style={{ fontSize: 13 }}>
                      هل تريد إخراج <bdi>{p.name}</bdi> نهائياً؟ سيتم تحديث شروط الفوز تلقائياً.
                    </span>
                    <div className="row-between">
                      <button
                        type="button"
                        className="btn btn-primary"
                        style={{ flex: 1, minHeight: 34, fontSize: 12 }}
                        onClick={() => handleHostKickPlayerConfirmed(p.id)}
                      >
                        تأكيد الإخراج
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ flex: 1, minHeight: 34, fontSize: 12 }}
                        onClick={() => setConfirmKickPlayerId(null)}
                      >
                        إلغاء
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </ModalPortal>
    ) : null;

  const leaveModalNode = (
    <ModalPortal
      open={confirmLeaveOpen}
      onClose={() => setConfirmLeaveOpen(false)}
      labelledBy="leave-room-title"
    >
      <h2 id="leave-room-title" className="heading-lg">
        {isHost ? 'هل تريد إغلاق الغرفة؟' : 'هل تريد مغادرة الغرفة؟'}
      </h2>
      <p className="text-secondary" style={{ margin: 0 }}>
        {isHost
          ? 'سيتم إغلاق الغرفة وإنهاء الاتصال بجميع اللاعبين.'
          : 'ستخرج من الغرفة الحالية وتعود للشاشة الرئيسية.'}
      </p>
      <div className="stack-xs">
        <button
          type="button"
          className="btn btn-primary btn-full"
          onClick={() => {
            setConfirmLeaveOpen(false);
            destroyActiveControllers();
            clearRoomQueryParam();
            saveRoomSession(null);
            setSavedSession(null);
            if (isHost) {
              clearHostRoomSnapshot();
              setSavedHostSnapshot(null);
            }
            onExit();
          }}
        >
          {isHost ? 'نعم، إغلاق الغرفة' : 'نعم، مغادرة الغرفة'}
        </button>
        <button
          type="button"
          className="btn btn-secondary btn-full"
          onClick={() => setConfirmLeaveOpen(false)}
        >
          البقاء في الغرفة
        </button>
      </div>
    </ModalPortal>
  );

  /* 2. Lobby */
  if (snapshot.stage === 'lobby') {
    const canStart = snapshot.players.length >= 4;
    const effectiveCount = Math.max(4, snapshot.players.length);
    const lobbySettings = sanitizeSettings({
      ...snapshot.settings,
      playerCount: effectiveCount,
    });
    const maxMafia = getMaxMafiaForPlayers(effectiveCount);
    const slots = countRoleSlots(lobbySettings);
    const activeSpecialNames = SPECIAL_ROLE_ORDER.filter(
      (r) => lobbySettings.specialRoles[r]
    ).map((r) => ROLES[r].name);

    return (
      <>
        <TopBar
          title={`غرفة ${snapshot.roomCode}`}
          endSlot={roomHeaderControls}
          showSoundToggle={false}
          onExit={requestLeaveRoom}
        />
        {connectionBannerNode}
        <main className="screen" style={{ paddingTop: 16 }} onClick={() => unlockNarratorAudio()}>
          <div className="surface-card brass-tint stack-sm" style={{ alignItems: 'center', textAlign: 'center' }}>
            <div className="row-center" style={{ gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
              <span className="text-muted">رمز الانضمام للغرفة</span>
              <span
                className="team-tag"
                style={{
                  background: 'var(--bg-elevated)',
                  color: snapshot.playMode === 'remote' ? 'var(--brass)' : 'var(--text-secondary)',
                  border: '1px solid var(--border-subtle)',
                  fontSize: 11.5,
                }}
              >
                {snapshot.playMode === 'remote' ? 'جلسة عن بُعد' : 'في نفس المكان'}
              </span>
            </div>
            <div className="heading-xl tabular" dir="ltr" style={{ fontSize: 34 }}>
              {snapshot.roomCode}
            </div>
            {isHost && qrDataUrl && (
              <>
                <div
                  style={{
                    backgroundColor: '#ffffff',
                    padding: 12,
                    borderRadius: 14,
                    display: 'inline-flex',
                  }}
                >
                  <img
                    src={qrDataUrl}
                    alt="رمز QR للانضمام للغرفة"
                    style={{
                      width: 176,
                      height: 176,
                      display: 'block',
                    }}
                  />
                </div>
                <span className="text-muted">
                  أصحاب الآيفون والأندرويد يمسحون الرمز للانضمام فوراً
                </span>
              </>
            )}
            <div className="row-center" style={{ gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
              <button
                type="button"
                className="btn btn-primary"
                style={{ minHeight: 38, fontSize: 13, paddingInline: 14 }}
                onClick={() => {
                  setInviteModalOpen(true);
                  if (socialProfile) void refreshSocialLists(socialProfile.id);
                }}
              >
                <UsersIcon size={15} />
                <span>دعوة الأصدقاء</span>
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ minHeight: 38, fontSize: 13, paddingInline: 14 }}
                onClick={() => handleShareRoomLink(snapshot.roomCode)}
              >
                {linkCopied ? 'تم نسخ رابط الغرفة' : 'مشاركة / نسخ الرابط'}
              </button>
              {isHost && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ minHeight: 38, fontSize: 13, paddingInline: 14 }}
                  onClick={() => setTvModeOpen(true)}
                >
                  شاشة العرض (TV)
                </button>
              )}
            </div>
          </div>
          {inviteBannerNode}
          <InviteFriendsModal
            open={inviteModalOpen}
            onClose={() => setInviteModalOpen(false)}
            roomCode={snapshot.roomCode}
            senderName={resolveRoomHostName({
              inputName: myName,
              savedName: loadSavedDisplayName(),
              profileName: socialProfile?.display_name,
              fallback: 'صديقك',
            })}
            publicWebUrl={PUBLIC_WEB_URL}
            profile={socialProfile}
            friends={friends}
            recentPlayers={recentPlayers}
            onlineIds={onlineIds}
            inRoomProfileIds={
              new Set(
                snapshot.players
                  .map((p) => p.profileId)
                  .filter((id): id is string => Boolean(id))
              )
            }
            inRoomNamesByProfileId={
              new Map(
                snapshot.players
                  .filter((p) => Boolean(p.profileId))
                  .map((p) => [p.profileId!, p.name])
              )
            }
            onRefresh={() => {
              if (socialProfile) void refreshSocialLists(socialProfile.id);
            }}
          />

          {isHost && (
            <div className="surface-card stack-sm">
              <div className="stack-xs" style={{ gap: 6 }}>
                <span style={{ fontWeight: 500 }}>نمط الجلسة</span>
                <div className="segment-row">
                  <button
                    type="button"
                    className={`segment-btn ${snapshot.playMode === 'in_person' ? 'active' : ''}`}
                    style={{ fontSize: 13 }}
                    onClick={() => {
                      hostStateRef.current.playMode = 'in_person';
                      broadcastState();
                    }}
                  >
                    في نفس المكان
                  </button>
                  <button
                    type="button"
                    className={`segment-btn ${snapshot.playMode === 'remote' ? 'active' : ''}`}
                    style={{ fontSize: 13 }}
                    onClick={() => {
                      hostStateRef.current.playMode = 'remote';
                      broadcastState();
                    }}
                  >
                    أونلاين عن بُعد
                  </button>
                </div>
                <span className="text-muted" style={{ fontSize: 12, lineHeight: 1.5 }}>
                  {snapshot.playMode === 'remote'
                    ? 'يفعّل مزامنة صوت الراوي على جميع الأجهزة، الشات المقسّم (عام + مافيا + أشباح)، والمؤقت الليلي التلقائي.'
                    : 'صوت الراوي من جهاز المضيف فقط، مع تمويه حركة اليد أثناء الليل.'}
                </span>
              </div>

              {snapshot.playMode === 'remote' && (
                <div
                  className="row-between"
                  style={{
                    paddingTop: 8,
                    borderTop: '1px solid var(--border-subtle)',
                    gap: 8,
                    flexWrap: 'wrap',
                  }}
                >
                  <span style={{ fontSize: 13, fontWeight: 500 }}>مهلة كل دور ليلي</span>
                  <div className="row-center" style={{ gap: 6 }}>
                    {[20, 25, 30, 45].map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        className={`btn tabular ${
                          snapshot.nightStepTimeoutSec === sec ? 'btn-primary' : 'btn-secondary'
                        }`}
                        style={{ minHeight: 32, paddingInline: 10, fontSize: 12 }}
                        onClick={() => {
                          hostStateRef.current.nightStepTimeoutSec = sec;
                          broadcastState();
                        }}
                      >
                        {sec}ث
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div
                className="row-between"
                style={{ paddingTop: 8, borderTop: '1px solid var(--border-subtle)' }}
              >
                <div className="stack-xs" style={{ gap: 2 }}>
                  <span style={{ fontWeight: 500 }}>الراوي الصوتي</span>
                  <span className="text-muted">
                    {snapshot.playMode === 'remote'
                      ? 'ينادي الأدوار تلقائياً على أجهزة جميع اللاعبين'
                      : 'ينادي الأدوار تلقائياً من سماعة جهاز المضيف'}
                  </span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={voiceEnabled}
                  className={`switch ${voiceEnabled ? 'checked' : ''}`}
                  onClick={() => {
                    unlockNarratorAudio();
                    setVoiceEnabled((v) => !v);
                  }}
                >
                  <span className="switch-thumb" />
                </button>
              </div>
              {tvDisplayCount > 0 && snapshot.playMode === 'in_person' && (
                <div
                  className="surface-card brass-tint row-between"
                  style={{ padding: '10px 12px', gap: 8, flexWrap: 'wrap' }}
                >
                  <span style={{ fontSize: 12.5, color: 'var(--brass)', fontWeight: 600 }}>
                    الصوت يعمل على شاشة العرض ({tvDisplayCount}) — كتم تلقائي لمنع الصدى
                  </span>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ minHeight: 30, paddingInline: 10, fontSize: 11.5 }}
                    onClick={() => setHostOverridePlayLocal((v) => !v)}
                  >
                    {hostOverridePlayLocal ? 'كتم جوالي مجدداً' : 'تشغيل على جوالي أيضاً'}
                  </button>
                </div>
              )}
              {voiceEnabled && (
                <button
                  type="button"
                  className="btn btn-ghost btn-full"
                  style={{ minHeight: 38, fontSize: 13 }}
                  onClick={() => {
                    unlockNarratorAudio();
                    void hostPlayNarratorClip('night_start');
                  }}
                >
                  تجربة صوت الراوي الآن
                </button>
              )}
              <span className="text-muted" style={{ fontSize: 11.5, textAlign: 'center' }}>
                نصيحة للمضيف: أبقِ التطبيق مفتوحاً ولا تغلقه بالكامل أثناء الجلسة
              </span>
            </div>
          )}

          {/* Room Settings & Roles Panel */}
          <section className="surface-card stack-sm">
            <button
              type="button"
              className="row-between"
              style={{ width: '100%' }}
              onClick={() => isHost && setLobbySettingsOpen((o) => !o)}
              disabled={!isHost}
            >
              <div className="row-center">
                <SettingsIcon size={17} />
                <div className="stack-xs" style={{ gap: 2, textAlign: 'start' }}>
                  <span style={{ fontWeight: 600, fontSize: 15 }}>
                    إعدادات الجولة والأدوار
                  </span>
                  <span className="text-muted">
                    مافيا: {lobbySettings.mafiaCount} • قتل/ليلة: {lobbySettings.killsPerNight} •{' '}
                    {activeSpecialNames.length > 0
                      ? activeSpecialNames.join('، ')
                      : 'بدون أدوار خاصة'}
                  </span>
                </div>
              </div>
              {isHost && (
                <ChevronDownIcon
                  size={16}
                  className={lobbySettingsOpen ? 'rotated' : undefined}
                />
              )}
            </button>

            {isHost && lobbySettingsOpen && (
              <div className="stack-md" style={{ paddingTop: 8, borderTop: '1px solid var(--border-subtle)' }}>
                {/* Mafia Count */}
                <div className="stack-xs">
                  <div className="row-between">
                    <span className="section-label">عدد المافيا</span>
                    <span className="text-muted tabular">
                      المواطنون المتبقون: {slots.citizensRemaining}
                    </span>
                  </div>
                  <div className="segment-row">
                    {[1, 2, 3].map((count) => (
                      <button
                        key={count}
                        type="button"
                        disabled={count > maxMafia}
                        className={`segment-btn ${
                          lobbySettings.mafiaCount === count ? 'active' : ''
                        }`}
                        onClick={() => handleHostUpdateSettings({ mafiaCount: count })}
                      >
                        {count}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Kills per night */}
                <div className="stack-xs">
                  <span className="section-label">عدد القتل في الليلة</span>
                  <div className="segment-row">
                    {([1, 2] as const).map((kills) => {
                      const disabled =
                        kills === 2 &&
                        (lobbySettings.mafiaCount < 2 || effectiveCount < 7);
                      return (
                        <button
                          key={kills}
                          type="button"
                          disabled={disabled}
                          className={`segment-btn ${
                            lobbySettings.killsPerNight === kills ? 'active' : ''
                          }`}
                          onClick={() =>
                            handleHostUpdateSettings({ killsPerNight: kills })
                          }
                        >
                          {kills}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 3 Quick Presets */}
                <div className="stack-xs">
                  <span className="section-label">تشكيلات جاهزة بضغطة</span>
                  <div className="segment-row">
                    {GAME_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        className="segment-btn"
                        style={{ fontSize: 12, paddingInline: 4 }}
                        onClick={() => {
                          const hs = hostStateRef.current;
                          const effectiveCount = Math.max(4, hs.peers.length);
                          hs.settings = preset.apply({
                            ...hs.settings,
                            playerCount: effectiveCount,
                          });
                          setLobbyDisabledHint(`تم تطبيق تشكيلة «${preset.label}»`);
                          broadcastState();
                        }}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Special Roles Grid */}
                <div className="stack-xs">
                  <div className="row-between">
                    <span className="section-label">الأدوار الخاصة</span>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ minHeight: 32, paddingInline: 10, fontSize: 12 }}
                      onClick={() => {
                        const hs = hostStateRef.current;
                        const effectiveCount = Math.max(4, hs.peers.length);
                        hs.settings = computeAutoBalancedSettings({
                          ...hs.settings,
                          playerCount: effectiveCount,
                        });
                        setLobbyDisabledHint(
                          `تم ضبط تشكيلة متوازنة تلقائياً لـ ${effectiveCount} لاعبين`
                        );
                        broadcastState();
                      }}
                    >
                      توزيع متوازن تلقائياً
                    </button>
                  </div>
                  {lobbyDisabledHint && (
                    <div className="surface-card brass-tint" style={{ padding: '8px 12px', fontSize: 12 }}>
                      {lobbyDisabledHint}
                    </div>
                  )}
                  <div className="roles-grid">
                    {SPECIAL_ROLE_ORDER.map((roleId) => {
                      const role = ROLES[roleId];
                      const isOn = lobbySettings.specialRoles[roleId];
                      const mafiaRole = isMafiaTeam(roleId);
                      const cost = getRoleSeatCost(roleId);
                      const disabled =
                        !isOn &&
                        ((mafiaRole &&
                          slots.mafiaSpecials >= lobbySettings.mafiaCount) ||
                          (!mafiaRole && slots.citizensRemaining < cost));

                      return (
                        <div
                          key={roleId}
                          className={`role-card ${isOn ? 'active' : ''}`}
                          style={disabled ? { opacity: 0.55 } : undefined}
                          onClick={() => {
                            if (disabled) handleHostToggleRole(roleId);
                          }}
                        >
                          <button
                            type="button"
                            className="role-card-info"
                            onClick={(e) => {
                              e.stopPropagation();
                              setInfoRole(roleId);
                            }}
                            aria-label={`شرح دور ${role.name}`}
                          >
                            <InfoIcon size={15} />
                          </button>
                          <div className="role-card-body">
                            <div className="role-crest-box" style={{ width: 42, height: 42 }}>
                              <RoleCrest role={roleId} size={20} />
                            </div>
                            <h3 className="role-card-name" style={{ fontSize: 15 }}>
                              {role.name}
                            </h3>
                            <p className="role-card-desc" style={{ minHeight: 34, fontSize: 12 }}>
                              {role.shortDesc}
                            </p>
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={isOn}
                            className={`switch ${isOn ? 'checked' : ''}`}
                            style={disabled ? { opacity: 0.55 } : undefined}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleHostToggleRole(roleId);
                            }}
                          >
                            <span className="switch-thumb" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Rules (House Rules) */}
                <div className="stack-xs">
                  <span className="section-label">قوانين الجلسة</span>
                  <div className="rule-row" style={{ padding: 12 }}>
                    <span style={{ fontSize: 14 }}>كشف دور المُقصى بالتصويت</span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={lobbySettings.revealEliminatedRole}
                      className={`switch ${
                        lobbySettings.revealEliminatedRole ? 'checked' : ''
                      }`}
                      onClick={() =>
                        handleHostUpdateSettings({
                          revealEliminatedRole: !lobbySettings.revealEliminatedRole,
                        })
                      }
                    >
                      <span className="switch-thumb" />
                    </button>
                  </div>

                  <div className="rule-row" style={{ padding: 12 }}>
                    <span style={{ fontSize: 14 }}>كشف دور المقتول ليلاً</span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={lobbySettings.revealNightKilledRole}
                      className={`switch ${
                        lobbySettings.revealNightKilledRole ? 'checked' : ''
                      }`}
                      onClick={() =>
                        handleHostUpdateSettings({
                          revealNightKilledRole: !lobbySettings.revealNightKilledRole,
                        })
                      }
                    >
                      <span className="switch-thumb" />
                    </button>
                  </div>

                  <div className="rule-row" style={{ padding: 12 }}>
                    <span style={{ fontSize: 14 }}>حماية الطبيب لنفسه</span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={lobbySettings.allowDoctorSelfSave}
                      className={`switch ${
                        lobbySettings.allowDoctorSelfSave ? 'checked' : ''
                      }`}
                      onClick={() =>
                        handleHostUpdateSettings({
                          allowDoctorSelfSave: !lobbySettings.allowDoctorSelfSave,
                        })
                      }
                    >
                      <span className="switch-thumb" />
                    </button>
                  </div>

                  <div className="rule-row" style={{ padding: 12 }}>
                    <span style={{ fontSize: 14 }}>منع تكرار حماية الطبيب</span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={lobbySettings.preventConsecutiveDoctorSave}
                      className={`switch ${
                        lobbySettings.preventConsecutiveDoctorSave ? 'checked' : ''
                      }`}
                      onClick={() =>
                        handleHostUpdateSettings({
                          preventConsecutiveDoctorSave:
                            !lobbySettings.preventConsecutiveDoctorSave,
                        })
                      }
                    >
                      <span className="switch-thumb" />
                    </button>
                  </div>

                  <div className="rule-row" style={{ padding: 12 }}>
                    <span style={{ fontSize: 14 }}>السماح باستهداف النفس والحلفاء</span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={lobbySettings.allowSelfAndAllyTargeting !== false}
                      className={`switch ${
                        lobbySettings.allowSelfAndAllyTargeting !== false ? 'checked' : ''
                      }`}
                      onClick={() =>
                        handleHostUpdateSettings({
                          allowSelfAndAllyTargeting:
                            lobbySettings.allowSelfAndAllyTargeting === false,
                        })
                      }
                    >
                      <span className="switch-thumb" />
                    </button>
                  </div>

                  <div className="rule-row" style={{ padding: 12 }}>
                    <span style={{ fontSize: 14 }}>إظهار تفاصيل التصويت</span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={lobbySettings.showVotes}
                      className={`switch ${lobbySettings.showVotes ? 'checked' : ''}`}
                      onClick={() =>
                        handleHostUpdateSettings({
                          showVotes: !lobbySettings.showVotes,
                        })
                      }
                    >
                      <span className="switch-thumb" />
                    </button>
                  </div>

                  <div className="stack-xs" style={{ paddingTop: 4 }}>
                    <span className="section-label" style={{ fontSize: 14 }}>
                      نتيجة التعادل في التصويت
                    </span>
                    <div className="segment-row">
                      <button
                        type="button"
                        className={`segment-btn ${
                          lobbySettings.tieVoteRule === 'no_elimination' ? 'active' : ''
                        }`}
                        style={{ fontSize: 12 }}
                        onClick={() =>
                          handleHostUpdateSettings({ tieVoteRule: 'no_elimination' })
                        }
                      >
                        لا أحد يخرج
                      </button>
                      <button
                        type="button"
                        className={`segment-btn ${
                          lobbySettings.tieVoteRule === 'runoff' ? 'active' : ''
                        }`}
                        style={{ fontSize: 12 }}
                        onClick={() =>
                          handleHostUpdateSettings({ tieVoteRule: 'runoff' })
                        }
                      >
                        جولة فاصلة
                      </button>
                    </div>
                  </div>

                  <div className="stack-xs" style={{ paddingTop: 4 }}>
                    <span className="section-label" style={{ fontSize: 14 }}>
                      مؤقّت النقاش النهاري
                    </span>
                    <div className="segment-row">
                      {[
                        { label: 'بلا مؤقّت', sec: 0 },
                        { label: 'دقيقتان', sec: 120 },
                        { label: '3 دقائق', sec: 180 },
                        { label: '5 دقائق', sec: 300 },
                      ].map((opt) => (
                        <button
                          key={opt.sec}
                          type="button"
                          className={`segment-btn ${
                            lobbySettings.discussionSeconds === opt.sec ? 'active' : ''
                          }`}
                          style={{ fontSize: 12 }}
                          onClick={() =>
                            handleHostUpdateSettings({ discussionSeconds: opt.sec })
                          }
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="rule-row" style={{ padding: 12 }}>
                    <span style={{ fontSize: 14 }}>وضع الفوضى (أحداث عشوائية)</span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={lobbySettings.chaosMode}
                      className={`switch ${lobbySettings.chaosMode ? 'checked' : ''}`}
                      onClick={() =>
                        handleHostUpdateSettings({
                          chaosMode: !lobbySettings.chaosMode,
                        })
                      }
                    >
                      <span className="switch-thumb" />
                    </button>
                  </div>

                  <div className="rule-row" style={{ padding: 12 }}>
                    <span style={{ fontSize: 14 }}>صوت الشبح الأخير (مرة واحدة للمُقصى)</span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={lobbySettings.ghostVoteEnabled}
                      className={`switch ${
                        lobbySettings.ghostVoteEnabled ? 'checked' : ''
                      }`}
                      onClick={() =>
                        handleHostUpdateSettings({
                          ghostVoteEnabled: !lobbySettings.ghostVoteEnabled,
                        })
                      }
                    >
                      <span className="switch-thumb" />
                    </button>
                  </div>

                  <div className="rule-row" style={{ padding: 12 }}>
                    <span style={{ fontSize: 14 }}>كشف الأدوار للأشباح (الموتى)</span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={lobbySettings.ghostRevealEnabled}
                      className={`switch ${
                        lobbySettings.ghostRevealEnabled ? 'checked' : ''
                      }`}
                      onClick={() =>
                        handleHostUpdateSettings({
                          ghostRevealEnabled: !lobbySettings.ghostRevealEnabled,
                        })
                      }
                    >
                      <span className="switch-thumb" />
                    </button>
                  </div>

                  <div className="rule-row" style={{ padding: 12 }}>
                    <span style={{ fontSize: 14 }}>جولة سريعة (~5 دقائق)</span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={lobbySettings.quickMode}
                      className={`switch ${lobbySettings.quickMode ? 'checked' : ''}`}
                      onClick={() =>
                        handleHostUpdateSettings({
                          quickMode: !lobbySettings.quickMode,
                          discussionSeconds: !lobbySettings.quickMode ? 90 : 180,
                        })
                      }
                    >
                      <span className="switch-thumb" />
                    </button>
                  </div>

                  {!voiceEnabled && (
                    <div className="stack-xs" style={{ paddingTop: 4 }}>
                      <span className="section-label" style={{ fontSize: 14 }}>
                        أسلوب نصوص الراوي
                      </span>
                      <div className="segment-row">
                        {(
                          [
                            { id: 'cinematic', label: 'فصحى سينمائية' },
                            { id: 'witty', label: 'خفيف وساخر' },
                            { id: 'gulf', label: 'خليجي بسيط' },
                          ] as { id: NarratorStyle; label: string }[]
                        ).map((st) => (
                          <button
                            key={st.id}
                            type="button"
                            className={`segment-btn ${
                              lobbySettings.narratorStyle === st.id ? 'active' : ''
                            }`}
                            style={{ fontSize: 12 }}
                            onClick={() =>
                              handleHostUpdateSettings({ narratorStyle: st.id })
                            }
                          >
                            {st.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* Noir Silhouette Avatar Picker */}
          <section className="surface-card stack-xs" style={{ padding: 12 }}>
            <span className="section-label" style={{ fontSize: 13 }}>
              أيقونتك النوار في الجلسة
            </span>
            <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 2 }}>
              {NOIR_AVATARS.map((av) => {
                const selected = (myPublic?.avatarId ?? myAvatarId) === av.id;
                return (
                  <button
                    key={av.id}
                    type="button"
                    className="noir-avatar-chip"
                    title={av.label}
                    aria-label={av.label}
                    aria-pressed={selected}
                    style={{
                      width: 44,
                      height: 44,
                      borderColor: selected ? 'var(--brass)' : 'var(--border-subtle)',
                      backgroundColor: selected ? 'var(--brass-soft)' : 'var(--bg-elevated)',
                    }}
                    onClick={() => {
                      playConfirm();
                      setMyAvatarId(av.id);
                      sendAction({ type: 'select_avatar', avatarId: av.id });
                    }}
                  >
                    <NoirAvatar avatarId={av.id} size={20} />
                  </button>
                );
              })}
            </div>
          </section>

          {/* Session Leaderboard (Shown from Round 2+ in same room) */}
          {(snapshot.sessionRoundsCompleted ?? 0) >= 1 &&
            snapshot.sessionHighlights &&
            snapshot.sessionHighlights.length > 0 && (
              <section className="surface-card brass-tint stack-xs" style={{ padding: 12 }}>
                <div className="row-between">
                  <span className="section-label" style={{ color: 'var(--brass)', fontSize: 13.5 }}>
                    لوحة شرف السهرة ({snapshot.sessionRoundsCompleted} جولات)
                  </span>
                  {isHost && (
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ minHeight: 28, paddingInline: 8, fontSize: 11.5 }}
                      onClick={() => {
                        sessionLeaderboardRef.current = createEmptySessionLeaderboard();
                        broadcastState();
                      }}
                    >
                      تصفير السهرة
                    </button>
                  )}
                </div>
                <div className="stack-xs" style={{ gap: 6 }}>
                  {snapshot.sessionHighlights.map((h) => (
                    <div key={h.title} className="row-between" style={{ fontSize: 13 }}>
                      <span className="text-muted">{h.title}</span>
                      <span style={{ fontWeight: 600 }}>
                        <bdi>{h.playerName}</bdi> · <span className="text-secondary">{h.valueLabel}</span>
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}

          <section className="stack-xs">
            <div className="row-between">
              <h2 className="section-label">اللاعبون المنضمون</h2>
              <span className="text-muted tabular">{snapshot.players.length} لاعبين</span>
            </div>
            {snapshot.players.map((p) => {
              const playerIsHost = isPlayerRoomHost(p, snapshot.hostId);
              return (
              <div key={p.id} className="player-row">
                <div className="player-row-start">
                  <span className="noir-avatar-chip" style={{ width: 34, height: 34 }}>
                    <NoirAvatar avatarId={p.avatarId} fallbackIndex={p.seatNumber - 1} size={19} />
                  </span>
                  <span className="player-name">
                    <bdi>{p.name}</bdi>
                    {p.id === myPlayerId ? ' (أنت)' : ''}
                  </span>
                </div>
                {playerIsHost ? (
                  <span className="team-tag neutral">المضيف</span>
                ) : (
                  <div className="row-center" style={{ gap: 6 }}>
                    {isHost && (
                      <span className={`team-tag ${p.connected ? 'citizens' : 'mafia'}`}>
                        {p.connected ? 'متصل' : 'منقطع'}
                      </span>
                    )}
                    {isHost && (
                      <button
                        type="button"
                        className="icon-btn"
                        style={{ width: 40, height: 40 }}
                        aria-label={`إدارة ${p.name}`}
                        onClick={() => {
                          setConfirmKickPlayerId(p.id);
                          setManagePlayersOpen(true);
                        }}
                      >
                        <CloseIcon size={15} />
                      </button>
                    )}
                  </div>
                )}
              </div>
              );
            })}
          </section>

          <div className="screen-footer">
            {isHost ? (
              <button
                type="button"
                className="btn btn-primary btn-full"
                disabled={!canStart}
                onClick={handleHostStartMatch}
              >
                {canStart ? 'بدء اللعبة وتوزيع الأدوار' : 'يلزم 4 لاعبين على الأقل'}
              </button>
            ) : (
              <div className="surface-card" style={{ textAlign: 'center' }}>
                <span className="text-secondary">بانتظار المضيف لبدء الجولة…</span>
              </div>
            )}
          </div>
        </main>
        <RoleModal roleId={infoRole} onClose={() => setInfoRole(null)} />
        {hostManageModalNode}
        {leaveModalNode}
      </>
    );
  }

  /* 3. Role Reveal (each player on their own phone) */
  if (snapshot.stage === 'role_reveal' && privateRole && myPublic) {
    const fakePlayer: Player = {
      id: myPublic.id,
      seatNumber: myPublic.seatNumber,
      name: myPublic.name,
      role: privateRole.role,
      alive: true,
    };
    const fakeMates: Player[] = privateRole.teammates.map((m, i) => ({
      id: m.id,
      seatNumber: i + 1,
      name: m.name,
      role: m.role,
      alive: true,
    }));
    const fakePartner: Player | null = privateRole.loverPartner
      ? {
          id: privateRole.loverPartner.id,
          seatNumber: 0,
          name: privateRole.loverPartner.name,
          role: 'lovers',
          alive: true,
        }
      : null;

    return (
      <>
        <TopBar
          title="دورك السري"
          startSlot={
            <span className="text-muted tabular">
              جاهز: {snapshot.readyPlayerIds.length} من {snapshot.players.length}
            </span>
          }
          endSlot={
            <div className="row-center" style={{ gap: 6 }}>
              {roomHeaderControls}
              {quickHideBtn}
            </div>
          }
          showSoundToggle={false}
          onExit={() => setConfirmLeaveOpen(true)}
        />
        <main className="screen" style={{ paddingTop: 16 }}>
          <div style={{ marginBlock: 'auto' }}>
            <PeekCard
              key={`${snapshot.matchId ?? 1}_${myPublic.id}`}
              player={fakePlayer}
              teammates={fakeMates}
              loverPartner={fakePartner}
              onPeeked={() => setPeekedRole(true)}
            />
          </div>
          <div className="screen-footer">
            <button
              type="button"
              className="btn btn-primary btn-full"
              disabled={!peekedRole || sentRoleReady}
              onClick={() => {
                setSentRoleReady(true);
                sendAction({ type: 'ready_role' });
              }}
            >
              {sentRoleReady ? 'بانتظار بقية اللاعبين…' : 'فهمت دوري — أنا جاهز'}
            </button>
            {isHost && (
              <button
                type="button"
                className="btn btn-ghost btn-full"
                style={{ minHeight: 40, fontSize: 14 }}
                onClick={() => runAutomatedNightSequence()}
              >
                بدء الليلة الآن (تخطي المنتظرين)
              </button>
            )}
          </div>
        </main>
        {leaveModalNode}
      </>
    );
  }

  /* 4. Night Phase (Auto Gulf Voice Narrator + Private Action on Active Player's Phone) */
  if (snapshot.stage === 'night' && privateRole && myPublic) {
    const step = snapshot.activeNightStep;
    const roleMatchesPlayer =
      !privateRole.playerId || privateRole.playerId === myPublic.id;
    const isMyTurn =
      roleMatchesPlayer &&
      canPlayerPerformNightStep({ alive: myPublic.alive, role: privateRole.role }, step) &&
      submittedNightStep !== activeStepKey;

    const alivePublic = snapshot.players.filter((p) => p.alive);
    const myTeammateIds = new Set(privateRole.teammates.map((t) => t.id));
    const maxKills = Math.min(snapshot.settings.killsPerNight, alivePublic.length);

    return (
      <>
        <TopBar
          startSlot={<span className="text-secondary tabular">الليلة {snapshot.round}</span>}
          endSlot={
            <div className="row-center" style={{ gap: 6 }}>
              {roomHeaderControls}
              {quickHideBtn}
              <span className="phase-badge night">
                <MoonIcon size={15} />
                <span>مرحلة الليل</span>
              </span>
            </div>
          }
          showSoundToggle={false}
          onExit={requestLeaveRoom}
        />
        {connectionBannerNode}
        <main className="screen" style={{ paddingTop: 20 }}>
          <div className="surface-card brass-tint" style={{ textAlign: 'center' }}>
            <div className="row-center" style={{ justifyContent: 'center', gap: 8, marginBottom: 4 }}>
              <span className="text-muted">الراوي الصوتي</span>
              {snapshot.playMode === 'remote' && snapshot.nightStepEndsAt && (
                <CountdownBadge
                  endsAt={snapshot.nightStepEndsAt}
                  suffix="ث"
                  className="tabular"
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: 'var(--brass)',
                    padding: '2px 8px',
                    borderRadius: 999,
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border-subtle)',
                  }}
                />
              )}
            </div>
            <div style={{ fontWeight: 600, fontSize: 16 }}>
              {snapshot.narratorCaption || 'الليل مستمر…'}
            </div>
          </div>

          {privateFeedback && (
            <div
              className={`surface-card ${
                privateFeedback.isAlert ? 'accent-tint' : 'success-tint'
              }`}
              style={{ textAlign: 'center' }}
            >
              <div style={{ fontWeight: 600 }}>{privateFeedback.title}</div>
              <div className="text-secondary" style={{ fontSize: 14 }}>
                {privateFeedback.detail}
              </div>
            </div>
          )}

          {!isMyTurn ? (
            !myPublic.alive ? (
              <div className="stack-md">
                {ghostPanelNode}
                {isHost && step !== null && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-full"
                    style={{ minHeight: 40, fontSize: 13 }}
                    onClick={handleHostForceSkipNightStep}
                  >
                    تخطي الدور الحالي (في حال انقطاع لاعب)
                  </button>
                )}
              </div>
            ) : (
              <div
                className="stack-sm"
                style={{ marginBlock: 'auto', alignItems: 'center', textAlign: 'center' }}
              >
                <div className="role-crest-box" style={{ width: 56, height: 56 }}>
                  <MoonIcon size={24} />
                </div>
                <h2 className="heading-lg">أنت نائم الآن</h2>
                <p className="text-secondary" style={{ margin: 0, fontSize: 14 }}>
                  انتظر حتى يُنادى دورك أو يطلع الصباح
                </p>

                {quickRoleTooltipNode}

                {/* Night Decoy: Shown only in in_person mode; hidden in remote online mode */}
                {snapshot.playMode !== 'remote' && (
                  <div className="surface-card stack-xs" style={{ width: '100%', textAlign: 'start', padding: 14 }}>
                    <div className="row-between">
                      <span style={{ fontWeight: 600, fontSize: 14, color: 'var(--brass)' }}>
                        {isMafiaTeam(privateRole.role) ? 'تمويه حركة اليد' : 'تخمين سري (للتمويه)'}
                      </span>
                      <span className="text-muted" style={{ fontSize: 12 }}>
                        {nightDecoyGuesses[snapshot.round] ? 'تم الاختيار' : 'خاص بك'}
                      </span>
                    </div>
                    <span className="text-secondary" style={{ fontSize: 13 }}>
                      {isMafiaTeam(privateRole.role)
                        ? 'اضغط على أي اسم عشوائي أثناء انتظار بقية الأدوار لحماية سرية حركة اليد'
                        : 'من تشك أنه المافيا الآن؟ (لا يؤثر على اللعب — يحمي سرية حركة اليد)'}
                    </span>
                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: 6,
                        marginTop: 4,
                      }}
                    >
                      {alivePublic
                        .filter((p) => p.id !== myPublic.id)
                        .map((p) => {
                          const picked = nightDecoyGuesses[snapshot.round] === p.id;
                          return (
                            <button
                              key={p.id}
                              type="button"
                              className={`btn ${picked ? 'btn-primary' : 'btn-secondary'}`}
                              style={{ minHeight: 34, paddingInline: 12, fontSize: 13 }}
                              onClick={() =>
                                setNightDecoyGuesses((prev) => ({
                                  ...prev,
                                  [snapshot.round]: p.id,
                                }))
                              }
                            >
                              <bdi>{p.name}</bdi>
                            </button>
                          );
                        })}
                    </div>
                  </div>
                )}

                {lastWillTriggerButton}
                {isHost && (
                  <div className="row-center" style={{ gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ minHeight: 38, fontSize: 13, paddingInline: 14 }}
                      onClick={() => setTvModeOpen(true)}
                    >
                      شاشة العرض (TV)
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ minHeight: 38, fontSize: 13, paddingInline: 14 }}
                      onClick={() => setManagePlayersOpen(true)}
                    >
                      إدارة اللاعبين
                    </button>
                  </div>
                )}
                {isHost && step !== null && (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ marginTop: 8, minHeight: 40, fontSize: 13 }}
                    onClick={handleHostForceSkipNightStep}
                  >
                    تخطي الدور الحالي (في حال انقطاع لاعب)
                  </button>
                )}
              </div>
            )
          ) : (
            <>
              <div className="stack-xs">
                <h2 className="heading-lg">دورك الآن: {ROLES[privateRole.role].name}</h2>
                <p className="text-secondary" style={{ margin: 0 }}>
                  {ROLES[privateRole.role].nightPrompt}
                </p>
              </div>

              {step === 'spy' && !spyChoice ? (
                <div className="stack-xs">
                  <button
                    type="button"
                    className="btn btn-primary btn-full"
                    onClick={() => setSpyChoice('kill')}
                  >
                    المشاركة في القتل
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-full"
                    onClick={() => setSpyChoice('spy')}
                  >
                    التجسس وكشف دور لاعب
                  </button>
                </div>
              ) : (
                <>
                  <div className="stack-xs">
                    {alivePublic
                      .filter((p) => {
                        const allowTacticalSelfAlly =
                          snapshot.settings.allowSelfAndAllyTargeting !== false;
                        if (
                          step === 'mafia' ||
                          step === 'silencer' ||
                          step === 'muter' ||
                          step === 'serial_killer'
                        ) {
                          if (allowTacticalSelfAlly) return true;
                          return p.id !== myPublic.id && !myTeammateIds.has(p.id);
                        }
                        if (step === 'spy') {
                          if (spyChoice === 'kill' && allowTacticalSelfAlly) return true;
                          return p.id !== myPublic.id && !myTeammateIds.has(p.id);
                        }
                        if (step === 'doctor') {
                          return snapshot.settings.allowDoctorSelfSave
                            ? true
                            : p.id !== myPublic.id;
                        }
                        return p.id !== myPublic.id;
                      })
                      .map((p) => {
                        const doctorBlocked =
                          step === 'doctor' &&
                          snapshot.settings.preventConsecutiveDoctorSave &&
                          snapshot.lastDoctorTargetId === p.id;
                        const muterBlocked =
                          step === 'muter' && snapshot.lastMutedTargetId === p.id;
                        const blocked = doctorBlocked || muterBlocked;
                        const isSingleTarget = !(step === 'mafia' && maxKills === 2);
                        const active = isSingleTarget
                          ? nightTargets[0] === p.id
                          : nightTargets.includes(p.id);
                        const isSelfRow = p.id === myPublic.id;
                        const isMafiaAllyRow =
                          isMafiaTeam(privateRole.role) && myTeammateIds.has(p.id);
                        const mafiaDraftPickers =
                          step === 'mafia' && snapshot.playMode === 'remote'
                            ? Object.entries(mafiaDrafts)
                                .filter(([pid, d]) => pid !== myPublic.id && d.targetIds.includes(p.id))
                                .map(([, d]) => d.playerName)
                            : [];
                        return (
                          <button
                            key={p.id}
                            type="button"
                            disabled={blocked}
                            className={`player-row selectable ${active ? 'selected' : ''}`}
                            style={blocked ? { opacity: 0.45 } : undefined}
                            onClick={(e) => {
                              e.currentTarget.blur();
                              let nextTargets: string[];
                              if (!isSingleTarget) {
                                nextTargets = nightTargets.includes(p.id)
                                  ? nightTargets.filter((x) => x !== p.id)
                                  : nightTargets.length >= 2
                                  ? [nightTargets[1], p.id]
                                  : [...nightTargets, p.id];
                              } else {
                                nextTargets = [p.id];
                              }
                              setNightTargets(nextTargets);
                              if (step === 'mafia' && snapshot.playMode === 'remote') {
                                sendAction({ type: 'mafia_draft_target', targetIds: nextTargets });
                              }
                            }}
                          >
                            <div className="row-center" style={{ gap: 6, flexWrap: 'wrap' }}>
                              <span className="player-name">
                                <bdi>{p.name}</bdi>
                              </span>
                              {isSelfRow && (
                                <span
                                  className="text-muted"
                                  style={{ fontSize: 11, fontWeight: 600 }}
                                >
                                  (أنت)
                                </span>
                              )}
                              {isMafiaAllyRow && (
                                <span
                                  className="team-tag mafia"
                                  style={{ fontSize: 11, padding: '2px 7px' }}
                                >
                                  حليف مافيا
                                </span>
                              )}
                              {mafiaDraftPickers.map((pickerName) => (
                                <span
                                  key={pickerName}
                                  className="team-tag mafia"
                                  style={{ fontSize: 11, padding: '2px 7px' }}
                                >
                                  <bdi>{pickerName}</bdi>
                                </span>
                              ))}
                            </div>
                            {doctorBlocked ? (
                              <span className="text-muted">حُمِيَ الليلة الماضية</span>
                            ) : muterBlocked ? (
                              <span className="text-muted">أُخرِس الليلة الماضية</span>
                            ) : active ? (
                              <CheckIcon key={`chk-${p.id}`} size={18} />
                            ) : null}
                          </button>
                        );
                      })}
                  </div>

                  {(() => {
                    const targetingSelf =
                      step !== 'doctor' && nightTargets.includes(myPublic.id);
                    const targetingAlly =
                      isMafiaTeam(privateRole.role) &&
                      nightTargets.some((tid) => myTeammateIds.has(tid));
                    if (!targetingSelf && !targetingAlly) return null;
                    return (
                      <div
                        className="surface-card brass-tint"
                        style={{
                          padding: '10px 12px',
                          fontSize: 13,
                          textAlign: 'center',
                          color: 'var(--brass)',
                        }}
                      >
                        {targetingSelf
                          ? 'تنبيه تكتيكي: أنت تستهدف نفسك'
                          : 'تنبيه تكتيكي: أنت تستهدف حليفك في المافيا'}
                      </div>
                    );
                  })()}

                  <div className="screen-footer stack-xs">
                    <button
                      type="button"
                      className="btn btn-primary btn-full"
                      disabled={nightTargets.length === 0 || nightSubmitting}
                      onClick={() => {
                        if (nightSubmitting || nightTargets.length === 0 || !step) return;
                        setNightSubmitting(true);
                        setSubmittedNightStep(activeStepKey);
                        const finalTargets =
                          step === 'mafia' && maxKills === 2
                            ? nightTargets.slice(0, 2)
                            : nightTargets.slice(0, 1);
                        sendAction({
                          type: 'night_action',
                          step,
                          targets: finalTargets,
                          spyChoice: spyChoice ?? undefined,
                        });
                      }}
                    >
                      {nightSubmitting
                        ? 'جاري التأكيد…'
                        : step === 'sniper'
                        ? 'إطلاق الرصاصة الوحيدة'
                        : 'تأكيد الاختيار'}
                    </button>
                    {step === 'mafia' && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-full"
                        disabled={nightSubmitting}
                        onClick={() => {
                          if (nightSubmitting) return;
                          setNightSubmitting(true);
                          setSubmittedNightStep(activeStepKey);
                          sendAction({
                            type: 'night_action',
                            step: 'mafia',
                            targets: [],
                            skipKill: true,
                          });
                        }}
                      >
                        تخطي القتل الليلة (تمويه)
                      </button>
                    )}
                    {step === 'sniper' && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-full"
                        disabled={nightSubmitting}
                        onClick={() => {
                          if (nightSubmitting) return;
                          setNightSubmitting(true);
                          setSubmittedNightStep(activeStepKey);
                          sendAction({
                            type: 'night_action',
                            step: 'sniper',
                            targets: [],
                          });
                        }}
                      >
                        الاحتفاظ بالرصاصة لليلة أخرى
                      </button>
                    )}
                  </div>
                </>
              )}
            </>
          )}
        </main>
        {lastWillModalNode}
        {hostManageModalNode}
        {leaveModalNode}
      </>
    );
  }

  /* 5. Night Result */
  if (snapshot.stage === 'night_result' && snapshot.lastNightOutcome) {
    const out = snapshot.lastNightOutcome;
    const hasKills = out.killedPlayerIds.length > 0;
    const killedWithWills = out.killedPlayerIds
      .map((id) => snapshot.players.find((p) => p.id === id))
      .filter((p): p is PublicPlayerView => Boolean(p && p.revealedLastWill));
    return (
      <>
        <TopBar
          startSlot={<span className="text-secondary tabular">الجولة {snapshot.round}</span>}
          endSlot={roomHeaderControls}
          showSoundToggle={false}
          onExit={requestLeaveRoom}
        />
        {connectionBannerNode}
        <main className="screen" style={{ justifyContent: 'center', alignItems: 'center', textAlign: 'center' }}>
          {(() => {
            const paper = buildDawnNewspaperHeadline(out);
            return (
              <article className="dawn-newspaper">
                <div className="dawn-newspaper-masthead">
                  <span className="row-center" style={{ gap: 6 }}>
                    <SunriseIcon size={15} />
                    <span>جريدة الفجر</span>
                  </span>
                  <span className="tabular">{paper.issueLabel}</span>
                </div>
                <h1 className="dawn-newspaper-headline">{paper.headline}</h1>
                <p className="dawn-newspaper-sub">{paper.subheadline}</p>
                <div className="dawn-newspaper-rule" />
                <div className={`surface-card ${hasKills ? 'accent-tint' : 'success-tint'}`} style={{ width: '100%', padding: 18 }}>
                  <div className="stack-xs">
                    {out.summaryLines.map((line, i) => (
                      <div key={i} className="heading-lg" style={{ fontSize: 18 }}>
                        {line}
                      </div>
                    ))}
                  </div>
                </div>
              </article>
            );
          })()}
          {snapshot.activeChaosEvent && (
            <div className="surface-card brass-tint" style={{ width: '100%', padding: 14 }}>
              <div style={{ fontWeight: 600, fontSize: 15, color: 'var(--brass)' }}>
                حدث عشوائي: {snapshot.activeChaosEvent.title}
              </div>
              <div className="text-secondary" style={{ fontSize: 13 }}>
                {snapshot.activeChaosEvent.description}
              </div>
            </div>
          )}
          {killedWithWills.length > 0 && (
            <div className="surface-card stack-xs" style={{ width: '100%', textAlign: 'start' }}>
              <span className="section-label" style={{ color: 'var(--brass)' }}>
                الوصية الأخيرة
              </span>
              {killedWithWills.map((p) => (
                <div key={p.id} style={{ fontSize: 14 }}>
                  <strong><bdi>{p.name}</bdi>:</strong> «{p.revealedLastWill}»
                </div>
              ))}
            </div>
          )}
          {isHost ? (
            <button
              type="button"
              className="btn btn-primary btn-full"
              onClick={handleHostAdvanceFromNightResult}
            >
              متابعة
            </button>
          ) : (
            <span className="text-muted">بانتظار المضيف للمتابعة…</span>
          )}
        </main>
        {leaveModalNode}
      </>
    );
  }

  /* 6. Discussion */
  if (snapshot.stage === 'discussion') {
    return (
      <>
        <TopBar
          startSlot={<span className="text-secondary tabular">الجولة {snapshot.round}</span>}
          endSlot={
            <div className="row-center" style={{ gap: 6 }}>
              {roomHeaderControls}
              {quickHideBtn}
              <span className="phase-badge">
                <SunIcon size={15} />
                <span>مرحلة النقاش</span>
              </span>
            </div>
          }
          showSoundToggle={false}
          onExit={requestLeaveRoom}
        />
        {connectionBannerNode}
        <main className="screen" style={{ paddingTop: 16 }}>
          <div className="stack-xs" style={{ textAlign: 'center' }}>
            <h1 className="heading-xl">ناقشوا فيما بينكم</h1>
            <p className="text-secondary" style={{ margin: 0 }}>
              من تعتقدون أنه المافيا؟
            </p>
          </div>
          {snapshot.activeChaosEvent && (
            <div className="surface-card brass-tint" style={{ padding: '10px 14px' }}>
              <div style={{ fontWeight: 600, fontSize: 14, color: 'var(--brass)' }}>
                حدث عشوائي: {snapshot.activeChaosEvent.title}
              </div>
              <div className="text-secondary" style={{ fontSize: 13 }}>
                {snapshot.activeChaosEvent.description}
              </div>
            </div>
          )}
          {snapshot.defenseTimer && (
            <DefenseCountdownCard
              playerName={snapshot.defenseTimer.playerName}
              endsAt={snapshot.defenseTimer.endsAt}
              isHost={isHost}
              onStop={handleHostStopDefense}
            />
          )}
          {snapshot.discussionEndsAt && (
            <DiscussionCountdownBox
              endsAt={snapshot.discussionEndsAt}
              isHost={isHost}
              onExtend={handleHostExtendDiscussion}
            />
          )}
          {mayorBanner && (
            <div className="surface-card brass-tint" style={{ padding: '10px 14px', textAlign: 'center', fontWeight: 600, color: 'var(--brass)' }}>
              {mayorBanner}
            </div>
          )}
          {liveReactionsBarNode}
          {mayorRevealButtonNode}
          {myPublic && !myPublic.alive ? (
            ghostPanelNode
          ) : (
            <>
              {quickRoleTooltipNode}
              <div className="stack-xs">
                {snapshot.players.map((p) => {
                  const isMuted = snapshot.mutedPlayerIdToday === p.id && p.alive;
                  return (
                    <div
                      key={p.id}
                      className={`player-row ${p.alive ? '' : 'dead'}`}
                      style={isMuted ? { borderColor: 'var(--brass-border)' } : undefined}
                    >
                      <div className="player-row-start">
                        <span className="seat-badge" style={{ width: 32, height: 32 }}>
                          {p.seatNumber}
                        </span>
                        <span className="player-name">
                          <bdi>{p.name}</bdi>
                        </span>
                      </div>
                      <div className="row-center" style={{ gap: 6 }}>
                        {isMuted && (
                          <span className="team-tag neutral">مُخرَس هذا النهار</span>
                        )}
                        {isHost && p.alive && !isMuted && (
                          <button
                            type="button"
                            className="btn btn-ghost"
                            style={{ minHeight: 32, paddingInline: 8, fontSize: 12 }}
                            onClick={() => handleHostStartDefense(p.id, p.name)}
                          >
                            دفاع 20ث
                          </button>
                        )}
                        {!p.connected && p.alive && (
                          <span className="text-muted" style={{ fontSize: 12 }}>
                            منقطع
                          </span>
                        )}
                        {!p.alive && <SkullIcon size={16} />}
                      </div>
                    </div>
                  );
                })}
              </div>
              {lastWillTriggerButton}
            </>
          )}
          <div className="screen-footer">
            {isHost ? (
              <div className="stack-xs">
                <button
                  type="button"
                  className="btn btn-primary btn-full"
                  onClick={handleHostStartVoting}
                >
                  ابدأ التصويت الجماعي
                </button>
                <div className="row-between" style={{ gap: 8 }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ flex: 1, minHeight: 40, fontSize: 13 }}
                    onClick={() => setTvModeOpen(true)}
                  >
                    شاشة العرض (TV)
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ flex: 1, minHeight: 40, fontSize: 13 }}
                    onClick={() => setManagePlayersOpen(true)}
                  >
                    إدارة اللاعبين
                  </button>
                </div>
              </div>
            ) : (
              <div className="surface-card" style={{ textAlign: 'center' }}>
                <span className="text-secondary">المضيف سيبدأ التصويت عند انتهاء النقاش</span>
              </div>
            )}
          </div>
        </main>
        {lastWillModalNode}
        {hostManageModalNode}
        {leaveModalNode}
      </>
    );
  }

  /* 7. Parallel Secret Voting */
  if (snapshot.stage === 'voting' && myPublic) {
    const aliveList = snapshot.players.filter((p) => p.alive);
    const alreadyVoted = snapshot.votedPlayerIds.includes(myPublic.id);
    return (
      <>
        <TopBar
          title="التصويت السري"
          startSlot={
            <span className="text-muted tabular">
              {snapshot.votedPlayerIds.length} من {aliveList.length}
            </span>
          }
          endSlot={
            <div className="row-center" style={{ gap: 6 }}>
              {roomHeaderControls}
              {quickHideBtn}
            </div>
          }
          showSoundToggle={false}
          onExit={() => setConfirmLeaveOpen(true)}
        />
        {connectionBannerNode}
        <main className="screen" style={{ paddingTop: 16 }}>
          {!myPublic.alive ? (
            <div className="stack-md">
              {snapshot.settings.ghostVoteEnabled && (
                <div className="surface-card brass-tint stack-xs" style={{ padding: 14 }}>
                  <div className="row-between">
                    <span style={{ fontWeight: 600, fontSize: 14.5, color: 'var(--brass)' }}>
                      صوت الشبح الأخير
                    </span>
                    <span
                      className={`team-tag ${
                        myPublic.ghostVoteUsed || alreadyVoted ? 'neutral' : 'citizens'
                      }`}
                    >
                      {myPublic.ghostVoteUsed || alreadyVoted
                        ? 'تم استخدام صوت الشبح'
                        : 'متاح مرة واحدة'}
                    </span>
                  </div>
                  {!myPublic.ghostVoteUsed && !alreadyVoted ? (
                    <>
                      <p className="text-secondary" style={{ margin: 0, fontSize: 13 }}>
                        يمكنك الإدلاء بصوت أخير مرة واحدة فقط طوال ما تبقى من الجيم
                      </p>
                      <div className="stack-xs">
                        {aliveList
                          .filter((p) =>
                            snapshot.runoffCandidateIds
                              ? snapshot.runoffCandidateIds.includes(p.id)
                              : true
                          )
                          .map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              className={`player-row selectable ${
                                voteSelection === p.id ? 'selected' : ''
                              }`}
                              onClick={() => setVoteSelection(p.id)}
                            >
                              <span className="player-name">
                                <bdi>{p.name}</bdi>
                              </span>
                              {voteSelection === p.id && <CheckIcon size={18} />}
                            </button>
                          ))}
                      </div>
                      <button
                        type="button"
                        className="btn btn-primary btn-full"
                        disabled={!voteSelection || voteSelection === 'skip' || voteSubmitting}
                        onClick={() => {
                          if (!voteSelection || voteSelection === 'skip' || voteSubmitting) return;
                          setVoteSubmitting(true);
                          playConfirm();
                          sendAction({
                            type: 'cast_vote',
                            targetId: voteSelection,
                          });
                        }}
                      >
                        {voteSubmitting ? 'جاري تسجيل صوت الشبح…' : 'استخدام صوت الشبح الأخير'}
                      </button>
                    </>
                  ) : (
                    <span className="text-muted" style={{ fontSize: 12.5 }}>
                      لقد استخدمت صوت الشبح الخاص بك في هذا الجيم.
                    </span>
                  )}
                </div>
              )}
              {ghostPanelNode}
              {isHost && (
                <button
                  type="button"
                  className="btn btn-ghost btn-full"
                  style={{ minHeight: 40, fontSize: 13 }}
                  onClick={finalizeDayVotingHost}
                >
                  إنهاء التصويت بالأصوات الحالية ({snapshot.votedPlayerIds.length} من {aliveList.length})
                </button>
              )}
            </div>
          ) : alreadyVoted ? (
            <div className="stack-sm" style={{ marginBlock: 'auto', textAlign: 'center', alignItems: 'center' }}>
              <div className="role-crest-box" style={{ width: 64, height: 64 }}>
                <BallotIcon size={28} />
              </div>
              <h2 className="heading-lg">تم تسجيل صوتك</h2>
              <p className="text-secondary" style={{ margin: 0 }}>
                بانتظار بقية اللاعبين ({snapshot.votedPlayerIds.length} من {aliveList.length})
              </p>
              {isHost && (
                <div className="stack-xs" style={{ width: '100%', marginTop: 12 }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-full"
                    style={{ minHeight: 40, fontSize: 13 }}
                    onClick={() => setManagePlayersOpen(true)}
                  >
                    إدارة اللاعبين (تخطي / إخراج)
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-full"
                    style={{ minHeight: 40, fontSize: 13 }}
                    onClick={finalizeDayVotingHost}
                  >
                    إنهاء التصويت بالأصوات الحالية
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              {mayorRevealButtonNode}
              {snapshot.runoffCandidateIds && (
                <div className="surface-card brass-tint" style={{ padding: '8px 12px', fontSize: 13 }}>
                  جولة تصويت فاصلة بين المتعادلين فقط
                </div>
              )}
              <h2 className="heading-lg">اختر المشتبه به لإقصائه</h2>
              <div className="stack-xs">
                {aliveList
                  .filter((p) => {
                    if (p.id === myPublic.id) return false;
                    if (snapshot.runoffCandidateIds) {
                      return snapshot.runoffCandidateIds.includes(p.id);
                    }
                    return true;
                  })
                  .map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className={`player-row selectable ${
                        voteSelection === p.id ? 'selected' : ''
                      }`}
                      onClick={() => setVoteSelection(p.id)}
                    >
                      <span className="player-name">
                        <bdi>{p.name}</bdi>
                      </span>
                      {voteSelection === p.id && <CheckIcon size={18} />}
                    </button>
                  ))}
                <button
                  type="button"
                  className={`player-row selectable ${
                    voteSelection === 'skip' ? 'selected' : ''
                  }`}
                  onClick={() => setVoteSelection('skip')}
                >
                  <span className="player-name text-secondary">تخطي التصويت</span>
                  {voteSelection === 'skip' && <CheckIcon size={18} />}
                </button>
              </div>
              <div className="screen-footer">
                <button
                  type="button"
                  className="btn btn-primary btn-full"
                  disabled={voteSelection === null || voteSubmitting}
                  onClick={() => {
                    if (voteSubmitting || voteSelection === null) return;
                    setVoteSubmitting(true);
                    sendAction({
                      type: 'cast_vote',
                      targetId: voteSelection === 'skip' ? null : voteSelection,
                    });
                  }}
                >
                  {voteSubmitting ? 'جاري التسجيل…' : 'تأكيد الصوت'}
                </button>
              </div>
            </>
          )}
        </main>
        {hostManageModalNode}
        {leaveModalNode}
      </>
    );
  }

  /* 8. Vote Result */
  if (snapshot.stage === 'vote_result' && snapshot.lastVoteOutcome) {
    const out = snapshot.lastVoteOutcome;
    const eliminated = out.eliminatedPlayerId
      ? snapshot.players.find((p) => p.id === out.eliminatedPlayerId)
      : null;

    return (
      <>
        <TopBar
          title="نتيجة التصويت"
          endSlot={roomHeaderControls}
          showSoundToggle={false}
          onExit={requestLeaveRoom}
        />
        {connectionBannerNode}
        <main className="screen" style={{ paddingTop: 20 }}>
          <div className={`surface-card ${eliminated ? 'accent-tint' : 'elevated'} stack-sm`} style={{ textAlign: 'center', padding: 24 }}>
            <h2 className="heading-xl">
              {eliminated ? (
                <>تم إقصاء <bdi>{eliminated.name}</bdi></>
              ) : (
                'لم يُقصَ أحد'
              )}
            </h2>
            {eliminated?.revealedRole && (
              <span className={`team-tag ${ROLES[eliminated.revealedRole].team}`} style={{ alignSelf: 'center' }}>
                {ROLES[eliminated.revealedRole].name}
              </span>
            )}
            {eliminated?.revealedLastWill && (
              <div
                className="surface-card"
                style={{ textAlign: 'start', padding: '10px 14px', marginTop: 6 }}
              >
                <span className="text-muted" style={{ display: 'block', marginBottom: 2 }}>
                  الوصية الأخيرة:
                </span>
                <span style={{ fontSize: 14 }}>«{eliminated.revealedLastWill}»</span>
              </div>
            )}
          </div>
          {snapshot.settings.showVotes && out.votes.length > 0 && (
            <section className="surface-card stack-sm">
              <h3 className="section-label">تفاصيل الأصوات</h3>
              <div className="stack-xs">
                {out.votes.map((v) => {
                  const voter = snapshot.players.find((p) => p.id === v.voterId);
                  const target = v.targetId
                    ? snapshot.players.find((p) => p.id === v.targetId)
                    : null;
                  return (
                    <div
                      key={v.voterId}
                      className="row-between"
                      style={{
                        paddingBlock: 6,
                        borderBottom: '1px solid var(--border-subtle)',
                        fontSize: 14,
                      }}
                    >
                      <span>
                        <bdi>{voter?.name}</bdi>
                        {v.weight > 1 ? ' (×2)' : ''}
                      </span>
                      <span className="text-secondary">
                        {target ? (
                          <>
                            صوّت ضد{' '}
                            <strong style={{ color: 'var(--text-primary)' }}>
                              <bdi>{target.name}</bdi>
                            </strong>
                          </>
                        ) : (
                          'تخطى التصويت'
                        )}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
          <div className="screen-footer">
            {isHost ? (
              <button
                type="button"
                className="btn btn-primary btn-full"
                onClick={handleHostContinueAfterVote}
              >
                {snapshot.winner
                  ? 'عرض النتيجة النهائية'
                  : out.runoffRequired
                  ? 'بدء جولة التصويت الفاصلة'
                  : out.hunterRevengePending
                  ? 'انتقام الصياد'
                  : 'الانتقال إلى الليلة التالية'}
              </button>
            ) : (
              <span className="text-muted" style={{ textAlign: 'center' }}>
                بانتظار المضيف…
              </span>
            )}
          </div>
        </main>
        {leaveModalNode}
      </>
    );
  }

  /* 9. Hunter Revenge */
  if (snapshot.stage === 'hunter_revenge') {
    const isMeHunter = snapshot.pendingHunterId === myPlayerId;
    const aliveList = snapshot.players.filter((p) => p.alive);
    return (
      <>
        <TopBar
          title="انتقام الصياد"
          endSlot={roomHeaderControls}
          showSoundToggle={false}
          onExit={requestLeaveRoom}
        />
        {connectionBannerNode}
        <main className="screen" style={{ paddingTop: 20 }}>
          {!isMeHunter ? (
            <div className="stack-sm" style={{ marginBlock: 'auto', textAlign: 'center' }}>
              <h2 className="heading-lg">الصياد يختار هدفه الأخير…</h2>
            </div>
          ) : (
            <>
              <h2 className="heading-lg">اختر لاعباً لتقصيه معك</h2>
              <div className="stack-xs">
                {aliveList.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className={`player-row selectable ${
                      hunterSelection === p.id ? 'selected' : ''
                    }`}
                    onClick={() => setHunterSelection(p.id)}
                  >
                    <span className="player-name">
                      <bdi>{p.name}</bdi>
                    </span>
                    {hunterSelection === p.id && <CheckIcon size={18} />}
                  </button>
                ))}
              </div>
              <div className="screen-footer">
                <button
                  type="button"
                  className="btn btn-primary btn-full"
                  disabled={!hunterSelection}
                  onClick={() =>
                    hunterSelection &&
                    sendAction({ type: 'hunter_shoot', targetId: hunterSelection })
                  }
                >
                  تأكيد الانتقام
                </button>
              </div>
            </>
          )}
        </main>
        {leaveModalNode}
      </>
    );
  }

  /* 10. Game Over */
  if (snapshot.stage === 'game_over' && snapshot.winner) {
    const pseudoPlayers: Player[] = snapshot.players.map((p) => ({
      id: p.id,
      seatNumber: p.seatNumber,
      name: p.name,
      role: p.revealedRole ?? 'citizen',
      alive: p.alive,
      eliminatedRound: p.eliminatedRound,
      eliminationOrder: p.eliminationOrder,
    }));
    const awards = computeRoundAwards(pseudoPlayers, snapshot.winner, snapshot.history);

    return (
      <>
        <TopBar
          title="نهاية اللعبة"
          endSlot={roomHeaderControls}
          showSoundToggle={false}
          onExit={requestLeaveRoom}
        />
        {connectionBannerNode}
        <main className="screen" style={{ paddingTop: 20 }}>
          <div className="surface-card brass-tint stack-sm" style={{ textAlign: 'center', alignItems: 'center', padding: 24 }}>
            <TrophyIcon size={34} />
            <h1 className="heading-xl">{snapshot.winner.title}</h1>
            <p className="text-secondary" style={{ margin: 0 }}>
              {snapshot.winner.reason}
            </p>
          </div>

          {awards.length > 0 && (
            <section className="surface-card stack-sm">
              <h2 className="section-label">ألقاب الجولة</h2>
              <div className="stack-xs">
                {awards.map((aw) => (
                  <div
                    key={aw.title}
                    className="row-between"
                    style={{
                      paddingBlock: 6,
                      borderBottom: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div className="stack-xs" style={{ gap: 2 }}>
                      <span style={{ fontWeight: 600, fontSize: 14, color: 'var(--brass)' }}>
                        {aw.title}
                      </span>
                      <span className="text-muted">{aw.detail}</span>
                    </div>
                    <span style={{ fontWeight: 600, fontSize: 14 }}>
                      <bdi>{aw.playerName}</bdi>
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="stack-xs">
            <h2 className="section-label">كشف جميع الأدوار</h2>
            {snapshot.players.map((p) => {
              const role = p.revealedRole ? ROLES[p.revealedRole] : null;
              return (
                <div key={p.id} className="player-row">
                  <div className="player-row-start">
                    {p.revealedRole && (
                      <div className="role-crest-box" style={{ width: 36, height: 36 }}>
                        <RoleCrest role={p.revealedRole} size={18} />
                      </div>
                    )}
                    <span className="player-name">
                      <bdi>{p.name}</bdi>
                    </span>
                  </div>
                  {role && <span className={`team-tag ${role.team}`}>{role.name}</span>}
                </div>
              );
            })}
          </section>

          {myGhostGuessIds.length > 0 && (() => {
            const dangerIds = new Set(
              snapshot.players
                .filter(
                  (p) =>
                    p.revealedRole &&
                    (isMafiaTeam(p.revealedRole) || p.revealedRole === 'serial_killer')
                )
                .map((p) => p.id)
            );
            const correctCount = myGhostGuessIds.filter((id) => dangerIds.has(id)).length;
            return (
              <section className="surface-card stack-xs">
                <h2 className="section-label" style={{ color: 'var(--brass)' }}>
                  نتيجة توقعك من عالم الأشباح (للتسلية فقط)
                </h2>
                <span style={{ fontSize: 15, fontWeight: 600 }}>
                  أصبت {correctCount} من {myGhostGuessIds.length} توقعات
                </span>
                <div className="stack-xs">
                  {myGhostGuessIds.map((id) => {
                    const p = snapshot.players.find((x) => x.id === id);
                    if (!p) return null;
                    const hit = dangerIds.has(id);
                    return (
                      <div key={id} className="row-between" style={{ fontSize: 13 }}>
                        <span><bdi>{p.name}</bdi></span>
                        <span className={`team-tag ${hit ? 'citizens' : 'mafia'}`}>
                          {hit ? 'توقع صحيح' : 'توقع خاطئ'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })()}

          {snapshot.history.length > 0 && (
            <section className="surface-card stack-xs">
              <button
                type="button"
                className="row-between"
                style={{ width: '100%' }}
                onClick={() => setTimelineOpen((v) => !v)}
              >
                <span className="section-label">ملف القضية — تسلسل الليالي والأيام</span>
                <ChevronDownIcon
                  size={16}
                  className={timelineOpen ? 'rotated' : undefined}
                />
              </button>
              {timelineOpen &&
                snapshot.history.map((h) => (
                  <div
                    key={h.round}
                    className="stack-xs"
                    style={{
                      gap: 4,
                      paddingTop: 8,
                      borderTop: '1px solid var(--border-subtle)',
                    }}
                  >
                    <span className="text-muted tabular" style={{ color: 'var(--brass)', fontWeight: 600 }}>
                      ملف الليلة / اليوم {String(h.round).padStart(2, '0')}
                    </span>
                    {h.events.map((ev, i) => (
                      <span key={i} className="text-secondary" style={{ fontSize: 13 }}>
                        • {ev}
                      </span>
                    ))}
                  </div>
                ))}
            </section>
          )}

          {privateRole && !isMafiaTeam(privateRole.role) && Object.keys(nightDecoyGuesses).length > 0 && (() => {
            const mafiaIds = new Set(
              snapshot.players
                .filter((p) => p.revealedRole && isMafiaTeam(p.revealedRole))
                .map((p) => p.id)
            );
            const entries = Object.entries(nightDecoyGuesses);
            const hits = entries.filter(([, id]) => mafiaIds.has(id)).length;
            return (
              <section className="surface-card stack-xs">
                <span className="section-label" style={{ color: 'var(--brass)' }}>
                  تخميناتك السرية أثناء الليل
                </span>
                <span className="text-secondary" style={{ fontSize: 14 }}>
                  {entries.length === 1
                    ? `أصبت المافيا في ${hits} من 1 (ليلة واحدة)`
                    : `أصبت المافيا في ${hits} من ${formatNightsCount(entries.length)}`}
                </span>
              </section>
            );
          })()}

          {/* Secondary actions inside scrollable area so the sticky footer stays compact */}
          <section className="stack-xs" style={{ paddingTop: 4 }}>
            {isHost ? (
              <button
                type="button"
                className="btn btn-ghost btn-full"
                style={{ minHeight: 42, fontSize: 14 }}
                onClick={handleHostReturnToLobby}
              >
                العودة للوبي لتعديل الأدوار
              </button>
            ) : (
              <span className="text-muted" style={{ textAlign: 'center', fontSize: 13 }}>
                بانتظار المضيف لبدء جولة جديدة…
              </span>
            )}
            <button
              type="button"
              className="btn btn-ghost"
              style={{
                alignSelf: 'center',
                minHeight: 36,
                paddingInline: 14,
                fontSize: 13,
                color: 'var(--brass)',
                borderColor: 'transparent',
                backgroundColor: 'transparent',
                gap: 6,
              }}
              onClick={() => void openExternalUrl(KOFI_URL)}
            >
              <CoffeeIcon size={15} />
              <span>أعجبتك اللعبة؟ ادعم المطور</span>
            </button>
          </section>

          <div className="screen-footer">
            {shareRecapStatus && (
              <div
                role="status"
                className="text-muted"
                style={{ textAlign: 'center', fontSize: 12.5, color: 'var(--brass)' }}
              >
                {shareRecapStatus}
              </div>
            )}
            <div className="row-between" style={{ gap: 8 }}>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ flex: 1.2, minHeight: 46, fontSize: 14, paddingInline: 12 }}
                onClick={async () => {
                  setShareRecapStatus('جاري تجهيز الصورة…');
                  const res = await shareOrDownloadRecapCard({
                    winner: snapshot.winner!,
                    players: pseudoPlayers,
                    roundsPlayed: snapshot.round,
                    awards,
                  });
                  if (res === 'shared') {
                    playConfirm();
                    setShareRecapStatus('تمت مشاركة جريدة الفجر');
                  } else if (res === 'downloaded') {
                    playConfirm();
                    setShareRecapStatus('تم حفظ صورة جريدة الفجر');
                  } else if (res === 'cancelled') {
                    setShareRecapStatus(null);
                  } else {
                    setShareRecapStatus('تعذّر تجهيز صورة جريدة الفجر');
                  }
                  if (res !== 'cancelled') {
                    window.setTimeout(() => setShareRecapStatus(null), 3000);
                  }
                }}
              >
                <ShareIcon size={17} />
                <span>مشاركة جريدة الفجر</span>
              </button>
              {isHost && (
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ flex: 1, minHeight: 46, fontSize: 14, paddingInline: 12 }}
                  onClick={handleHostStartMatch}
                >
                  جولة جديدة
                </button>
              )}
            </div>
          </div>
        </main>
        {leaveModalNode}
      </>
    );
  }

  return null;
};

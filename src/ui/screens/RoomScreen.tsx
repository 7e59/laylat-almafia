import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  NARRATOR_CAPTIONS,
  playNarratorClip,
  stopNarrator,
  unlockNarratorAudio,
  type NarratorClipId,
} from '../../audio/narrator';
import {
  playAlert,
  playConfirm,
  playMorning,
  playVictory,
  startNightAmbience,
  stopNightAmbience,
} from '../../audio/soundEngine';
import { computeRoundAwards } from '../../engine/awards';
import {
  assignPlayers,
  countRoleSlots,
  createDefaultSettings,
  createEmptyNightActions,
  getAlivePlayers,
  getLoverPartner,
  getMafiaTeammates,
  getMaxMafiaForPlayers,
  getRoleSeatCost,
  inspectPlayerForDetective,
  inspectPlayerForSpy,
  resolveDayVotes,
  resolveHunterRevenge,
  resolveNightPhase,
  sanitizeSettings,
} from '../../engine/gameEngine';
import { isMafiaTeam, ROLES, SPECIAL_ROLE_ORDER } from '../../engine/roles';
import type {
  GameSettings,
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
  type ClientRoomController,
  type HostRoomController,
} from '../../network/peerRoom';
import type {
  ClientToHostMsg,
  HostToClientMsg,
  NightRoleStepId,
  PrivateRolePayload,
  PublicPlayerView,
  RoomPublicSnapshot,
} from '../../network/roomProtocol';
import { PeekCard } from '../components/PeekCard';
import { RoleModal } from '../components/RoleModal';
import { TopBar } from '../components/TopBar';
import {
  BallotIcon,
  CheckIcon,
  ChevronDownIcon,
  ClockIcon,
  CloseIcon,
  InfoIcon,
  MoonIcon,
  RoleCrest,
  SettingsIcon,
  SkullIcon,
  SunIcon,
  SunriseIcon,
  TrophyIcon,
  UsersIcon,
} from '../icons/Icons';

const PUBLIC_WEB_URL = 'https://7e59.github.io/laylat-almafia/';
const SESSION_KEY = 'laylat_almafia_room_session_v1';

interface SavedRoomSession {
  roomCode: string;
  playerId: string;
  name: string;
}

function loadSavedRoomSession(): SavedRoomSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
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

function saveRoomSession(session: SavedRoomSession | null): void {
  try {
    if (!session) {
      localStorage.removeItem(SESSION_KEY);
    } else {
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    }
  } catch {
    // ignore
  }
}

interface RoomScreenProps {
  initialRoomCode?: string;
  onExit: () => void;
}

interface HostPeerRecord {
  peerId: string; // 'HOST' for host self
  playerId: string;
  name: string;
  connected: boolean;
}

function stepWakeClip(step: NightRoleStepId): NarratorClipId {
  return `${step}_wake` as NarratorClipId;
}

function stepSleepClip(step: NightRoleStepId): NarratorClipId {
  return `${step}_sleep` as NarratorClipId;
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
  onExit,
}) => {
  const [entryMode, setEntryMode] = useState<'choose' | 'host' | 'guest'>(
    initialRoomCode ? 'guest' : 'choose'
  );
  const [savedSession, setSavedSession] = useState<SavedRoomSession | null>(() =>
    loadSavedRoomSession()
  );
  const [myName, setMyName] = useState(() => loadSavedRoomSession()?.name ?? '');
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
  const [hunterSelection, setHunterSelection] = useState<string | null>(null);
  const [lobbySettingsOpen, setLobbySettingsOpen] = useState(false);
  const [infoRole, setInfoRole] = useState<RoleId | null>(null);
  const [nowTs, setNowTs] = useState(() => Date.now());

  // Controllers & Host authoritative refs
  const hostCtrlRef = useRef<HostRoomController | null>(null);
  const clientCtrlRef = useRef<ClientRoomController | null>(null);
  const voiceEnabledRef = useRef(voiceEnabled);
  voiceEnabledRef.current = voiceEnabled;

  const hostStateRef = useRef<{
    roomCode: string;
    peers: HostPeerRecord[];
    settings: GameSettings;
    players: Player[];
    stage: RoomPublicSnapshot['stage'];
    round: number;
    activeNightStep: NightRoleStepId | null;
    narratorCaption: string;
    discussionEndsAt: number | null;
    nightQueue: NightRoleStepId[];
    nightActions: NightActionState;
    lastDoctorTargetId: string | null;
    lastNightOutcome: RoomPublicSnapshot['lastNightOutcome'];
    votes: VoteRecord[];
    lastVoteOutcome: RoomPublicSnapshot['lastVoteOutcome'];
    pendingHunterId: string | null;
    readyPlayerIds: Set<string>;
    history: RoundLog[];
    winner: RoomPublicSnapshot['winner'];
    nightStepDoneResolver: (() => void) | null;
  }>({
    roomCode: '',
    peers: [],
    settings: createDefaultSettings(),
    players: [],
    stage: 'lobby',
    round: 1,
    activeNightStep: null,
    narratorCaption: '',
    discussionEndsAt: null,
    nightQueue: [],
    nightActions: createEmptyNightActions(),
    lastDoctorTargetId: null,
    lastNightOutcome: null,
    votes: [],
    lastVoteOutcome: null,
    pendingHunterId: null,
    readyPlayerIds: new Set(),
    history: [],
    winner: null,
    nightStepDoneResolver: null,
  });

  useEffect(() => {
    return () => {
      stopNarrator();
      stopNightAmbience();
      hostCtrlRef.current?.destroy();
      clientCtrlRef.current?.destroy();
    };
  }, []);

  // Ambient night audio during night stage
  useEffect(() => {
    if (snapshot?.stage === 'night') {
      startNightAmbience();
    } else {
      stopNightAmbience();
    }
  }, [snapshot?.stage]);

  // Live tick for synchronized discussion countdown
  useEffect(() => {
    if (snapshot?.stage !== 'discussion' || !snapshot.discussionEndsAt) return;
    setNowTs(Date.now());
    const id = window.setInterval(() => setNowTs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [snapshot?.stage, snapshot?.discussionEndsAt]);

  const buildSnapshot = (): RoomPublicSnapshot => {
    const hs = hostStateRef.current;
    const isGameOver = hs.stage === 'game_over';
    const publicPlayers: PublicPlayerView[] =
      hs.stage === 'lobby'
        ? hs.peers.map((p, idx) => ({
            id: p.playerId,
            seatNumber: idx + 1,
            name: p.name,
            alive: true,
            isHost: p.peerId === 'HOST',
            connected: p.connected,
          }))
        : hs.players.map((p) => {
            const peer = hs.peers.find((x) => x.playerId === p.id);
            const showRole =
              isGameOver || (!p.alive && hs.settings.revealEliminatedRole);
            return {
              id: p.id,
              seatNumber: p.seatNumber,
              name: p.name,
              alive: p.alive,
              isHost: peer?.peerId === 'HOST',
              connected: peer?.connected ?? false,
              eliminatedRound: p.eliminatedRound,
              revealedRole: showRole ? p.role : undefined,
            };
          });

    return {
      roomCode: hs.roomCode,
      stage: hs.stage,
      round: hs.round,
      settings: hs.settings,
      players: publicPlayers,
      activeNightStep: hs.activeNightStep,
      narratorCaption: hs.narratorCaption,
      discussionEndsAt: hs.discussionEndsAt,
      lastDoctorTargetId: hs.lastDoctorTargetId,
      lastNightOutcome: hs.lastNightOutcome,
      lastVoteOutcome: hs.lastVoteOutcome,
      pendingHunterId: hs.pendingHunterId,
      votedPlayerIds: hs.votes.map((v) => v.voterId),
      readyPlayerIds: Array.from(hs.readyPlayerIds),
      history: hs.history,
      winner: hs.winner,
    };
  };

  const broadcastState = () => {
    const snap = buildSnapshot();
    setSnapshot(snap);
    hostCtrlRef.current?.broadcast({ type: 'state', snapshot: snap });
  };

  const getActiveStepsForNight = (players: Player[], round: number): NightRoleStepId[] => {
    const steps: NightRoleStepId[] = ['mafia'];
    const rolesInGame = new Set(players.map((p) => p.role));
    if (rolesInGame.has('silencer')) steps.push('silencer');
    if (rolesInGame.has('spy')) steps.push('spy');
    if (rolesInGame.has('doctor')) steps.push('doctor');
    if (rolesInGame.has('bodyguard')) steps.push('bodyguard');
    if (rolesInGame.has('detective')) steps.push('detective');
    if (rolesInGame.has('gambler') && round === 1) steps.push('gambler');
    return steps;
  };

  const hasAliveActorForStep = (players: Player[], step: NightRoleStepId): boolean => {
    const alive = getAlivePlayers(players);
    if (step === 'mafia') return alive.some((p) => p.role === 'mafia' || p.role === 'godfather');
    return alive.some((p) => p.role === step);
  };

  const runAutomatedNightSequence = async () => {
    const hs = hostStateRef.current;
    hs.stage = 'night';
    hs.nightActions = createEmptyNightActions();
    hs.activeNightStep = null;
    hs.narratorCaption = NARRATOR_CAPTIONS.night_start;
    broadcastState();

    if (voiceEnabledRef.current) {
      await playNarratorClip('night_start');
    } else {
      await sleep(1400);
    }
    await sleep(800);

    const steps = getActiveStepsForNight(hs.players, hs.round);

    for (const step of steps) {
      if (hs.stage !== 'night') return;

      hs.activeNightStep = step;
      hs.narratorCaption = NARRATOR_CAPTIONS[stepWakeClip(step)];
      broadcastState();

      if (voiceEnabledRef.current) {
        await playNarratorClip(stepWakeClip(step));
      }

      const actorAlive = hasAliveActorForStep(hs.players, step);
      if (actorAlive) {
        // Wait for player action (with 45s safety timeout)
        await new Promise<void>((resolve) => {
          hs.nightStepDoneResolver = resolve;
          window.setTimeout(() => {
            if (hs.nightStepDoneResolver === resolve) {
              hs.nightStepDoneResolver = null;
              resolve();
            }
          }, 45000);
        });
      } else {
        // Realistic decoy call so nobody knows this role was eliminated!
        await sleep(4500);
      }

      if (hs.stage !== 'night') return;

      hs.activeNightStep = null;
      hs.narratorCaption = NARRATOR_CAPTIONS[stepSleepClip(step)];
      broadcastState();

      if (voiceEnabledRef.current) {
        await playNarratorClip(stepSleepClip(step));
      } else {
        await sleep(900);
      }
      await sleep(600);
    }

    // Resolve night & announce morning!
    const resolved = resolveNightPhase({
      phase: 'night',
      round: hs.round,
      settings: hs.settings,
      players: hs.players,
      currentTurnIndex: 0,
      nightActions: hs.nightActions,
      lastDoctorTargetId: hs.lastDoctorTargetId,
      lastNightOutcome: null,
      dayVotes: [],
      lastVoteOutcome: null,
      pendingHunterId: null,
      history: hs.history,
      winner: null,
    });

    hs.players = resolved.players;
    hs.lastDoctorTargetId = hs.nightActions.doctorTargetId ?? null;
    hs.lastNightOutcome = resolved.outcome;
    hs.history = appendRoundLog(hs.history, hs.round, resolved.outcome.timelineEvents);
    hs.winner = resolved.winner;
    hs.stage = 'night_result';
    hs.narratorCaption = NARRATOR_CAPTIONS.morning_wake;
    broadcastState();

    if (voiceEnabledRef.current) {
      await playNarratorClip('morning_wake');
    } else if (resolved.outcome.killedPlayerIds.length > 0) {
      playAlert();
    } else {
      playMorning();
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
        lastNightOutcome: hs.lastNightOutcome,
        dayVotes: hs.votes,
        lastVoteOutcome: null,
        pendingHunterId: null,
        history: hs.history,
        winner: null,
      },
      hs.votes,
      false
    );

    hs.players = resolved.players;
    hs.votes = [];
    hs.lastVoteOutcome = resolved.outcome;
    hs.history = appendRoundLog(hs.history, hs.round, resolved.outcome.timelineEvents);
    hs.pendingHunterId = resolved.pendingHunterId;
    hs.winner = resolved.winner;
    hs.stage = 'vote_result';
    broadcastState();
  };

  const handleHostForceSkipNightStep = () => {
    const hs = hostStateRef.current;
    const resolver = hs.nightStepDoneResolver;
    hs.nightStepDoneResolver = null;
    resolver?.();
  };
  const handleHostActionFromPlayer = (playerId: string, msg: ClientToHostMsg) => {
    const hs = hostStateRef.current;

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
      if (!actor) return;

      if (msg.step === 'mafia') {
        hs.nightActions.mafiaTargets = msg.targets;
      } else if (msg.step === 'silencer') {
        hs.nightActions.silencerTargetId = msg.targets[0];
        if (hs.nightActions.mafiaTargets.length === 0 && msg.targets[0]) {
          hs.nightActions.mafiaTargets = [msg.targets[0]];
        }
      } else if (msg.step === 'spy') {
        hs.nightActions.spyChoice = msg.spyChoice;
        if (msg.spyChoice === 'kill') {
          hs.nightActions.mafiaTargets = msg.targets;
        } else if (msg.spyChoice === 'spy' && msg.targets[0]) {
          hs.nightActions.spyTargetId = msg.targets[0];
          const target = hs.players.find((p) => p.id === msg.targets[0]);
          if (target) {
            const info = inspectPlayerForSpy(target);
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
        hs.nightActions.doctorTargetId = msg.targets[0];
      } else if (msg.step === 'bodyguard') {
        hs.nightActions.bodyguardTargetId = msg.targets[0];
      } else if (msg.step === 'detective' && msg.targets[0]) {
        hs.nightActions.detectiveTargetId = msg.targets[0];
        const target = hs.players.find((p) => p.id === msg.targets[0]);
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
          const peer = hs.peers.find((x) => x.playerId === playerId);
          if (peer?.peerId === 'HOST') {
            setPrivateFeedback(fb);
          } else if (peer) {
            hostCtrlRef.current?.sendTo(peer.peerId, { type: 'private_feedback', ...fb });
          }
        }
      } else if (msg.step === 'gambler' && msg.targets[0]) {
        actor.gamblerTargetId = msg.targets[0];
      }

      const resolver = hs.nightStepDoneResolver;
      hs.nightStepDoneResolver = null;
      resolver?.();
      return;
    }

    if (msg.type === 'cast_vote' && hs.stage === 'voting') {
      const voter = hs.players.find((p) => p.id === playerId && p.alive);
      if (!voter) return;
      if (hs.votes.some((v) => v.voterId === playerId)) return;

      hs.votes.push({
        voterId: playerId,
        targetId: msg.targetId,
        weight: voter.role === 'mayor' ? 2 : 1,
      });

      const aliveCount = getAlivePlayers(hs.players).length;
      if (hs.votes.length < aliveCount) {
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
          lastNightOutcome: hs.lastNightOutcome,
          dayVotes: [],
          lastVoteOutcome: hs.lastVoteOutcome,
          pendingHunterId: hs.pendingHunterId,
          history: hs.history,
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

  const handleStartHost = () => {
    unlockNarratorAudio();
    const cleanName = myName.trim() || 'المضيف';
    setErrorMsg(null);
    setConnecting(true);

    const ctrl = createHostRoom({
      onOpen: (code) => {
        setConnecting(false);
        const hs = hostStateRef.current;
        hs.roomCode = code;
        hs.stage = 'lobby';
        hs.peers = [{ peerId: 'HOST', playerId: 'p_1', name: cleanName, connected: true }];
        setMyPlayerId('p_1');
        broadcastState();

        const joinUrl = `${PUBLIC_WEB_URL}?room=${code}`;
        QRCode.toDataURL(joinUrl, {
          width: 196,
          margin: 1,
          color: { dark: '#f4f0ec', light: '#151317' },
        })
          .then(setQrDataUrl)
          .catch(() => {});
      },
      onClientMessage: (peerId, msg) => {
        const hs = hostStateRef.current;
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
            const snap = buildSnapshot();
            setSnapshot(snap);
            ctrl.sendTo(peerId, {
              type: 'joined',
              playerId: match.playerId,
              snapshot: snap,
            });

            // Resend private role so the player resumes seamlessly
            const playerObj = hs.players.find((p) => p.id === match.playerId);
            if (playerObj) {
              const mates = getMafiaTeammates(hs.players, playerObj.id).map((m) => ({
                id: m.id,
                name: m.name,
                role: m.role,
              }));
              const partner = getLoverPartner(hs.players, playerObj.id);
              ctrl.sendTo(peerId, {
                type: 'private_role',
                payload: {
                  role: playerObj.role,
                  teammates: mates,
                  loverPartner: partner
                    ? { id: partner.id, name: partner.name }
                    : undefined,
                },
              });
            }
            ctrl.broadcast({ type: 'state', snapshot: snap });
            return;
          }

          if (hs.peers.length >= 20) {
            ctrl.sendTo(peerId, { type: 'error', message: 'الغرفة ممتلئة' });
            return;
          }
          const existing = hs.peers.find((p) => p.peerId === peerId);
          const assignedId = existing?.playerId ?? `p_${hs.peers.length + 1}`;
          if (!existing) {
            hs.peers.push({
              peerId,
              playerId: assignedId,
              name: msg.name.trim() || `لاعب ${hs.peers.length + 1}`,
              connected: true,
            });
          } else {
            existing.connected = true;
          }
          const snap = buildSnapshot();
          setSnapshot(snap);
          ctrl.sendTo(peerId, { type: 'joined', playerId: assignedId, snapshot: snap });
          ctrl.broadcast({ type: 'state', snapshot: snap });
          return;
        }

        const peer = hs.peers.find((p) => p.peerId === peerId);
        if (peer) {
          handleHostActionFromPlayer(peer.playerId, msg);
        }
      },
      onClientDisconnect: (peerId) => {
        const hs = hostStateRef.current;
        if (hs.stage === 'lobby') {
          hs.peers = hs.peers.filter((p) => p.peerId !== peerId);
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
        setConnecting(false);
        setErrorMsg(msg);
      },
    });

    hostCtrlRef.current = ctrl;
  };

  const handleJoinGuest = (overrideCode?: string, overrideName?: string, reconnectId?: string) => {
    const code = (overrideCode ?? joinCode).replace(/\D/g, '');
    const playerNameToUse = (overrideName ?? myName).trim() || 'لاعب';
    if (code.length !== 4) {
      setErrorMsg('أدخل رمز الغرفة المكوّن من 4 أرقام');
      return;
    }
    setErrorMsg(null);
    setConnecting(true);

    const matchingReconnectId =
      reconnectId ??
      (savedSession?.roomCode === code ? savedSession.playerId : undefined);

    const ctrl = joinHostRoom(
      code,
      playerNameToUse,
      {
        onConnected: () => {
          setConnecting(false);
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
          } else if (msg.type === 'state') {
            setSnapshot(msg.snapshot);
            if (msg.snapshot.stage === 'game_over') {
              playVictory();
            }
          } else if (msg.type === 'private_role') {
            setPrivateRole(msg.payload);
            setPeekedRole(false);
            setSentRoleReady(false);
            setPrivateFeedback(null);
          } else if (msg.type === 'private_feedback') {
            setPrivateFeedback({
              title: msg.title,
              detail: msg.detail,
              isAlert: msg.isAlert,
            });
          } else if (msg.type === 'error') {
            setErrorMsg(msg.message);
          }
        },
        onDisconnect: () => {
          setErrorMsg('انقطع الاتصال بالغرفة — يمكنك الضغط على العودة للغرفة السابقة');
          setSnapshot(null);
          setEntryMode('choose');
        },
        onError: (msg) => {
          setConnecting(false);
          setErrorMsg(msg);
        },
      },
      matchingReconnectId
    );

    clientCtrlRef.current = ctrl;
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
      const slots = countRoleSlots(current);
      const mafiaRole = isMafiaTeam(roleId);
      const cost = getRoleSeatCost(roleId);
      if (mafiaRole && slots.mafiaSpecials >= current.mafiaCount) return;
      if (!mafiaRole && slots.citizensRemaining < cost) return;
    }
    hs.settings = sanitizeSettings({
      ...current,
      specialRoles: {
        ...current.specialRoles,
        [roleId]: !currentlyOn,
      },
    });
    broadcastState();
  };

  const handleHostKickPlayer = (playerId: string) => {
    const hs = hostStateRef.current;
    const target = hs.peers.find((p) => p.playerId === playerId && p.peerId !== 'HOST');
    if (!target) return;
    hostCtrlRef.current?.sendTo(target.peerId, {
      type: 'error',
      message: 'تمت إزالتك من الغرفة بواسطة المضيف',
    });
    hs.peers = hs.peers.filter((p) => p.playerId !== playerId);
    broadcastState();
  };

  const handleHostReturnToLobby = () => {
    stopNarrator();
    stopNightAmbience();
    const hs = hostStateRef.current;
    hs.stage = 'lobby';
    hs.round = 1;
    hs.winner = null;
    hs.history = [];
    hs.discussionEndsAt = null;
    hs.lastNightOutcome = null;
    hs.lastVoteOutcome = null;
    hs.pendingHunterId = null;
    hs.peers = hs.peers.filter((p) => p.connected || p.peerId === 'HOST');
    broadcastState();
  };

  const handleHostStartMatch = () => {
    unlockNarratorAudio();
    const hs = hostStateRef.current;
    if (hs.peers.length < 4) return;

    const cleanSettings = sanitizeSettings({
      ...hs.settings,
      playerCount: hs.peers.length,
    });
    hs.settings = cleanSettings;
    const names = hs.peers.map((p) => p.name);
    const players = assignPlayers(names, cleanSettings);
    // Align player ids with lobby peer playerIds
    players.forEach((p, idx) => {
      p.id = hs.peers[idx].playerId;
    });
    // Relink lovers after ID alignment
    const lovers = players.filter((p) => p.role === 'lovers');
    if (lovers.length === 2) {
      lovers[0].loverPartnerId = lovers[1].id;
      lovers[1].loverPartnerId = lovers[0].id;
    }

    hs.players = players;
    hs.round = 1;
    hs.history = [];
    hs.winner = null;
    hs.lastDoctorTargetId = null;
    hs.lastNightOutcome = null;
    hs.lastVoteOutcome = null;
    hs.readyPlayerIds = new Set();
    hs.stage = 'role_reveal';

    // Deliver each player's secret role privately
    for (const p of players) {
      const mates = getMafiaTeammates(players, p.id).map((m) => ({
        id: m.id,
        name: m.name,
        role: m.role,
      }));
      const partner = getLoverPartner(players, p.id);
      const payload: PrivateRolePayload = {
        role: p.role,
        teammates: mates,
        loverPartner: partner ? { id: partner.id, name: partner.name } : undefined,
      };
      const peer = hs.peers.find((x) => x.playerId === p.id);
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
    const hs = hostStateRef.current;
    if (hs.winner) {
      hs.stage = 'game_over';
      hs.discussionEndsAt = null;
      playVictory();
    } else {
      hs.stage = 'discussion';
      hs.discussionEndsAt =
        hs.settings.discussionSeconds > 0
          ? Date.now() + hs.settings.discussionSeconds * 1000
          : null;
    }
    broadcastState();
  };

  const handleHostStartVoting = () => {
    const hs = hostStateRef.current;
    hs.votes = [];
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
    if (hs.pendingHunterId) {
      hs.stage = 'hunter_revenge';
      broadcastState();
      return;
    }
    hs.round += 1;
    runAutomatedNightSequence();
  };

  // Reset local selections when stage or night step changes
  const activeStepKey = `${snapshot?.round}-${snapshot?.activeNightStep}`;
  useEffect(() => {
    setNightTargets([]);
    setSpyChoice(null);
    setSubmittedNightStep(null);
    setVoteSelection(null);
    setHunterSelection(null);
  }, [snapshot?.stage, activeStepKey]);

  const isHost = entryMode === 'host';
  const myPublic = snapshot?.players.find((p) => p.id === myPlayerId) ?? null;

  /* 1. Entry Choose / Host Form / Guest Form */
  if (!snapshot) {
    return (
      <>
        <TopBar title="غرفة جماعية" onBack={onExit} />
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
                />
              </div>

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
                <button
                  type="button"
                  className="btn btn-primary btn-full"
                  onClick={() => setEntryMode('host')}
                >
                  إنشاء غرفة جديدة (أنت المضيف)
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-full"
                  onClick={() => setEntryMode('guest')}
                >
                  الانضمام إلى غرفة برمز
                </button>
              </div>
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
                onClick={handleStartHost}
              >
                {connecting ? 'جاري فتح الغرفة…' : 'فتح الغرفة الآن'}
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-full"
                onClick={() => setEntryMode('choose')}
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
                {connecting ? 'جاري الاتصال…' : 'انضمام للغرفة'}
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-full"
                onClick={() => setEntryMode('choose')}
              >
                رجوع
              </button>
            </div>
          )}
        </main>
      </>
    );
  }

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
          onExit={onExit}
        />
        <main className="screen" style={{ paddingTop: 16 }}>
          <div className="surface-card brass-tint stack-sm" style={{ alignItems: 'center', textAlign: 'center' }}>
            <span className="text-muted">رمز الانضمام للغرفة</span>
            <div className="heading-xl tabular" dir="ltr" style={{ fontSize: 34 }}>
              {snapshot.roomCode}
            </div>
            {isHost && qrDataUrl && (
              <>
                <img
                  src={qrDataUrl}
                  alt="رمز QR للانضمام للغرفة"
                  style={{
                    width: 176,
                    height: 176,
                    borderRadius: 12,
                    border: '1px solid var(--brass-border)',
                  }}
                />
                <span className="text-muted">
                  أصحاب الآيفون والأندرويد يمسحون الرمز للانضمام فوراً
                </span>
              </>
            )}
          </div>

          {isHost && (
            <div className="surface-card stack-xs">
              <div className="row-between">
                <div className="stack-xs" style={{ gap: 2 }}>
                  <span style={{ fontWeight: 500 }}>الراوي الصوتي</span>
                  <span className="text-muted">
                    ينادي الأدوار تلقائياً من سماعة جهاز المضيف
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
              {voiceEnabled && (
                <button
                  type="button"
                  className="btn btn-ghost btn-full"
                  style={{ minHeight: 38, fontSize: 13 }}
                  onClick={() => {
                    unlockNarratorAudio();
                    playNarratorClip('night_start');
                  }}
                >
                  تجربة صوت الراوي الآن
                </button>
              )}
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

                {/* Special Roles Grid */}
                <div className="stack-xs">
                  <span className="section-label">الأدوار الخاصة</span>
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
                          style={disabled ? { opacity: 0.45 } : undefined}
                        >
                          <button
                            type="button"
                            className="role-card-info"
                            onClick={() => setInfoRole(roleId)}
                            aria-label={`شرح دور ${role.name}`}
                          >
                            <InfoIcon size={15} />
                          </button>
                          <div className="role-crest-box" style={{ width: 42, height: 42 }}>
                            <RoleCrest role={roleId} size={20} />
                          </div>
                          <h3 className="role-card-name" style={{ fontSize: 15 }}>
                            {role.name}
                          </h3>
                          <p className="role-card-desc" style={{ minHeight: 34, fontSize: 12 }}>
                            {role.shortDesc}
                          </p>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={isOn}
                            disabled={disabled}
                            className={`switch ${isOn ? 'checked' : ''}`}
                            onClick={() => handleHostToggleRole(roleId)}
                          >
                            <span className="switch-thumb" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Rules */}
                <div className="stack-xs">
                  <span className="section-label">قواعد الجولة</span>
                  <div className="rule-row" style={{ padding: 12 }}>
                    <span style={{ fontSize: 14 }}>كشف دور المُقصى</span>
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
                </div>
              </div>
            )}
          </section>

          <section className="stack-xs">
            <div className="row-between">
              <h2 className="section-label">اللاعبون المنضمون</h2>
              <span className="text-muted tabular">{snapshot.players.length} لاعبين</span>
            </div>
            {snapshot.players.map((p) => (
              <div key={p.id} className="player-row">
                <div className="player-row-start">
                  <span className="seat-badge">{p.seatNumber}</span>
                  <span className="player-name">
                    <bdi>{p.name}</bdi>
                    {p.id === myPlayerId ? ' (أنت)' : ''}
                  </span>
                </div>
                {p.isHost ? (
                  <span className="team-tag neutral">المضيف</span>
                ) : (
                  isHost && (
                    <button
                      type="button"
                      className="icon-btn"
                      style={{ width: 32, height: 32 }}
                      aria-label={`إزالة ${p.name}`}
                      onClick={() => handleHostKickPlayer(p.id)}
                    >
                      <CloseIcon size={15} />
                    </button>
                  )
                )}
              </div>
            ))}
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
              جاهز: {snapshot.readyPlayerIds.length} / {snapshot.players.length}
            </span>
          }
          onExit={onExit}
        />
        <main className="screen" style={{ paddingTop: 16 }}>
          <div style={{ marginBlock: 'auto' }}>
            <PeekCard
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
      </>
    );
  }

  /* 4. Night Phase (Auto Gulf Voice Narrator + Private Action on Active Player's Phone) */
  if (snapshot.stage === 'night' && privateRole && myPublic) {
    const step = snapshot.activeNightStep;
    const isMyTurn =
      myPublic.alive &&
      step !== null &&
      ((step === 'mafia' && (privateRole.role === 'mafia' || privateRole.role === 'godfather')) ||
        step === privateRole.role) &&
      submittedNightStep !== activeStepKey;

    const alivePublic = snapshot.players.filter((p) => p.alive);
    const myTeammateIds = new Set(privateRole.teammates.map((t) => t.id));
    const maxKills = Math.min(snapshot.settings.killsPerNight, alivePublic.length);

    return (
      <>
        <TopBar
          startSlot={<span className="text-secondary tabular">الليلة {snapshot.round}</span>}
          endSlot={
            <span className="phase-badge night">
              <MoonIcon size={15} />
              <span>مرحلة الليل</span>
            </span>
          }
          onExit={onExit}
        />
        <main className="screen" style={{ paddingTop: 20 }}>
          <div className="surface-card brass-tint" style={{ textAlign: 'center' }}>
            <div className="text-muted" style={{ marginBottom: 4 }}>
              الراوي الصوتي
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
            <div
              className="stack-sm"
              style={{ marginBlock: 'auto', alignItems: 'center', textAlign: 'center' }}
            >
              <div className="role-crest-box" style={{ width: 64, height: 64 }}>
                <MoonIcon size={28} />
              </div>
              <h2 className="heading-lg">
                {myPublic.alive ? 'أنت نائم الآن' : 'أنت مُقصى وتتابع الجولة'}
              </h2>
              <p className="text-secondary" style={{ margin: 0 }}>
                استمع لصوت الراوي وانتظر حتى يُنادى دورك أو يطلع الصباح
              </p>
              {isHost && step !== null && (
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ marginTop: 12, minHeight: 40, fontSize: 13 }}
                  onClick={handleHostForceSkipNightStep}
                >
                  تخطي الدور الحالي (في حال انقطاع لاعب)
                </button>
              )}
            </div>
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
                        if (step === 'mafia' || step === 'silencer' || (step === 'spy' && spyChoice === 'kill')) {
                          return p.id !== myPublic.id && !myTeammateIds.has(p.id);
                        }
                        if (step === 'doctor') return true;
                        return p.id !== myPublic.id;
                      })
                      .map((p) => {
                        const blocked =
                          step === 'doctor' &&
                          snapshot.settings.preventConsecutiveDoctorSave &&
                          snapshot.lastDoctorTargetId === p.id;
                        const active = nightTargets.includes(p.id);
                        return (
                          <button
                            key={p.id}
                            type="button"
                            disabled={blocked}
                            className={`player-row selectable ${active ? 'selected' : ''}`}
                            style={blocked ? { opacity: 0.45 } : undefined}
                            onClick={() => {
                              if (step === 'mafia' && maxKills === 2) {
                                setNightTargets((prev) =>
                                  prev.includes(p.id)
                                    ? prev.filter((x) => x !== p.id)
                                    : prev.length >= 2
                                    ? [prev[1], p.id]
                                    : [...prev, p.id]
                                );
                              } else {
                                setNightTargets([p.id]);
                              }
                            }}
                          >
                            <span className="player-name">
                              <bdi>{p.name}</bdi>
                            </span>
                            {blocked ? (
                              <span className="text-muted">حُمِيَ الليلة الماضية</span>
                            ) : (
                              active && <CheckIcon size={18} />
                            )}
                          </button>
                        );
                      })}
                  </div>

                  <div className="screen-footer">
                    <button
                      type="button"
                      className="btn btn-primary btn-full"
                      disabled={nightTargets.length === 0}
                      onClick={() => {
                        setSubmittedNightStep(activeStepKey);
                        sendAction({
                          type: 'night_action',
                          step,
                          targets: nightTargets,
                          spyChoice: spyChoice ?? undefined,
                        });
                      }}
                    >
                      تأكيد الاختيار
                    </button>
                  </div>
                </>
              )}
            </>
          )}
        </main>
      </>
    );
  }

  /* 5. Night Result */
  if (snapshot.stage === 'night_result' && snapshot.lastNightOutcome) {
    const out = snapshot.lastNightOutcome;
    const hasKills = out.killedPlayerIds.length > 0;
    return (
      <>
        <TopBar
          startSlot={<span className="text-secondary tabular">الجولة {snapshot.round}</span>}
          onExit={onExit}
        />
        <main className="screen" style={{ justifyContent: 'center', alignItems: 'center', textAlign: 'center' }}>
          <div className="role-crest-box" style={{ width: 68, height: 68 }}>
            <SunriseIcon size={32} />
          </div>
          <h1 className="heading-xl">نتائج الليلة</h1>
          <div className={`surface-card ${hasKills ? 'accent-tint' : 'success-tint'}`} style={{ width: '100%', padding: 20 }}>
            <div className="stack-xs">
              {out.summaryLines.map((line, i) => (
                <div key={i} className="heading-lg" style={{ fontSize: 19 }}>
                  {line}
                </div>
              ))}
            </div>
          </div>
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
      </>
    );
  }

  /* 6. Discussion */
  if (snapshot.stage === 'discussion') {
    const remainingSec = snapshot.discussionEndsAt
      ? Math.max(0, Math.ceil((snapshot.discussionEndsAt - nowTs) / 1000))
      : null;
    const formattedTimer =
      remainingSec !== null
        ? `${String(Math.floor(remainingSec / 60)).padStart(2, '0')}:${String(
            remainingSec % 60
          ).padStart(2, '0')}`
        : null;

    return (
      <>
        <TopBar
          startSlot={<span className="text-secondary tabular">الجولة {snapshot.round}</span>}
          endSlot={
            <span className="phase-badge">
              <SunIcon size={15} />
              <span>مرحلة النقاش</span>
            </span>
          }
          onExit={onExit}
        />
        <main className="screen" style={{ paddingTop: 16 }}>
          <div className="stack-xs" style={{ textAlign: 'center' }}>
            <h1 className="heading-xl">ناقشوا فيما بينكم</h1>
            <p className="text-secondary" style={{ margin: 0 }}>
              من تعتقدون أنه المافيا؟
            </p>
          </div>
          {formattedTimer && (
            <div className="timer-box" style={{ justifyContent: 'center', gap: 10 }}>
              <ClockIcon size={18} />
              <span
                className={`timer-value ${(remainingSec ?? 99) <= 20 ? 'low' : ''}`}
                dir="ltr"
              >
                {formattedTimer}
              </span>
            </div>
          )}
          <div className="stack-xs">
            {snapshot.players.map((p) => (
              <div key={p.id} className={`player-row ${p.alive ? '' : 'dead'}`}>
                <div className="player-row-start">
                  <span className="seat-badge" style={{ width: 32, height: 32 }}>
                    {p.seatNumber}
                  </span>
                  <span className="player-name">
                    <bdi>{p.name}</bdi>
                  </span>
                </div>
                <div className="row-center">
                  {!p.connected && p.alive && (
                    <span className="text-muted" style={{ fontSize: 12 }}>
                      منقطع
                    </span>
                  )}
                  {!p.alive && <SkullIcon size={16} />}
                </div>
              </div>
            ))}
          </div>
          <div className="screen-footer">
            {isHost ? (
              <button
                type="button"
                className="btn btn-primary btn-full"
                onClick={handleHostStartVoting}
              >
                ابدأ التصويت الجماعي
              </button>
            ) : (
              <div className="surface-card" style={{ textAlign: 'center' }}>
                <span className="text-secondary">المضيف سيبدأ التصويت عند انتهاء النقاش</span>
              </div>
            )}
          </div>
        </main>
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
              {snapshot.votedPlayerIds.length} / {aliveList.length}
            </span>
          }
          onExit={onExit}
        />
        <main className="screen" style={{ paddingTop: 16 }}>
          {!myPublic.alive || alreadyVoted ? (
            <div className="stack-sm" style={{ marginBlock: 'auto', textAlign: 'center', alignItems: 'center' }}>
              <div className="role-crest-box" style={{ width: 64, height: 64 }}>
                <BallotIcon size={28} />
              </div>
              <h2 className="heading-lg">
                {alreadyVoted ? 'تم تسجيل صوتك' : 'أنت مُقصى من التصويت'}
              </h2>
              <p className="text-secondary" style={{ margin: 0 }}>
                بانتظار بقية اللاعبين ({snapshot.votedPlayerIds.length} / {aliveList.length})
              </p>
              {isHost && (
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ marginTop: 12, minHeight: 40, fontSize: 13 }}
                  onClick={finalizeDayVotingHost}
                >
                  إنهاء التصويت بالأصوات الحالية
                </button>
              )}
            </div>
          ) : (
            <>
              <h2 className="heading-lg">اختر المشتبه به لإقصائه</h2>
              <div className="stack-xs">
                {aliveList
                  .filter((p) => p.id !== myPublic.id)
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
                  disabled={voteSelection === null}
                  onClick={() =>
                    sendAction({
                      type: 'cast_vote',
                      targetId: voteSelection === 'skip' ? null : voteSelection,
                    })
                  }
                >
                  تأكيد الصوت
                </button>
              </div>
            </>
          )}
        </main>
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
        <TopBar title="نتيجة التصويت" onExit={onExit} />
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
                {out.hunterRevengePending ? 'انتقام الصياد' : 'الانتقال إلى الليلة التالية'}
              </button>
            ) : (
              <span className="text-muted" style={{ textAlign: 'center' }}>
                بانتظار المضيف…
              </span>
            )}
          </div>
        </main>
      </>
    );
  }

  /* 9. Hunter Revenge */
  if (snapshot.stage === 'hunter_revenge') {
    const isMeHunter = snapshot.pendingHunterId === myPlayerId;
    const aliveList = snapshot.players.filter((p) => p.alive);
    return (
      <>
        <TopBar title="انتقام الصياد" onExit={onExit} />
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
    }));
    const awards = computeRoundAwards(pseudoPlayers, snapshot.winner, snapshot.history);

    return (
      <>
        <TopBar title="نهاية اللعبة" onExit={onExit} />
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

          {snapshot.history.length > 0 && (
            <section className="surface-card stack-xs">
              <h2 className="section-label">ملخص أحداث الجولات</h2>
              {snapshot.history.map((h) => (
                <div key={h.round} className="stack-xs" style={{ gap: 2 }}>
                  <span className="text-muted" style={{ color: 'var(--brass)' }}>
                    الجولة {h.round}
                  </span>
                  {h.events.map((ev, i) => (
                    <span key={i} className="text-secondary" style={{ fontSize: 14 }}>
                      • {ev}
                    </span>
                  ))}
                </div>
              ))}
            </section>
          )}

          <div className="screen-footer">
            {isHost ? (
              <>
                <button
                  type="button"
                  className="btn btn-primary btn-full"
                  onClick={handleHostStartMatch}
                >
                  جولة جديدة بنفس الإعدادات
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-full"
                  onClick={handleHostReturnToLobby}
                >
                  العودة للوبي لتعديل الأدوار
                </button>
              </>
            ) : (
              <span className="text-muted" style={{ textAlign: 'center' }}>
                بانتظار المضيف لبدء جولة جديدة…
              </span>
            )}
          </div>
        </main>
      </>
    );
  }

  return null;
};

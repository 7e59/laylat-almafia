import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import {
  assignPlayers,
  createEmptyNightActions,
  createInitialGameState,
  getAlivePlayers,
  getEffectiveVoteWeight,
  resolveDayVotes,
  resolveHunterRevenge,
  resolveNightPhase,
  sanitizeSettings,
  shuffle,
} from './engine/gameEngine';
import { isMafiaTeam } from './engine/roles';
import type {
  GameSettings,
  GameState,
  NightActionState,
  RoundLog,
  SavedPlayerGroup,
} from './engine/types';
import {
  deletePlayerGroup,
  loadActiveLocalGame,
  loadGroupStats,
  loadPlayerGroups,
  loadSavedPlayerNames,
  loadSavedSettings,
  loadSavedTheme,
  recordCumulativeGameStats,
  resetGroupStats,
  saveActiveLocalGame,
  savePlayerGroup,
  savePlayerNames,
  saveSettings,
  saveTheme,
  type AppTheme,
  type GroupStatsMap,
} from './storage/persistence';
import { stopNarrator } from './audio/narrator';
import { stopNightAmbience } from './audio/soundEngine';
import { bindNativePushClickListener } from './services/pushService';
import { parseRoomUrlParams } from './services/socialClient';
import { releaseScreenWakeLock, requestScreenWakeLock } from './utils/wakeLock';
import { DiscussionScreen } from './ui/screens/DiscussionScreen';
import { GameOverScreen } from './ui/screens/GameOverScreen';
import { HomeScreen } from './ui/screens/HomeScreen';
import { NightPhaseScreen } from './ui/screens/NightPhaseScreen';
import { NightResultScreen } from './ui/screens/NightResultScreen';
import { PlayersScreen } from './ui/screens/PlayersScreen';
import { RoleRevealScreen } from './ui/screens/RoleRevealScreen';
const RoomScreen = lazy(() =>
  import('./ui/screens/RoomScreen').then((m) => ({ default: m.RoomScreen }))
);
import { SeatingScreen } from './ui/screens/SeatingScreen';
import { SetupScreen } from './ui/screens/SetupScreen';
import { VotingScreen } from './ui/screens/VotingScreen';
import { SwUpdateBanner } from './ui/components/SwUpdateBanner';
import { closeTopmostModal, ModalPortal } from './ui/components/ModalPortal';

function appendRoundEvents(
  history: RoundLog[],
  round: number,
  events: string[]
): RoundLog[] {
  if (events.length === 0) return history;
  const idx = history.findIndex((h) => h.round === round);
  if (idx >= 0) {
    const copy = [...history];
    copy[idx] = {
      ...copy[idx],
      events: [...copy[idx].events, ...events],
    };
    return copy;
  }
  return [...history, { round, events: [...events] }];
}

export const App: React.FC = () => {
  const [game, setGame] = useState<GameState>(() =>
    createInitialGameState(loadSavedSettings())
  );
  const [playerNames, setPlayerNames] = useState<string[]>(() =>
    loadSavedPlayerNames(loadSavedSettings().playerCount)
  );
  const [groups, setGroups] = useState<SavedPlayerGroup[]>(() =>
    loadPlayerGroups()
  );
  const [groupStats, setGroupStats] = useState<GroupStatsMap>(() =>
    loadGroupStats()
  );
  const [resumableGame, setResumableGame] = useState<GameState | null>(() =>
    loadActiveLocalGame()
  );
  const [theme, setTheme] = useState<AppTheme>(() => loadSavedTheme());
  const [confirmExitOpen, setConfirmExitOpen] = useState(false);
  const [exitHintVisible, setExitHintVisible] = useState(false);
  const lastHomeBackTsRef = useRef(0);
  const [roomMode, setRoomMode] = useState<{
    open: boolean;
    initialCode: string;
    autoJoin?: boolean;
    autoReconnect?: boolean;
    initialTvMode?: boolean;
  }>(() => {
    if (typeof window === 'undefined') return { open: false, initialCode: '' };
    const { roomCode: code, autoJoin, tvMode } = parseRoomUrlParams(window.location.search);
    if (code.length === 4) {
      return { open: true, initialCode: code, autoJoin, initialTvMode: tvMode };
    }
    try {
      const tvRaw = sessionStorage.getItem('laylat_almafia_tv_session_v1');
      if (tvRaw) {
        const tvParsed = JSON.parse(tvRaw) as { roomCode?: string };
        if (tvParsed.roomCode && tvParsed.roomCode.length === 4) {
          return { open: true, initialCode: tvParsed.roomCode, initialTvMode: true };
        }
      }
    } catch {
      // ignore
    }
    try {
      const raw =
        sessionStorage.getItem('laylat_almafia_room_session_v1') ||
        localStorage.getItem('laylat_almafia_room_session_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as { roomCode?: string; ts?: number };
        const ageMs = parsed.ts ? Date.now() - parsed.ts : 0;
        if (parsed.roomCode && parsed.roomCode.length === 4 && ageMs < 2 * 60 * 60 * 1000) {
          return { open: true, initialCode: '', autoReconnect: true };
        }
      }
    } catch {
      // ignore
    }
    return { open: false, initialCode: '' };
  });

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    saveTheme(theme);
  }, [theme]);

  // Open invited room directly when tapping an Android push notification
  useEffect(() => {
    return bindNativePushClickListener((roomCode) => {
      setRoomMode({ open: true, initialCode: roomCode, autoJoin: true });
    });
  }, []);

  const scoredGameRef = useRef(false);

  // Record cumulative group titles stats (strictly NO points) once per game
  useEffect(() => {
    if (game.phase === 'game_over' && game.winner && !scoredGameRef.current) {
      scoredGameRef.current = true;
      setGroupStats(
        recordCumulativeGameStats(
          game.players,
          game.winner,
          game.correctMafiaVoterIds ?? []
        )
      );
      saveActiveLocalGame(null);
      setResumableGame(null);
    }
    if (game.phase !== 'game_over') {
      scoredGameRef.current = false;
    }
  }, [game.phase, game.winner, game.players, game.correctMafiaVoterIds]);

  // Auto-save active local match for seamless resume after reload/close
  useEffect(() => {
    if (
      game.phase !== 'home' &&
      game.phase !== 'setup' &&
      game.phase !== 'players' &&
      game.phase !== 'game_over'
    ) {
      saveActiveLocalGame(game);
    }
  }, [game]);

  // Auto scroll-to-top on screen/phase transition (each screen cleans up its own narrator audio on unmount
  // so we never cancel newly-mounted Night/Dawn voice sequences from a parent post-mount effect)
  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    }
  }, [game.phase, roomMode.open]);

  // Keep screen awake during Night & Discussion phases
  useEffect(() => {
    if (!roomMode.open && (game.phase === 'night' || game.phase === 'discussion')) {
      void requestScreenWakeLock();
    } else if (!roomMode.open) {
      void releaseScreenWakeLock();
    }
  }, [game.phase, roomMode.open]);

  const navStateRef = useRef({ phase: game.phase, roomOpen: roomMode.open });
  navStateRef.current = { phase: game.phase, roomOpen: roomMode.open };

  // Handle Android hardware Back button & native app lifecycle (registered ONCE on mount)
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let cancelled = false;
    let backHandle: { remove: () => Promise<void> } | null = null;
    let stateHandle: { remove: () => Promise<void> } | null = null;
    let hintTimer: number | null = null;

    const handleBack = () => {
      if (closeTopmostModal()) return;
      const { phase, roomOpen } = navStateRef.current;
      if (roomOpen) {
        window.dispatchEvent(new CustomEvent('room-back-pressed'));
        return;
      }
      if (phase === 'setup') {
        setGame((prev) => ({ ...prev, phase: 'home' }));
      } else if (phase === 'players') {
        setGame((prev) => ({ ...prev, phase: 'setup' }));
      } else if (phase === 'game_over') {
        setGame((prev) => ({
          ...createInitialGameState(prev.settings),
          phase: 'home',
        }));
      } else if (phase !== 'home') {
        setConfirmExitOpen(true);
      } else {
        const now = Date.now();
        if (now - lastHomeBackTsRef.current < 2000) {
          void CapApp.exitApp();
        } else {
          lastHomeBackTsRef.current = now;
          setExitHintVisible(true);
          if (hintTimer !== null) window.clearTimeout(hintTimer);
          hintTimer = window.setTimeout(() => setExitHintVisible(false), 2000);
        }
      }
    };

    void CapApp.addListener('backButton', handleBack).then((h) => {
      if (cancelled) void h.remove();
      else backHandle = h;
    });

    void CapApp.addListener('appStateChange', ({ isActive }) => {
      if (cancelled) return;
      const { phase, roomOpen } = navStateRef.current;
      if (!isActive) {
        stopNarrator();
        stopNightAmbience();
        void releaseScreenWakeLock();
      } else if (!roomOpen && (phase === 'night' || phase === 'discussion')) {
        void requestScreenWakeLock();
      }
    }).then((h) => {
      if (cancelled) void h.remove();
      else stateHandle = h;
    });

    return () => {
      cancelled = true;
      if (hintTimer !== null) window.clearTimeout(hintTimer);
      void backHandle?.remove();
      void stateHandle?.remove();
    };
  }, []);

  const handleSettingsChange = (next: GameSettings) => {
    saveSettings(next);
    setGame((prev) => ({ ...prev, settings: next }));
    setPlayerNames((prev) => {
      if (prev.length === next.playerCount) return prev;
      return Array.from(
        { length: next.playerCount },
        (_, i) => prev[i] ?? `لاعب ${i + 1}`
      );
    });
  };

  const handleChangeName = (index: number, value: string) => {
    setPlayerNames((prev) => {
      const copy = [...prev];
      copy[index] = value;
      savePlayerNames(copy);
      return copy;
    });
  };

  const handleShuffleNames = () => {
    setPlayerNames((prev) => {
      const normalized = prev.map((n) =>
        /^لاعب\s+\d+$/.test(n.trim()) ? '' : n
      );
      const mixed = shuffle(normalized);
      savePlayerNames(mixed);
      return mixed;
    });
  };

  const handleSaveGroup = (groupName: string) => {
    setGroups(savePlayerGroup(groupName, playerNames));
  };

  const handleLoadGroup = (group: SavedPlayerGroup) => {
    const count = Math.max(4, Math.min(20, group.names.length));
    const nextSettings = sanitizeSettings({
      ...game.settings,
      playerCount: count,
    });
    saveSettings(nextSettings);
    const loadedNames = Array.from(
      { length: count },
      (_, i) => group.names[i] ?? `لاعب ${i + 1}`
    );
    savePlayerNames(loadedNames);
    setGame((prev) => ({ ...prev, settings: nextSettings }));
    setPlayerNames(loadedNames);
  };

  const handleDeleteGroup = (id: string) => {
    setGroups(deletePlayerGroup(id));
  };

  const handleResetGroupStats = () => {
    setGroupStats(resetGroupStats());
  };

  const handleResumeSavedGame = () => {
    if (!resumableGame) return;
    setGame(resumableGame);
    setResumableGame(null);
  };

  const handleDiscardResumableGame = () => {
    saveActiveLocalGame(null);
    setResumableGame(null);
  };

  const startNewGameWithNames = (namesToUse: string[]) => {
    savePlayerNames(namesToUse);
    setResumableGame(null);
    const players = assignPlayers(namesToUse, game.settings);
    setGame((prev) => ({
      ...createInitialGameState(prev.settings),
      phase: 'seating',
      players,
    }));
  };

  const finalizeNightResolution = (
    prev: GameState,
    playersWithBets: GameState['players'],
    actions: NightActionState
  ): GameState => {
    const resolved = resolveNightPhase({
      ...prev,
      players: playersWithBets,
      nightActions: actions,
    });
    return {
      ...prev,
      players: resolved.players,
      nightActions: createEmptyNightActions(),
      lastDoctorTargetId: actions.doctorTargetId ?? null,
      lastMutedTargetId: resolved.outcome.mutedPlayerId ?? null,
      mutedPlayerIdToday: resolved.outcome.mutedPlayerId ?? null,
      activeChaosEvent: resolved.outcome.chaosEvent ?? null,
      lastNightOutcome: resolved.outcome,
      history: appendRoundEvents(
        prev.history,
        prev.round,
        resolved.outcome.timelineEvents
      ),
      currentTurnIndex: 0,
      winner: resolved.winner,
      phase: 'night_result',
    };
  };

  const handleCompleteNightTurn = (
    patch: Partial<NightActionState>,
    gamblerBetTargetId?: string
  ) => {
    setGame((prev) => {
      const updatedPlayers = gamblerBetTargetId
        ? prev.players.map((p) => {
            const alive = getAlivePlayers(prev.players);
            const activePlayer = alive[prev.currentTurnIndex];
            if (activePlayer && p.id === activePlayer.id) {
              return { ...p, gamblerTargetId: gamblerBetTargetId };
            }
            return p;
          })
        : prev.players;

      const updatedNightActions: NightActionState = {
        ...prev.nightActions,
        ...patch,
      };

      const alive = getAlivePlayers(updatedPlayers);
      const nextIndex = prev.currentTurnIndex + 1;

      if (nextIndex < alive.length) {
        return {
          ...prev,
          players: updatedPlayers,
          nightActions: updatedNightActions,
          currentTurnIndex: nextIndex,
        };
      }

      return finalizeNightResolution(prev, updatedPlayers, updatedNightActions);
    });
  };

  const handleCompleteModeratorNight = (
    actions: NightActionState,
    gamblerBetTargetId?: string
  ) => {
    setGame((prev) => {
      const updatedPlayers = gamblerBetTargetId
        ? prev.players.map((p) =>
            p.role === 'gambler' && p.alive
              ? { ...p, gamblerTargetId: gamblerBetTargetId }
              : p
          )
        : prev.players;

      return finalizeNightResolution(prev, updatedPlayers, actions);
    });
  };

  const handleAfterNightResult = () => {
    stopNarrator();
    setGame((prev) => {
      if (prev.winner) {
        return { ...prev, phase: 'game_over' };
      }
      return { ...prev, phase: 'discussion' };
    });
  };

  const handleSubmitVote = (targetId: string | null) => {
    setGame((prev) => {
      const alive = getAlivePlayers(prev.players);
      const voter = alive[prev.currentTurnIndex];
      const weight = getEffectiveVoteWeight(voter);
      const nextVotes = [
        ...prev.dayVotes,
        { voterId: voter.id, targetId, weight },
      ];
      const nextIndex = prev.currentTurnIndex + 1;

      if (nextIndex < alive.length) {
        return {
          ...prev,
          dayVotes: nextVotes,
          currentTurnIndex: nextIndex,
        };
      }

      const resolved = resolveDayVotes(
        prev,
        nextVotes,
        false,
        prev.runoffCandidateIds !== null
      );
      const newlyCorrectVoters = nextVotes
        .filter((v) => {
          if (!v.targetId) return false;
          const target = prev.players.find((p) => p.id === v.targetId);
          return target ? isMafiaTeam(target.role) : false;
        })
        .map((v) => v.voterId);
      return {
        ...prev,
        players: resolved.players,
        dayVotes: [],
        runoffCandidateIds: resolved.outcome.runoffRequired
          ? resolved.outcome.tiedCandidateIds
          : null,
        lastVoteOutcome: resolved.outcome,
        correctMafiaVoterIds: [
          ...(prev.correctMafiaVoterIds ?? []),
          ...newlyCorrectVoters,
        ],
        history: appendRoundEvents(
          prev.history,
          prev.round,
          resolved.outcome.timelineEvents
        ),
        pendingHunterId: resolved.pendingHunterId,
        winner: resolved.winner,
        currentTurnIndex: 0,
        phase: 'vote_result',
      };
    });
  };

  const handleSubmitQuickVote = (targetId: string | null) => {
    setGame((prev) => {
      const syntheticVotes = targetId
        ? [{ voterId: 'group', targetId, weight: 1 }]
        : [{ voterId: 'group', targetId: null, weight: 1 }];
      const resolved = resolveDayVotes(prev, syntheticVotes, true);
      return {
        ...prev,
        players: resolved.players,
        dayVotes: [],
        lastVoteOutcome: resolved.outcome,
        history: appendRoundEvents(
          prev.history,
          prev.round,
          resolved.outcome.timelineEvents
        ),
        pendingHunterId: resolved.pendingHunterId,
        winner: resolved.winner,
        currentTurnIndex: 0,
        phase: 'vote_result',
      };
    });
  };

  const handleContinueAfterVote = () => {
    setGame((prev) => {
      if (prev.winner) {
        return { ...prev, phase: 'game_over' };
      }
      if (prev.lastVoteOutcome?.runoffRequired && prev.runoffCandidateIds) {
        return {
          ...prev,
          dayVotes: [],
          currentTurnIndex: 0,
          phase: 'voting',
        };
      }
      if (prev.pendingHunterId) {
        return { ...prev, phase: 'hunter_revenge' };
      }
      return {
        ...prev,
        round: prev.round + 1,
        currentTurnIndex: 0,
        mutedPlayerIdToday: null,
        activeChaosEvent: null,
        runoffCandidateIds: null,
        nightActions: createEmptyNightActions(),
        phase: 'night',
      };
    });
  };

  const handleHunterShoot = (targetId: string) => {
    setGame((prev) => {
      const resolved = resolveHunterRevenge(prev, targetId);
      const nextHistory = appendRoundEvents(
        prev.history,
        prev.round,
        resolved.timelineEvents
      );
      if (resolved.winner) {
        return {
          ...prev,
          players: resolved.players,
          history: nextHistory,
          pendingHunterId: null,
          winner: resolved.winner,
          phase: 'game_over',
        };
      }
      return {
        ...prev,
        players: resolved.players,
        history: nextHistory,
        pendingHunterId: null,
        round: prev.round + 1,
        currentTurnIndex: 0,
        nightActions: createEmptyNightActions(),
        phase: 'night',
      };
    });
  };

  const requestExit = () => setConfirmExitOpen(true);

  const confirmExit = () => {
    stopNarrator();
    stopNightAmbience();
    setConfirmExitOpen(false);
    saveActiveLocalGame(null);
    setResumableGame(null);
    setGame((prev) => ({
      ...createInitialGameState(prev.settings),
      phase: 'home',
    }));
  };

  const isLocalMatchActive =
    game.phase !== 'home' &&
    game.phase !== 'setup' &&
    game.phase !== 'players' &&
    game.phase !== 'game_over';

  if (roomMode.open) {
    return (
      <div className="app-shell">
        <SwUpdateBanner suppress={true} />
        <Suspense
          fallback={
            <main
              className="screen"
              style={{ justifyContent: 'center', alignItems: 'center', textAlign: 'center' }}
            >
              <span className="text-secondary">جاري تجهيز الغرفة الجماعية…</span>
            </main>
          }
        >
          <RoomScreen
            initialRoomCode={roomMode.initialCode}
            autoJoin={roomMode.autoJoin}
            autoReconnect={roomMode.autoReconnect}
            initialTvMode={roomMode.initialTvMode}
            onExit={() => setRoomMode({ open: false, initialCode: '' })}
          />
        </Suspense>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <SwUpdateBanner suppress={isLocalMatchActive} />
      {game.phase === 'home' && (
        <HomeScreen
          theme={theme}
          onChangeTheme={setTheme}
          groupStats={groupStats}
          onResetGroupStats={handleResetGroupStats}
          hasResumableGame={resumableGame !== null}
          onResumeGame={handleResumeSavedGame}
          onDiscardResumableGame={handleDiscardResumableGame}
          onStartSetup={() => setGame((prev) => ({ ...prev, phase: 'setup' }))}
          onOpenRooms={() => setRoomMode({ open: true, initialCode: '' })}
        />
      )}

      {game.phase === 'setup' && (
        <SetupScreen
          settings={game.settings}
          onChange={handleSettingsChange}
          onBack={() => setGame((prev) => ({ ...prev, phase: 'home' }))}
          onContinue={() => setGame((prev) => ({ ...prev, phase: 'players' }))}
        />
      )}

      {game.phase === 'players' && (
        <PlayersScreen
          names={playerNames}
          groups={groups}
          groupStats={groupStats}
          onResetGroupStats={handleResetGroupStats}
          onChangeName={handleChangeName}
          onShuffleNames={handleShuffleNames}
          onSaveGroup={handleSaveGroup}
          onLoadGroup={handleLoadGroup}
          onDeleteGroup={handleDeleteGroup}
          onBack={() => setGame((prev) => ({ ...prev, phase: 'setup' }))}
          onStartGame={() => startNewGameWithNames(playerNames)}
        />
      )}

      {game.phase === 'seating' && (
        <SeatingScreen
          players={game.players}
          onExit={requestExit}
          onStart={() =>
            setGame((prev) => ({
              ...prev,
              phase: 'role_reveal',
              currentTurnIndex: 0,
            }))
          }
        />
      )}

      {game.phase === 'role_reveal' && (
        <RoleRevealScreen
          players={game.players}
          currentIndex={game.currentTurnIndex}
          onExit={requestExit}
          onNext={() =>
            setGame((prev) => {
              if (prev.currentTurnIndex + 1 < prev.players.length) {
                return { ...prev, currentTurnIndex: prev.currentTurnIndex + 1 };
              }
              return {
                ...prev,
                phase: 'night',
                currentTurnIndex: 0,
                nightActions: createEmptyNightActions(),
              };
            })
          }
        />
      )}

      {game.phase === 'night' && (
        <NightPhaseScreen
          round={game.round}
          settings={game.settings}
          players={game.players}
          currentAliveIndex={game.currentTurnIndex}
          nightActions={game.nightActions}
          lastDoctorTargetId={game.lastDoctorTargetId}
          lastMutedTargetId={game.lastMutedTargetId}
          onCompleteTurn={handleCompleteNightTurn}
          onCompleteModeratorNight={handleCompleteModeratorNight}
          onExit={requestExit}
        />
      )}

      {game.phase === 'night_result' && game.lastNightOutcome && (
        <NightResultScreen
          outcome={game.lastNightOutcome}
          players={game.players}
          revealNightKilledRole={game.settings.revealNightKilledRole}
          isVoiceAuto={game.settings.nightMode === 'voice_auto'}
          onContinue={handleAfterNightResult}
          onExit={requestExit}
        />
      )}

      {game.phase === 'discussion' && (
        <DiscussionScreen
          round={game.round}
          players={game.players}
          mutedPlayerIdToday={game.mutedPlayerIdToday}
          chaosEvent={game.activeChaosEvent}
          discussionSeconds={game.settings.discussionSeconds}
          onStartVoting={() =>
            setGame((prev) => ({
              ...prev,
              phase: 'voting',
              currentTurnIndex: 0,
              dayVotes: [],
              runoffCandidateIds: null,
            }))
          }
          onExit={requestExit}
        />
      )}

      {(game.phase === 'voting' ||
        game.phase === 'vote_result' ||
        game.phase === 'hunter_revenge') && (
        <VotingScreen
          mode={game.phase}
          round={game.round}
          settings={game.settings}
          players={game.players}
          currentVoterIndex={game.currentTurnIndex}
          runoffCandidateIds={game.runoffCandidateIds}
          outcome={game.lastVoteOutcome}
          pendingHunterId={game.pendingHunterId}
          hasWinner={Boolean(game.winner)}
          onSubmitVote={handleSubmitVote}
          onSubmitQuickVote={handleSubmitQuickVote}
          onContinueAfterVote={handleContinueAfterVote}
          onHunterShoot={handleHunterShoot}
          onExit={requestExit}
        />
      )}

      {game.phase === 'game_over' && game.winner && (
        <GameOverScreen
          winner={game.winner}
          players={game.players}
          roundsPlayed={game.round}
          history={game.history}
          groupStats={groupStats}
          onResetGroupStats={handleResetGroupStats}
          onPlayAgainSameNames={() => startNewGameWithNames(playerNames)}
          onEditSettings={() =>
            setGame((prev) => ({
              ...createInitialGameState(prev.settings),
              phase: 'setup',
            }))
          }
        />
      )}

      <ModalPortal
        open={confirmExitOpen}
        onClose={() => setConfirmExitOpen(false)}
        labelledBy="exit-modal-title"
      >
        <h2 id="exit-modal-title" className="heading-lg">
          إنهاء الجولة الحالية؟
        </h2>
        <p className="text-secondary" style={{ margin: 0 }}>
          سيتم فقدان تقدّم الجولة الحالية والعودة إلى الشاشة الرئيسية.
        </p>
        <div className="stack-xs">
          <button
            type="button"
            className="btn btn-primary btn-full"
            onClick={confirmExit}
          >
            نعم، إنهاء الجولة
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-full"
            onClick={() => setConfirmExitOpen(false)}
          >
            متابعة اللعب
          </button>
        </div>
      </ModalPortal>

      {exitHintVisible && (
        <div
          role="status"
          style={{
            position: 'fixed',
            bottom: 'calc(24px + var(--safe-bottom))',
            insetInline: 24,
            maxWidth: 360,
            marginInline: 'auto',
            zIndex: 80,
            pointerEvents: 'none',
          }}
        >
          <div
            className="surface-card elevated"
            style={{ textAlign: 'center', padding: '10px 16px', fontSize: 13 }}
          >
            اضغط مرة أخرى للخروج من التطبيق
          </div>
        </div>
      )}
    </div>
  );
};

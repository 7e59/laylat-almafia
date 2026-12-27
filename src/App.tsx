import React, { useState } from 'react';
import {
  assignPlayers,
  createEmptyNightActions,
  createInitialGameState,
  getAlivePlayers,
  resolveDayVotes,
  resolveHunterRevenge,
  resolveNightPhase,
} from './engine/gameEngine';
import type { GameSettings, GameState, NightActionState } from './engine/types';
import {
  loadSavedPlayerNames,
  loadSavedSettings,
  savePlayerNames,
  saveSettings,
} from './storage/persistence';
import { DiscussionScreen } from './ui/screens/DiscussionScreen';
import { GameOverScreen } from './ui/screens/GameOverScreen';
import { HomeScreen } from './ui/screens/HomeScreen';
import { NightPhaseScreen } from './ui/screens/NightPhaseScreen';
import { NightResultScreen } from './ui/screens/NightResultScreen';
import { PlayersScreen } from './ui/screens/PlayersScreen';
import { RoleRevealScreen } from './ui/screens/RoleRevealScreen';
import { SeatingScreen } from './ui/screens/SeatingScreen';
import { SetupScreen } from './ui/screens/SetupScreen';
import { VotingScreen } from './ui/screens/VotingScreen';

export const App: React.FC = () => {
  const [game, setGame] = useState<GameState>(() =>
    createInitialGameState(loadSavedSettings())
  );
  const [playerNames, setPlayerNames] = useState<string[]>(() =>
    loadSavedPlayerNames(loadSavedSettings().playerCount)
  );
  const [confirmExitOpen, setConfirmExitOpen] = useState(false);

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

  const startNewGameWithNames = (namesToUse: string[]) => {
    savePlayerNames(namesToUse);
    const players = assignPlayers(namesToUse, game.settings);
    setGame((prev) => ({
      ...createInitialGameState(prev.settings),
      phase: 'seating',
      players,
    }));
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

      // All alive players finished night turns -> resolve night
      const resolved = resolveNightPhase({
        ...prev,
        players: updatedPlayers,
        nightActions: updatedNightActions,
      });

      return {
        ...prev,
        players: resolved.players,
        nightActions: createEmptyNightActions(),
        lastNightOutcome: resolved.outcome,
        currentTurnIndex: 0,
        winner: resolved.winner,
        phase: 'night_result',
      };
    });
  };

  const handleAfterNightResult = () => {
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
      const nextVotes = [...prev.dayVotes, { voterId: voter.id, targetId }];
      const nextIndex = prev.currentTurnIndex + 1;

      if (nextIndex < alive.length) {
        return {
          ...prev,
          dayVotes: nextVotes,
          currentTurnIndex: nextIndex,
        };
      }

      const resolved = resolveDayVotes(prev, nextVotes);
      return {
        ...prev,
        players: resolved.players,
        dayVotes: [],
        lastVoteOutcome: resolved.outcome,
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
      if (prev.pendingHunterId) {
        return { ...prev, phase: 'hunter_revenge' };
      }
      return {
        ...prev,
        round: prev.round + 1,
        currentTurnIndex: 0,
        nightActions: createEmptyNightActions(),
        phase: 'night',
      };
    });
  };

  const handleHunterShoot = (targetId: string) => {
    setGame((prev) => {
      const resolved = resolveHunterRevenge(prev, targetId);
      if (resolved.winner) {
        return {
          ...prev,
          players: resolved.players,
          pendingHunterId: null,
          winner: resolved.winner,
          phase: 'game_over',
        };
      }
      return {
        ...prev,
        players: resolved.players,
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
    setConfirmExitOpen(false);
    setGame((prev) => ({
      ...createInitialGameState(prev.settings),
      phase: 'home',
    }));
  };

  return (
    <div className="app-shell">
      {game.phase === 'home' && (
        <HomeScreen
          onStartSetup={() => setGame((prev) => ({ ...prev, phase: 'setup' }))}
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
          onChangeName={handleChangeName}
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
          onCompleteTurn={handleCompleteNightTurn}
          onExit={requestExit}
        />
      )}

      {game.phase === 'night_result' && game.lastNightOutcome && (
        <NightResultScreen
          outcome={game.lastNightOutcome}
          players={game.players}
          onContinue={handleAfterNightResult}
          onExit={requestExit}
        />
      )}

      {game.phase === 'discussion' && (
        <DiscussionScreen
          round={game.round}
          players={game.players}
          discussionSeconds={game.settings.discussionSeconds}
          onStartVoting={() =>
            setGame((prev) => ({
              ...prev,
              phase: 'voting',
              currentTurnIndex: 0,
              dayVotes: [],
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
          outcome={game.lastVoteOutcome}
          pendingHunterId={game.pendingHunterId}
          onSubmitVote={handleSubmitVote}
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
          onPlayAgainSameNames={() => startNewGameWithNames(playerNames)}
          onEditSettings={() =>
            setGame((prev) => ({
              ...createInitialGameState(prev.settings),
              phase: 'setup',
            }))
          }
        />
      )}

      {confirmExitOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="exit-modal-title"
          onClick={() => setConfirmExitOpen(false)}
        >
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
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
          </div>
        </div>
      )}
    </div>
  );
};

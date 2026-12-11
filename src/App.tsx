import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Globe, LogOut, RotateCcw, Shield, Volume2, VolumeX, Wifi, WifiOff } from 'lucide-react';
import { DiceTray } from './components/DiceTray';
import { LudoBoard } from './components/LudoBoard';
import { MultiplayerLobby } from './components/MultiplayerLobby';
import { RulesModal } from './components/RulesModal';
import { TeamScoreboard } from './components/TeamScoreboard';
import { VictoryModal } from './components/VictoryModal';
import {
  chooseCpuMove,
  createInitialState,
  executeMove,
  getBlockades,
  getTeamHomeCount,
  rollDice,
} from './game/ludoEngine';
import { PLAYER_THEME } from './game/theme';
import { GameState, PlayerColor, PlayerControlMode } from './game/types';
import {
  clearStoredSession,
  getSocket,
  loadStoredSession,
  saveStoredSession,
} from './multiplayer/socketClient';
import {
  ActionResponse,
  GameActionEvent,
  RoomAuthResponse,
  RoomSnapshot,
} from './multiplayer/types';
import { soundFx } from './utils/sound';

const DEFAULT_CONTROL_MODES: Record<PlayerColor, PlayerControlMode> = {
  red: 'human',
  green: 'human',
  yellow: 'human',
  blue: 'human',
};

function sameIdSet(a: number[], b: number[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((id) => b.includes(id));
}

function getInitialRoomCodeFromUrl(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    return (params.get('room') ?? '').trim().toUpperCase();
  } catch {
    return '';
  }
}

export default function App() {
  const [mode, setMode] = useState<'online' | 'offline'>('online');

  // Offline / Local 1-Device state
  const [localGameState, setLocalGameState] = useState<GameState>(() => createInitialState('red'));
  const [controlModes, setControlModes] =
    useState<Record<PlayerColor, PlayerControlMode>>(DEFAULT_CONTROL_MODES);

  // Online Multiplayer state
  const [connected, setConnected] = useState<boolean>(false);
  const [snapshot, setSnapshot] = useState<RoomSnapshot | null>(null);
  const [myColor, setMyColor] = useState<PlayerColor | null>(null);
  const [lobbyBusy, setLobbyBusy] = useState<boolean>(false);
  const [roomError, setRoomError] = useState<string | null>(null);
  const [initialJoinCode] = useState<string>(() => getInitialRoomCodeFromUrl());

  // Shared UI / Animation state
  const [muted, setMuted] = useState<boolean>(false);
  const [rulesOpen, setRulesOpen] = useState<boolean>(false);
  const [isRolling, setIsRolling] = useState<boolean>(false);
  const [selectedDieIds, setSelectedDieIds] = useState<number[]>([]);
  const [combineMode, setCombineMode] = useState<boolean>(false);
  const [animatingPieceId, setAnimatingPieceId] = useState<string | null>(null);
  const [animatingProgress, setAnimatingProgress] = useState<number | null>(null);

  const timersRef = useRef<number[]>([]);
  const mutedRef = useRef<boolean>(muted);
  mutedRef.current = muted;
  const lastProcessedSeqRef = useRef<number>(0);

  const clearAllTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  useEffect(() => {
    return () => clearAllTimers();
  }, [clearAllTimers]);

  const scheduleTimer = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      fn();
    }, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  const playRemoteEventEffects = useCallback(
    (event: GameActionEvent | null) => {
      if (!event || event.seq <= lastProcessedSeqRef.current) return;
      lastProcessedSeqRef.current = event.seq;

      if (event.type === 'match_started' || event.type === 'rematch') {
        clearAllTimers();
        setIsRolling(false);
        setAnimatingPieceId(null);
        setAnimatingProgress(null);
        setSelectedDieIds([]);
        setCombineMode(false);
        return;
      }

      if (event.type === 'roll') {
        setSelectedDieIds([]);
        setCombineMode(false);
        setIsRolling(true);
        soundFx.diceRoll(mutedRef.current);
        if (event.assistanceActivated) {
          soundFx.home(mutedRef.current);
        }
        scheduleTimer(() => {
          setIsRolling(false);
        }, 260);
        return;
      }

      if (event.type === 'move') {
        clearAllTimers();
        setIsRolling(false);

        const steps: number[] = [];
        if (event.fromProgress === -1) {
          for (let p = 0; p <= event.targetProgress; p += 1) {
            steps.push(p);
          }
        } else {
          for (let p = event.fromProgress + 1; p <= event.targetProgress; p += 1) {
            steps.push(p);
          }
        }

        setAnimatingPieceId(event.pieceId);
        const runStep = (idx: number) => {
          if (idx >= steps.length) {
            setAnimatingPieceId(null);
            setAnimatingProgress(null);

            if (event.capturedCount > 0) {
              soundFx.capture(mutedRef.current);
            } else if (event.finished) {
              soundFx.home(mutedRef.current);
            } else if (event.formedBlockade) {
              soundFx.blockade(mutedRef.current);
            }
            if (event.winnerTeam) {
              soundFx.victory(mutedRef.current);
            }
            return;
          }
          setAnimatingProgress(steps[idx]);
          soundFx.stepHop(mutedRef.current);
          scheduleTimer(() => runStep(idx + 1), 85);
        };

        runStep(0);
      }
    },
    [clearAllTimers, scheduleTimer]
  );

  // Socket.IO connection & synchronization
  useEffect(() => {
    if (mode !== 'online') return;

    const socket = getSocket();
    setConnected(socket.connected);

    const attemptAutoRejoin = () => {
      const stored = loadStoredSession();
      if (!stored) return;
      socket.emit(
        'room:join',
        {
          roomCode: stored.roomCode,
          playerToken: stored.playerToken,
          playerName: stored.playerName,
        },
        (res: RoomAuthResponse) => {
          if (res.ok) {
            setSnapshot(res.snapshot);
            setMyColor(res.color);
            setRoomError(null);
            saveStoredSession({
              roomCode: res.roomCode,
              playerToken: res.playerToken,
              playerName: stored.playerName,
              color: res.color,
            });
            lastProcessedSeqRef.current = res.snapshot.lastEvent?.seq ?? 0;
          } else {
            clearStoredSession();
            setSnapshot(null);
            setMyColor(null);
            setRoomError(res.error);
          }
        }
      );
    };

    const onConnect = () => {
      setConnected(true);
      attemptAutoRejoin();
    };

    const onDisconnect = () => {
      setConnected(false);
    };

    const onRoomState = (nextSnapshot: RoomSnapshot) => {
      setSnapshot(nextSnapshot);
      playRemoteEventEffects(nextSnapshot.lastEvent);
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('room:state', onRoomState);

    if (socket.connected) {
      attemptAutoRejoin();
    }

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('room:state', onRoomState);
    };
  }, [mode, playRemoteEventEffects]);

  const isOnlinePlaying = mode === 'online' && snapshot?.status === 'playing' && myColor !== null;
  const gameState = isOnlinePlaying ? snapshot.gameState : localGameState;

  const isAnimating = animatingPieceId !== null;
  const isCpuTurn = isOnlinePlaying
    ? Boolean(snapshot.seats[gameState.activePlayer]?.isBot)
    : controlModes[gameState.activePlayer] === 'cpu';
  const isRemoteTurn = isOnlinePlaying
    ? gameState.activePlayer !== myColor && !isCpuTurn
    : false;
  const activeSeatName = isOnlinePlaying
    ? snapshot.seats[gameState.activePlayer]?.playerName ?? PLAYER_THEME[gameState.activePlayer].name
    : PLAYER_THEME[gameState.activePlayer].name;

  // Ensure selectedDieIds always points to a valid move in gameState.legalMoves
  useEffect(() => {
    if (gameState.phase !== 'SELECT_MOVE' || gameState.legalMoves.length === 0) {
      return;
    }

    const matchesCurrent = gameState.legalMoves.some((m) =>
      sameIdSet(m.dieIdsUsed, selectedDieIds)
    );
    if (matchesCurrent) return;

    if (combineMode && selectedDieIds.length === 1) {
      return;
    }

    const preferredSingle = gameState.legalMoves.find((m) => m.kind === 'single');
    const fallback = preferredSingle ?? gameState.legalMoves[0];
    setSelectedDieIds(fallback.dieIdsUsed);
    setCombineMode(fallback.kind === 'combined');
  }, [gameState.phase, gameState.legalMoves, selectedDieIds, combineMode]);

  const visibleLegalMoves = useMemo(() => {
    if (gameState.phase !== 'SELECT_MOVE') return [];
    if (isOnlinePlaying && gameState.activePlayer !== myColor) return [];
    return gameState.legalMoves.filter((m) => sameIdSet(m.dieIdsUsed, selectedDieIds));
  }, [gameState.phase, gameState.legalMoves, gameState.activePlayer, isOnlinePlaying, myColor, selectedDieIds]);

  const handleSelectDieIds = useCallback((ids: number[], nextCombine: boolean) => {
    setSelectedDieIds(ids);
    setCombineMode(nextCombine);
  }, []);

  // Online Room Actions
  const handleCreateRoom = useCallback((playerName: string) => {
    const socket = getSocket();
    setLobbyBusy(true);
    setRoomError(null);
    socket.emit('room:create', { playerName }, (res: RoomAuthResponse) => {
      setLobbyBusy(false);
      if (!res.ok) {
        setRoomError(res.error);
        return;
      }
      saveStoredSession({
        roomCode: res.roomCode,
        playerToken: res.playerToken,
        playerName,
        color: res.color,
      });
      lastProcessedSeqRef.current = res.snapshot.lastEvent?.seq ?? 0;
      setSnapshot(res.snapshot);
      setMyColor(res.color);
    });
  }, []);

  const handleJoinRoom = useCallback((roomCode: string, playerName: string) => {
    const normalizedCode = roomCode.trim().toUpperCase();
    if (!normalizedCode) {
      setRoomError('Please enter a room code.');
      return;
    }
    const socket = getSocket();
    const stored = loadStoredSession();
    const matchingToken =
      stored && stored.roomCode === normalizedCode ? stored.playerToken : undefined;

    setLobbyBusy(true);
    setRoomError(null);
    socket.emit(
      'room:join',
      {
        roomCode: normalizedCode,
        playerName,
        playerToken: matchingToken,
      },
      (res: RoomAuthResponse) => {
        setLobbyBusy(false);
        if (!res.ok) {
          setRoomError(res.error);
          return;
        }
        saveStoredSession({
          roomCode: res.roomCode,
          playerToken: res.playerToken,
          playerName,
          color: res.color,
        });
        lastProcessedSeqRef.current = res.snapshot.lastEvent?.seq ?? 0;
        setSnapshot(res.snapshot);
        setMyColor(res.color);
      }
    );
  }, []);

  const handleSelectSeat = useCallback((color: PlayerColor) => {
    const socket = getSocket();
    setLobbyBusy(true);
    setRoomError(null);
    socket.emit('room:selectSeat', { color }, (res: ActionResponse) => {
      setLobbyBusy(false);
      if (!res.ok) {
        setRoomError(res.error ?? 'Unable to switch seat.');
        return;
      }
      setMyColor(color);
      const stored = loadStoredSession();
      if (stored) {
        saveStoredSession({ ...stored, color });
      }
    });
  }, []);

  const handleStartMatch = useCallback(() => {
    const socket = getSocket();
    setLobbyBusy(true);
    setRoomError(null);
    socket.emit('room:start', (res: ActionResponse) => {
      setLobbyBusy(false);
      if (!res.ok) {
        setRoomError(res.error ?? 'Could not start match.');
      }
    });
  }, []);

  const handleLeaveRoom = useCallback(() => {
    const socket = getSocket();
    clearAllTimers();
    setIsRolling(false);
    setAnimatingPieceId(null);
    setAnimatingProgress(null);
    setSelectedDieIds([]);
    setCombineMode(false);
    lastProcessedSeqRef.current = 0;

    socket.emit('room:leave', () => {
      clearStoredSession();
      setSnapshot(null);
      setMyColor(null);
      setRoomError(null);
    });
  }, [clearAllTimers]);

  const handleRematch = useCallback(() => {
    const socket = getSocket();
    socket.emit('game:rematch', (res: ActionResponse) => {
      if (!res.ok) {
        setRoomError(res.error ?? 'Could not restart match.');
      }
    });
  }, []);

  // Offline / Local 1-device match actions
  const handleNewLocalMatch = useCallback(() => {
    clearAllTimers();
    setIsRolling(false);
    setAnimatingPieceId(null);
    setAnimatingProgress(null);
    setSelectedDieIds([]);
    setCombineMode(false);
    setLocalGameState(createInitialState('red'));
  }, [clearAllTimers]);

  const handleToggleControlMode = useCallback((color: PlayerColor) => {
    setControlModes((prev) => ({
      ...prev,
      [color]: prev[color] === 'human' ? 'cpu' : 'human',
    }));
  }, []);

  const handleRoll = useCallback(() => {
    if (gameState.phase !== 'WAIT_ROLL' || isRolling || isAnimating) return;

    if (isOnlinePlaying) {
      if (gameState.activePlayer !== myColor || !connected) return;
      const socket = getSocket();
      setRoomError(null);
      socket.emit('game:roll', (res: ActionResponse) => {
        if (!res.ok) {
          setRoomError(res.error ?? 'Could not roll dice.');
        }
      });
      return;
    }

    setIsRolling(true);
    soundFx.diceRoll(muted);

    scheduleTimer(() => {
      setIsRolling(false);
      setSelectedDieIds([]);
      setCombineMode(false);
      setLocalGameState((prev) => {
        const next = rollDice(prev);
        if (
          prev.teamAssistance[
            prev.activePlayer === 'red' || prev.activePlayer === 'yellow' ? 'team1' : 'team2'
          ].status === 'waiting_for_six' &&
          next.teamAssistance[
            prev.activePlayer === 'red' || prev.activePlayer === 'yellow' ? 'team1' : 'team2'
          ].status === 'active'
        ) {
          soundFx.home(muted);
        }
        return next;
      });
    }, 340);
  }, [
    gameState.phase,
    gameState.activePlayer,
    isRolling,
    isAnimating,
    isOnlinePlaying,
    myColor,
    connected,
    muted,
    scheduleTimer,
  ]);

  const handleSelectMove = useCallback(
    (moveId: string) => {
      if (gameState.phase !== 'SELECT_MOVE' || isRolling || isAnimating) return;

      if (isOnlinePlaying) {
        if (gameState.activePlayer !== myColor || !connected) return;
        const socket = getSocket();
        setRoomError(null);
        socket.emit('game:move', { moveId }, (res: ActionResponse) => {
          if (!res.ok) {
            setRoomError(res.error ?? 'Illegal move.');
          }
        });
        return;
      }

      const move = gameState.legalMoves.find((m) => m.id === moveId);
      if (!move) return;

      const finishMove = () => {
        setAnimatingPieceId(null);
        setAnimatingProgress(null);

        if (move.wouldCapturePieceIds.length > 0) {
          soundFx.capture(muted);
        } else if (move.wouldFinish) {
          soundFx.home(muted);
        } else if (move.wouldFormBlockade) {
          soundFx.blockade(muted);
        }

        setLocalGameState((prev) => {
          const next = executeMove(prev, moveId);
          if (next.winnerTeam) {
            soundFx.victory(muted);
          }
          return next;
        });
      };

      const steps: number[] = [];
      if (move.fromProgress === -1) {
        for (let p = 0; p <= move.targetProgress; p += 1) {
          steps.push(p);
        }
      } else {
        for (let p = move.fromProgress + 1; p <= move.targetProgress; p += 1) {
          steps.push(p);
        }
      }

      setAnimatingPieceId(move.pieceId);

      const runStep = (idx: number) => {
        if (idx >= steps.length) {
          finishMove();
          return;
        }
        setAnimatingProgress(steps[idx]);
        soundFx.stepHop(muted);
        scheduleTimer(() => runStep(idx + 1), 120);
      };

      runStep(0);
    },
    [
      gameState.phase,
      gameState.legalMoves,
      gameState.activePlayer,
      isRolling,
      isAnimating,
      isOnlinePlaying,
      myColor,
      connected,
      muted,
      scheduleTimer,
    ]
  );

  // Keyboard shortcut: Space to roll dice for local player turns
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (mode === 'online' && !isOnlinePlaying) return;
      const canAct = isOnlinePlaying
        ? gameState.activePlayer === myColor && connected
        : !isCpuTurn;
      if (e.code === 'Space' && !rulesOpen && gameState.phase === 'WAIT_ROLL' && canAct) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag !== 'BUTTON' && tag !== 'INPUT') {
          e.preventDefault();
          handleRoll();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    mode,
    isOnlinePlaying,
    gameState.activePlayer,
    gameState.phase,
    myColor,
    connected,
    isCpuTurn,
    rulesOpen,
    handleRoll,
  ]);

  // Local offline CPU automation (online CPU turns run authoritatively on the server)
  useEffect(() => {
    if (
      mode !== 'offline' ||
      !isCpuTurn ||
      isRolling ||
      isAnimating ||
      gameState.phase === 'GAME_OVER'
    ) {
      return;
    }

    if (gameState.phase === 'WAIT_ROLL') {
      const id = scheduleTimer(() => {
        handleRoll();
      }, 520);
      return () => window.clearTimeout(id);
    }

    if (gameState.phase === 'SELECT_MOVE') {
      const chosenMoveId = chooseCpuMove(gameState);
      if (chosenMoveId) {
        const chosen = gameState.legalMoves.find((m) => m.id === chosenMoveId);
        if (chosen) {
          setSelectedDieIds(chosen.dieIdsUsed);
          setCombineMode(chosen.kind === 'combined');
        }
        const id = scheduleTimer(() => {
          handleSelectMove(chosenMoveId);
        }, 560);
        return () => window.clearTimeout(id);
      }
    }
  }, [
    mode,
    isCpuTurn,
    isRolling,
    isAnimating,
    gameState,
    scheduleTimer,
    handleRoll,
    handleSelectMove,
  ]);

  const activeBlockades = useMemo(() => getBlockades(gameState.pieces), [gameState.pieces]);
  const team1Home = useMemo(() => getTeamHomeCount(gameState.pieces, 'team1'), [gameState.pieces]);
  const team2Home = useMemo(() => getTeamHomeCount(gameState.pieces, 'team2'), [gameState.pieces]);

  const myTheme = myColor ? PLAYER_THEME[myColor] : null;
  const canRestartOnline =
    isOnlinePlaying &&
    snapshot !== null &&
    (snapshot.hostColor === myColor || !snapshot.seats[snapshot.hostColor].connected);

  return (
    <div className="min-h-screen bg-[#131920] text-slate-100 flex flex-col">
      {/* Top Bar */}
      <header className="border-b border-slate-800/90 bg-[#161D25]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="font-display text-lg sm:text-xl font-bold tracking-tight text-white whitespace-nowrap shrink-0">
              Team Ludo 2v2
            </span>
            {isOnlinePlaying && snapshot && myTheme && (
              <div className="hidden md:flex items-center gap-2 text-xs">
                <span className="px-2 py-0.5 rounded-md bg-[#1C242E] border border-slate-700 font-mono-num text-amber-300 font-semibold">
                  Room {snapshot.roomCode}
                </span>
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[#1C242E] border border-slate-700 text-slate-200 font-medium">
                  <span
                    style={{ backgroundColor: myTheme.hex }}
                    className="w-2.5 h-2.5 rounded-full"
                  />
                  <span>You: {myTheme.name}</span>
                </span>
              </div>
            )}
          </div>

          <nav className="flex items-center gap-3 sm:gap-5 text-sm font-medium text-slate-300">
            <button
              type="button"
              onClick={() => setRulesOpen(true)}
              className="flex items-center gap-1.5 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BookOpen className="w-4 h-4" />
              <span>Rules</span>
            </button>
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
              className="flex items-center gap-1.5 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              <span className="hidden sm:inline">{muted ? 'Muted' : 'Sound'}</span>
            </button>
          </nav>

          {mode === 'offline' ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMode('online')}
                className="py-1.5 px-3 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-xs font-semibold text-amber-300 flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                <Globe className="w-3.5 h-3.5" />
                <span>Online Mode</span>
              </button>
              <button
                type="button"
                onClick={handleNewLocalMatch}
                className="py-1.5 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-white flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>New Match</span>
              </button>
            </div>
          ) : isOnlinePlaying ? (
            <div className="flex items-center gap-2">
              <span
                className={`hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium border ${
                  connected
                    ? 'bg-emerald-950/40 border-emerald-700/50 text-emerald-300'
                    : 'bg-rose-950/50 border-rose-700/60 text-rose-200'
                }`}
              >
                {connected ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                <span>{connected ? 'Live' : 'Reconnecting'}</span>
              </span>
              <button
                type="button"
                onClick={handleLeaveRoom}
                className="py-1.5 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs sm:text-sm font-medium text-white flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Leave Room</span>
              </button>
            </div>
          ) : null}
        </div>
      </header>

      {/* Online Lobby / Waiting Room */}
      {mode === 'online' && !isOnlinePlaying ? (
        <MultiplayerLobby
          connected={connected}
          snapshot={snapshot}
          myColor={myColor}
          busy={lobbyBusy}
          error={roomError}
          initialJoinCode={initialJoinCode}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          onSelectSeat={handleSelectSeat}
          onStartMatch={handleStartMatch}
          onLeaveRoom={handleLeaveRoom}
          onPlayOffline={() => setMode('offline')}
        />
      ) : (
        <>
          {/* Mobile Room & Seat Strip */}
          {isOnlinePlaying && snapshot && myTheme && (
            <div className="md:hidden border-b border-slate-800/80 bg-[#141A21] px-4 py-2 flex items-center justify-between text-xs">
              <span className="font-mono-num font-semibold text-amber-300">
                Room {snapshot.roomCode}
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-200 font-medium">
                <span
                  style={{ backgroundColor: myTheme.hex }}
                  className="w-2.5 h-2.5 rounded-full"
                />
                <span>You: {myTheme.name}</span>
              </span>
              <span className={connected ? 'text-emerald-400' : 'text-rose-400'}>
                {connected ? 'Live' : 'Reconnecting…'}
              </span>
            </div>
          )}

          {/* Reconnection / Error Banner during match */}
          {isOnlinePlaying && (!connected || roomError) && (
            <div className="bg-amber-950/60 border-b border-amber-700/60 px-4 py-2 text-center text-xs sm:text-sm text-amber-200">
              {!connected
                ? 'Connection lost — attempting to reconnect you to your seat automatically…'
                : roomError}
            </div>
          )}

          {/* Mobile Compact Team Score Strip */}
          <div className="lg:hidden border-b border-slate-800/80 bg-[#182029] px-4 py-2.5">
            <div className="max-w-xl mx-auto flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-amber-300">Team 1</span>
                <span className="text-slate-400">Red &amp; Yellow</span>
                <span className="font-bold text-white font-mono-num">{team1Home}/8</span>
              </div>
              <span className="text-slate-600">·</span>
              <div className="flex items-center gap-2">
                <span className="font-semibold text-sky-300">Team 2</span>
                <span className="text-slate-400">Blue &amp; Green</span>
                <span className="font-bold text-white font-mono-num">{team2Home}/8</span>
              </div>
            </div>
          </div>

          {/* Main Tabletop Workspace */}
          <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-4 sm:py-6">
            <div className="grid grid-cols-1 lg:grid-cols-[280px_minmax(0,1fr)_320px] gap-5 lg:gap-6 items-start">
              {/* Left Column */}
              <aside className="order-3 lg:order-1">
                <TeamScoreboard
                  pieces={gameState.pieces}
                  activePlayer={gameState.activePlayer}
                  captures={gameState.stats.captures}
                  teamAssistance={gameState.teamAssistance}
                  cooperativePool={gameState.cooperativePool}
                  controlModes={controlModes}
                  onToggleControlMode={handleToggleControlMode}
                  onlineSeats={isOnlinePlaying ? snapshot.seats : null}
                  myColor={isOnlinePlaying ? myColor : null}
                />
              </aside>

              {/* Center Focal Anchor: 15x15 Ludo Board */}
              <section className="order-1 lg:order-2 flex flex-col items-center">
                <LudoBoard
                  pieces={gameState.pieces}
                  activePlayer={gameState.activePlayer}
                  captures={gameState.stats.captures}
                  legalMoves={visibleLegalMoves}
                  isAnimating={isAnimating || isRolling}
                  animatingPieceId={animatingPieceId}
                  animatingProgress={animatingProgress}
                  onSelectMove={handleSelectMove}
                />
              </section>

              {/* Right Column */}
              <aside className="order-2 lg:order-3 flex flex-col gap-4">
                <DiceTray
                  pieces={gameState.pieces}
                  activePlayer={gameState.activePlayer}
                  captures={gameState.stats.captures}
                  teamAssistance={gameState.teamAssistance}
                  cooperativePool={gameState.cooperativePool}
                  phase={gameState.phase}
                  dice={gameState.dice}
                  lastDice={gameState.lastDice}
                  legalMoves={gameState.legalMoves}
                  selectedDieIds={selectedDieIds}
                  combineMode={combineMode}
                  onSelectDieIds={handleSelectDieIds}
                  isRolling={isRolling}
                  isAnimating={isAnimating}
                  isCpuTurn={isCpuTurn}
                  isRemoteTurn={isRemoteTurn}
                  turnOwnerLabel={activeSeatName}
                  statusMessage={gameState.statusMessage}
                  onRoll={handleRoll}
                />

                {/* Active Border Blockades Panel */}
                <div className="bg-[#1C242E] border border-slate-700/70 rounded-xl p-4">
                  <div className="flex items-center justify-between mb-2.5">
                    <h2 className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                      <Shield className="w-3.5 h-3.5 text-slate-400" />
                      <span>Active Blockades</span>
                    </h2>
                    <span className="text-xs text-slate-400 font-mono-num">
                      {activeBlockades.length}
                    </span>
                  </div>

                  {activeBlockades.length === 0 ? (
                    <p className="text-xs text-slate-400">
                      No active blockades. Stack two same-color pieces on a main-track square to
                      block opponents while letting your teammate pass.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {activeBlockades.map((b) => {
                        const bTheme = PLAYER_THEME[b.color];
                        const blockedTeam = b.team === 'team1' ? 'Team 2' : 'Team 1';
                        return (
                          <li
                            key={`${b.trackIndex}-${b.color}`}
                            className="flex items-center justify-between gap-2 text-xs py-1.5 border-b border-slate-800 last:border-b-0"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                style={{ backgroundColor: bTheme.hex }}
                                className="w-2.5 h-2.5 rounded-sm shrink-0"
                              />
                              <span className="font-medium text-slate-200 truncate">
                                {bTheme.name} (×{b.pieceIds.length})
                              </span>
                            </div>
                            <span className="text-[11px] text-slate-400 whitespace-nowrap">
                              Blocks {blockedTeam}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>

                {/* Recent Turn Feed */}
                <div className="bg-[#1C242E] border border-slate-700/70 rounded-xl p-4">
                  <h2 className="text-xs font-semibold text-slate-200 mb-2.5">Recent Moves</h2>
                  <ul className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {gameState.logs.slice(0, 6).map((entry) => {
                      const pTheme = PLAYER_THEME[entry.player];
                      return (
                        <li
                          key={entry.id}
                          className="text-xs text-slate-300 leading-relaxed flex items-start gap-2"
                        >
                          <span
                            className="text-[10px] font-bold mt-0.5 shrink-0"
                            style={{ color: pTheme.borderHex }}
                            aria-hidden="true"
                          >
                            {pTheme.symbol}
                          </span>
                          <span>{entry.message}</span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </aside>
            </div>
          </main>
        </>
      )}

      <RulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
      <VictoryModal
        winnerTeam={gameState.winnerTeam}
        stats={gameState.stats}
        turnNumber={gameState.turnNumber}
        onPlayAgain={isOnlinePlaying ? handleRematch : handleNewLocalMatch}
        onlineMode={isOnlinePlaying}
        canRestartOnline={canRestartOnline}
        onLeaveRoom={isOnlinePlaying ? handleLeaveRoom : undefined}
      />
    </div>
  );
}

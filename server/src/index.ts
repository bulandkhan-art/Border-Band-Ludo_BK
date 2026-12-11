import cors from 'cors';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import { Server, Socket } from 'socket.io';
import { getTeamForColor, TURN_ORDER } from '../../src/game/boardGeometry';
import {
  chooseCpuMove,
  createInitialState,
  executeMove,
  PLAYER_LABELS,
  rollDice,
} from '../../src/game/ludoEngine';
import { GameState, PlayerColor } from '../../src/game/types';
import {
  ActionResponse,
  CreateRoomPayload,
  GameActionEvent,
  JoinRoomPayload,
  RoomAuthResponse,
  RoomSeat,
  RoomSnapshot,
  RoomStatus,
} from '../../src/multiplayer/types';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT ?? 3001);
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN ?? '*';
const ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const ROOM_CODE_LENGTH = 6;
const SEAT_ASSIGN_ORDER: PlayerColor[] = ['red', 'blue', 'yellow', 'green'];
const EMPTY_ROOM_TTL_MS = 30 * 60 * 1000;

interface ServerSeat {
  color: PlayerColor;
  occupied: boolean;
  isBot: boolean;
  playerName: string | null;
  playerToken: string | null;
  socketId: string | null;
  connected: boolean;
}

interface Room {
  roomCode: string;
  status: RoomStatus;
  hostColor: PlayerColor;
  seats: Record<PlayerColor, ServerSeat>;
  gameState: GameState;
  eventSeq: number;
  lastEvent: GameActionEvent | null;
  cpuTimer: NodeJS.Timeout | null;
  cleanupTimer: NodeJS.Timeout | null;
  createdAt: number;
  updatedAt: number;
}

interface SocketData {
  roomCode?: string;
  color?: PlayerColor;
  playerToken?: string;
}

const rooms = new Map<string, Room>();

function sanitizePlayerName(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.trim().replace(/\s+/g, ' ').slice(0, 20);
  return cleaned.length > 0 ? cleaned : fallback;
}

function generateRoomCode(): string {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    let code = '';
    for (let i = 0; i < ROOM_CODE_LENGTH; i += 1) {
      code += ROOM_CODE_ALPHABET[crypto.randomInt(0, ROOM_CODE_ALPHABET.length)];
    }
    if (!rooms.has(code)) return code;
  }
  throw new Error('Failed to generate unique room code');
}

function createEmptySeats(): Record<PlayerColor, ServerSeat> {
  return {
    red: {
      color: 'red',
      occupied: false,
      isBot: false,
      playerName: null,
      playerToken: null,
      socketId: null,
      connected: false,
    },
    green: {
      color: 'green',
      occupied: false,
      isBot: false,
      playerName: null,
      playerToken: null,
      socketId: null,
      connected: false,
    },
    yellow: {
      color: 'yellow',
      occupied: false,
      isBot: false,
      playerName: null,
      playerToken: null,
      socketId: null,
      connected: false,
    },
    blue: {
      color: 'blue',
      occupied: false,
      isBot: false,
      playerName: null,
      playerToken: null,
      socketId: null,
      connected: false,
    },
  };
}

function toSnapshot(room: Room): RoomSnapshot {
  const seats = {} as Record<PlayerColor, RoomSeat>;
  for (const color of TURN_ORDER) {
    const s = room.seats[color];
    seats[color] = {
      color: s.color,
      occupied: s.occupied,
      isBot: s.isBot,
      playerName: s.playerName,
      connected: s.connected,
      isHost: room.hostColor === color,
    };
  }
  return {
    roomCode: room.roomCode,
    status: room.status,
    hostColor: room.hostColor,
    seats,
    gameState: room.gameState,
    lastEvent: room.lastEvent,
  };
}

function clearRoomTimers(room: Room): void {
  if (room.cpuTimer) {
    clearTimeout(room.cpuTimer);
    room.cpuTimer = null;
  }
  if (room.cleanupTimer) {
    clearTimeout(room.cleanupTimer);
    room.cleanupTimer = null;
  }
}

function scheduleRoomCleanupIfIdle(room: Room): void {
  if (room.cleanupTimer) {
    clearTimeout(room.cleanupTimer);
    room.cleanupTimer = null;
  }

  const anyConnected = TURN_ORDER.some(
    (c) => room.seats[c].occupied && !room.seats[c].isBot && room.seats[c].connected
  );
  if (anyConnected) return;

  room.cleanupTimer = setTimeout(() => {
    const current = rooms.get(room.roomCode);
    if (!current) return;
    const stillConnected = TURN_ORDER.some(
      (c) => current.seats[c].occupied && !current.seats[c].isBot && current.seats[c].connected
    );
    if (!stillConnected) {
      clearRoomTimers(current);
      rooms.delete(current.roomCode);
      console.log(`[room] Expired idle room ${current.roomCode}`);
    }
  }, EMPTY_ROOM_TTL_MS);
}

function getHumanSeats(room: Room): ServerSeat[] {
  return TURN_ORDER.map((c) => room.seats[c]).filter((s) => s.occupied && !s.isBot);
}

function findSeatByToken(room: Room, token: string): ServerSeat | null {
  for (const color of TURN_ORDER) {
    const seat = room.seats[color];
    if (seat.occupied && !seat.isBot && seat.playerToken === token) {
      return seat;
    }
  }
  return null;
}

const app = express();
app.use(
  cors({
    origin: CLIENT_ORIGIN === '*' ? true : CLIENT_ORIGIN,
    credentials: true,
  })
);
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, rooms: rooms.size });
});

const clientDistDir = path.resolve(__dirname, '../../dist');
if (fs.existsSync(path.join(clientDistDir, 'index.html'))) {
  app.use(express.static(clientDistDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/socket.io') || req.path.startsWith('/api')) {
      return next();
    }
    res.sendFile(path.join(clientDistDir, 'index.html'));
  });
}

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: CLIENT_ORIGIN === '*' ? true : CLIENT_ORIGIN,
    methods: ['GET', 'POST'],
    credentials: true,
  },
  pingInterval: 10000,
  pingTimeout: 20000,
});

function broadcastRoom(room: Room): void {
  room.updatedAt = Date.now();
  io.to(room.roomCode).emit('room:state', toSnapshot(room));
}

function performRoll(room: Room, actor: PlayerColor): void {
  const d1 = crypto.randomInt(1, 7);
  const d2 = crypto.randomInt(1, 7);
  const prevState = room.gameState;
  const nextState = rollDice(prevState, [d1, d2]);
  const team = getTeamForColor(actor);
  const assistanceActivated =
    prevState.teamAssistance[team].status === 'waiting_for_six' &&
    nextState.teamAssistance[team].status === 'active';

  room.gameState = nextState;
  room.eventSeq += 1;
  room.lastEvent = {
    seq: room.eventSeq,
    type: 'roll',
    actor,
    dice: [d1, d2],
    assistanceActivated,
  };
  broadcastRoom(room);
  scheduleCpuTurnIfNeeded(room);
}

function performMove(room: Room, actor: PlayerColor, moveId: string): boolean {
  const move = room.gameState.legalMoves.find((m) => m.id === moveId);
  if (!move) return false;

  const nextState = executeMove(room.gameState, moveId);
  room.gameState = nextState;
  room.eventSeq += 1;
  room.lastEvent = {
    seq: room.eventSeq,
    type: 'move',
    actor,
    pieceId: move.pieceId,
    fromProgress: move.fromProgress,
    targetProgress: move.targetProgress,
    capturedCount: move.wouldCapturePieceIds.length,
    formedBlockade: move.wouldFormBlockade,
    finished: move.wouldFinish,
    winnerTeam: nextState.winnerTeam,
  };
  broadcastRoom(room);
  scheduleCpuTurnIfNeeded(room);
  return true;
}

function scheduleCpuTurnIfNeeded(room: Room): void {
  if (room.cpuTimer) {
    clearTimeout(room.cpuTimer);
    room.cpuTimer = null;
  }

  if (room.status !== 'playing' || room.gameState.phase === 'GAME_OVER') {
    return;
  }

  const active = room.gameState.activePlayer;
  const activeSeat = room.seats[active];
  if (!activeSeat.isBot) {
    return;
  }

  room.cpuTimer = setTimeout(() => {
    room.cpuTimer = null;
    if (room.status !== 'playing' || room.gameState.phase === 'GAME_OVER') return;
    if (room.gameState.activePlayer !== active || !room.seats[active].isBot) return;

    if (room.gameState.phase === 'WAIT_ROLL') {
      performRoll(room, active);
    } else if (room.gameState.phase === 'SELECT_MOVE') {
      const moveId = chooseCpuMove(room.gameState);
      if (moveId) {
        performMove(room, active, moveId);
      }
    }
  }, 700);
}

function leaveCurrentRoom(socket: Socket, explicitLeave: boolean): void {
  const data = socket.data as SocketData;
  if (!data.roomCode || !data.color) return;

  const room = rooms.get(data.roomCode);
  socket.leave(data.roomCode);
  data.roomCode = undefined;
  data.color = undefined;
  data.playerToken = undefined;

  if (!room) return;

  const seat = room.seats[Object.keys(room.seats).find(
    (c) => room.seats[c as PlayerColor].socketId === socket.id
  ) as PlayerColor];

  if (!seat) return;

  if (explicitLeave && room.status === 'lobby') {
    const wasHost = room.hostColor === seat.color;
    seat.occupied = false;
    seat.isBot = false;
    seat.playerName = null;
    seat.playerToken = null;
    seat.socketId = null;
    seat.connected = false;

    const remainingHumans = getHumanSeats(room);
    if (remainingHumans.length === 0) {
      clearRoomTimers(room);
      rooms.delete(room.roomCode);
      console.log(`[room] Deleted empty room ${room.roomCode}`);
      return;
    }

    if (wasHost) {
      const nextHost = remainingHumans.find((s) => s.connected) ?? remainingHumans[0];
      room.hostColor = nextHost.color;
    }

    broadcastRoom(room);
    scheduleRoomCleanupIfIdle(room);
    return;
  }

  // Keep seat reserved for reconnection during active match or temporary disconnect
  seat.connected = false;
  seat.socketId = null;
  broadcastRoom(room);
  scheduleRoomCleanupIfIdle(room);
}

io.on('connection', (socket) => {
  socket.on(
    'room:create',
    (payload: CreateRoomPayload, callback?: (res: RoomAuthResponse) => void) => {
      try {
        leaveCurrentRoom(socket, true);

        const roomCode = generateRoomCode();
        const playerName = sanitizePlayerName(payload?.playerName, 'Player 1');
        const playerToken = crypto.randomUUID();
        const seats = createEmptySeats();

        seats.red = {
          color: 'red',
          occupied: true,
          isBot: false,
          playerName,
          playerToken,
          socketId: socket.id,
          connected: true,
        };

        const room: Room = {
          roomCode,
          status: 'lobby',
          hostColor: 'red',
          seats,
          gameState: createInitialState('red'),
          eventSeq: 0,
          lastEvent: null,
          cpuTimer: null,
          cleanupTimer: null,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };

        rooms.set(roomCode, room);
        socket.join(roomCode);
        (socket.data as SocketData) = {
          roomCode,
          color: 'red',
          playerToken,
        };

        const snapshot = toSnapshot(room);
        console.log(`[room] Created ${roomCode} by ${playerName} (red)`);
        callback?.({
          ok: true,
          roomCode,
          color: 'red',
          playerToken,
          snapshot,
        });
        broadcastRoom(room);
      } catch (err) {
        callback?.({
          ok: false,
          error: err instanceof Error ? err.message : 'Failed to create room.',
        });
      }
    }
  );

  socket.on(
    'room:join',
    (payload: JoinRoomPayload, callback?: (res: RoomAuthResponse) => void) => {
      const rawCode = typeof payload?.roomCode === 'string' ? payload.roomCode : '';
      const roomCode = rawCode.trim().toUpperCase();
      if (!roomCode) {
        callback?.({ ok: false, error: 'Please enter a room code.' });
        return;
      }

      const room = rooms.get(roomCode);
      if (!room) {
        callback?.({ ok: false, error: 'Room not found. Check the room code.' });
        return;
      }

      // 1. Reconnection path via playerToken
      if (typeof payload?.playerToken === 'string' && payload.playerToken.length > 0) {
        const existingSeat = findSeatByToken(room, payload.playerToken);
        if (existingSeat) {
          if (existingSeat.socketId && existingSeat.socketId !== socket.id) {
            const oldSocket = io.sockets.sockets.get(existingSeat.socketId);
            if (oldSocket) {
              oldSocket.leave(roomCode);
              (oldSocket.data as SocketData) = {};
            }
          }

          if (room.cleanupTimer) {
            clearTimeout(room.cleanupTimer);
            room.cleanupTimer = null;
          }

          existingSeat.socketId = socket.id;
          existingSeat.connected = true;
          if (typeof payload.playerName === 'string' && payload.playerName.trim()) {
            existingSeat.playerName = sanitizePlayerName(
              payload.playerName,
              existingSeat.playerName ?? PLAYER_LABELS[existingSeat.color]
            );
          }

          socket.join(roomCode);
          (socket.data as SocketData) = {
            roomCode,
            color: existingSeat.color,
            playerToken: existingSeat.playerToken!,
          };

          const snapshot = toSnapshot(room);
          console.log(
            `[room] Reconnected ${existingSeat.playerName} (${existingSeat.color}) to ${roomCode}`
          );
          callback?.({
            ok: true,
            roomCode,
            color: existingSeat.color,
            playerToken: existingSeat.playerToken!,
            reconnected: true,
            snapshot,
          });
          broadcastRoom(room);
          return;
        }
      }

      // 2. New player path (strictly max 4 players per room)
      const humanCount = getHumanSeats(room).length;
      if (humanCount >= 4) {
        callback?.({ ok: false, error: 'Room is full (4/4 players).' });
        return;
      }

      if (room.status !== 'lobby') {
        callback?.({
          ok: false,
          error: 'Match already in progress. Only existing players can reconnect.',
        });
        return;
      }

      const openColor = SEAT_ASSIGN_ORDER.find((c) => !room.seats[c].occupied);
      if (!openColor) {
        callback?.({ ok: false, error: 'Room is full (4/4 players).' });
        return;
      }

      leaveCurrentRoom(socket, true);

      if (room.cleanupTimer) {
        clearTimeout(room.cleanupTimer);
        room.cleanupTimer = null;
      }

      const playerName = sanitizePlayerName(payload?.playerName, `Player ${humanCount + 1}`);
      const playerToken = crypto.randomUUID();
      room.seats[openColor] = {
        color: openColor,
        occupied: true,
        isBot: false,
        playerName,
        playerToken,
        socketId: socket.id,
        connected: true,
      };

      socket.join(roomCode);
      (socket.data as SocketData) = {
        roomCode,
        color: openColor,
        playerToken,
      };

      const snapshot = toSnapshot(room);
      console.log(`[room] ${playerName} joined ${roomCode} as ${openColor}`);
      callback?.({
        ok: true,
        roomCode,
        color: openColor,
        playerToken,
        reconnected: false,
        snapshot,
      });
      broadcastRoom(room);
    }
  );

  socket.on(
    'room:selectSeat',
    (payload: { color: PlayerColor }, callback?: (res: ActionResponse) => void) => {
      const data = socket.data as SocketData;
      const room = data.roomCode ? rooms.get(data.roomCode) : undefined;
      if (!room || !data.color) {
        callback?.({ ok: false, error: 'Not in a room.' });
        return;
      }
      if (room.status !== 'lobby') {
        callback?.({ ok: false, error: 'Cannot switch color after match started.' });
        return;
      }

      const targetColor = payload?.color;
      if (!TURN_ORDER.includes(targetColor)) {
        callback?.({ ok: false, error: 'Invalid seat color.' });
        return;
      }
      if (targetColor === data.color) {
        callback?.({ ok: true });
        return;
      }
      if (room.seats[targetColor].occupied) {
        callback?.({ ok: false, error: `${PLAYER_LABELS[targetColor]} is already taken.` });
        return;
      }

      const currentSeat = room.seats[data.color];
      if (!currentSeat || currentSeat.socketId !== socket.id) {
        callback?.({ ok: false, error: 'Seat ownership mismatch.' });
        return;
      }

      const wasHost = room.hostColor === data.color;
      room.seats[targetColor] = {
        ...currentSeat,
        color: targetColor,
      };
      room.seats[data.color] = {
        color: data.color,
        occupied: false,
        isBot: false,
        playerName: null,
        playerToken: null,
        socketId: null,
        connected: false,
      };

      if (wasHost) {
        room.hostColor = targetColor;
      }
      data.color = targetColor;

      callback?.({ ok: true });
      broadcastRoom(room);
    }
  );

  socket.on('room:start', (callback?: (res: ActionResponse) => void) => {
    const data = socket.data as SocketData;
    const room = data.roomCode ? rooms.get(data.roomCode) : undefined;
    if (!room || !data.color) {
      callback?.({ ok: false, error: 'Not in a room.' });
      return;
    }
    if (room.hostColor !== data.color) {
      callback?.({ ok: false, error: 'Only the room host can start the match.' });
      return;
    }
    if (room.status !== 'lobby') {
      callback?.({ ok: false, error: 'Match already started.' });
      return;
    }

    const humanCount = getHumanSeats(room).length;
    if (humanCount < 2) {
      callback?.({ ok: false, error: 'Need at least 2 players to start an online match.' });
      return;
    }

    // Fill any empty seats with server-controlled CPU partners/opponents
    for (const color of TURN_ORDER) {
      if (!room.seats[color].occupied) {
        room.seats[color] = {
          color,
          occupied: true,
          isBot: true,
          playerName: `${PLAYER_LABELS[color]} (CPU)`,
          playerToken: null,
          socketId: null,
          connected: true,
        };
      }
    }

    room.status = 'playing';
    room.gameState = createInitialState('red');
    room.eventSeq += 1;
    room.lastEvent = {
      seq: room.eventSeq,
      type: 'match_started',
      actor: data.color,
    };

    callback?.({ ok: true });
    broadcastRoom(room);
    scheduleCpuTurnIfNeeded(room);
  });

  socket.on('game:roll', (callback?: (res: ActionResponse) => void) => {
    const data = socket.data as SocketData;
    const room = data.roomCode ? rooms.get(data.roomCode) : undefined;
    if (!room || !data.color) {
      callback?.({ ok: false, error: 'Not connected to a room.' });
      return;
    }
    if (room.status !== 'playing') {
      callback?.({ ok: false, error: 'Match has not started yet.' });
      return;
    }
    if (room.gameState.phase !== 'WAIT_ROLL') {
      callback?.({ ok: false, error: 'Not in roll phase.' });
      return;
    }
    if (room.gameState.activePlayer !== data.color) {
      callback?.({ ok: false, error: `It is ${PLAYER_LABELS[room.gameState.activePlayer]}'s turn.` });
      return;
    }

    const seat = room.seats[data.color];
    if (!seat || seat.isBot || seat.socketId !== socket.id) {
      callback?.({ ok: false, error: 'Unauthorized seat action.' });
      return;
    }

    callback?.({ ok: true });
    performRoll(room, data.color);
  });

  socket.on(
    'game:move',
    (payload: { moveId: string }, callback?: (res: ActionResponse) => void) => {
      const data = socket.data as SocketData;
      const room = data.roomCode ? rooms.get(data.roomCode) : undefined;
      if (!room || !data.color) {
        callback?.({ ok: false, error: 'Not connected to a room.' });
        return;
      }
      if (room.status !== 'playing') {
        callback?.({ ok: false, error: 'Match has not started yet.' });
        return;
      }
      if (room.gameState.phase !== 'SELECT_MOVE') {
        callback?.({ ok: false, error: 'Not in move selection phase.' });
        return;
      }
      if (room.gameState.activePlayer !== data.color) {
        callback?.({
          ok: false,
          error: `It is ${PLAYER_LABELS[room.gameState.activePlayer]}'s turn.`,
        });
        return;
      }

      const seat = room.seats[data.color];
      if (!seat || seat.isBot || seat.socketId !== socket.id) {
        callback?.({ ok: false, error: 'Unauthorized seat action.' });
        return;
      }

      const moveId = typeof payload?.moveId === 'string' ? payload.moveId : '';
      const executed = performMove(room, data.color, moveId);
      if (!executed) {
        callback?.({ ok: false, error: 'Illegal or expired move.' });
        return;
      }

      callback?.({ ok: true });
    }
  );

  socket.on('game:rematch', (callback?: (res: ActionResponse) => void) => {
    const data = socket.data as SocketData;
    const room = data.roomCode ? rooms.get(data.roomCode) : undefined;
    if (!room || !data.color) {
      callback?.({ ok: false, error: 'Not connected to a room.' });
      return;
    }
    if (room.status !== 'playing') {
      callback?.({ ok: false, error: 'Match is not active.' });
      return;
    }
    const hostConnected = room.seats[room.hostColor].connected;
    if (room.hostColor !== data.color && hostConnected) {
      callback?.({ ok: false, error: 'Only the room host can start a rematch.' });
      return;
    }
    if (room.gameState.phase !== 'GAME_OVER' && room.hostColor !== data.color) {
      callback?.({ ok: false, error: 'Only the host can restart an active match.' });
      return;
    }

    if (room.cpuTimer) {
      clearTimeout(room.cpuTimer);
      room.cpuTimer = null;
    }

    room.gameState = createInitialState('red');
    room.eventSeq += 1;
    room.lastEvent = {
      seq: room.eventSeq,
      type: 'rematch',
      actor: data.color,
    };

    callback?.({ ok: true });
    broadcastRoom(room);
    scheduleCpuTurnIfNeeded(room);
  });

  socket.on('room:leave', (callback?: (res: ActionResponse) => void) => {
    leaveCurrentRoom(socket, true);
    callback?.({ ok: true });
  });

  socket.on('disconnect', () => {
    leaveCurrentRoom(socket, false);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Team Ludo 2v2 authoritative server listening on http://0.0.0.0:${PORT}`);
});

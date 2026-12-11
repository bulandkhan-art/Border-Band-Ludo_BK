import { GameState, PlayerColor, TeamId } from '../game/types';

export type RoomStatus = 'lobby' | 'playing';

export interface RoomSeat {
  color: PlayerColor;
  occupied: boolean;
  isBot: boolean;
  playerName: string | null;
  connected: boolean;
  isHost: boolean;
}

export type GameActionEvent =
  | {
      seq: number;
      type: 'roll';
      actor: PlayerColor;
      dice: [number, number];
      assistanceActivated: boolean;
    }
  | {
      seq: number;
      type: 'move';
      actor: PlayerColor;
      pieceId: string;
      fromProgress: number;
      targetProgress: number;
      capturedCount: number;
      formedBlockade: boolean;
      finished: boolean;
      winnerTeam: TeamId | null;
    }
  | {
      seq: number;
      type: 'match_started' | 'rematch';
      actor: PlayerColor;
    };

export interface RoomSnapshot {
  roomCode: string;
  status: RoomStatus;
  hostColor: PlayerColor;
  seats: Record<PlayerColor, RoomSeat>;
  gameState: GameState;
  lastEvent: GameActionEvent | null;
}

export interface CreateRoomPayload {
  playerName: string;
}

export interface JoinRoomPayload {
  roomCode: string;
  playerName?: string;
  playerToken?: string;
}

export interface RoomAuthSuccess {
  ok: true;
  roomCode: string;
  color: PlayerColor;
  playerToken: string;
  reconnected?: boolean;
  snapshot: RoomSnapshot;
}

export interface RoomErrorResponse {
  ok: false;
  error: string;
}

export type RoomAuthResponse = RoomAuthSuccess | RoomErrorResponse;

export interface ActionResponse {
  ok: boolean;
  error?: string;
}

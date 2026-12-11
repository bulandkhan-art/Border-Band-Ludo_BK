import { io, Socket } from 'socket.io-client';
import { PlayerColor } from '../game/types';

export interface StoredOnlineSession {
  roomCode: string;
  playerToken: string;
  playerName: string;
  color: PlayerColor;
}

const SESSION_KEY = 'team_ludo_online_session_v1';

export function loadStoredSession(): StoredOnlineSession | null {
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredOnlineSession>;
    if (
      typeof parsed.roomCode === 'string' &&
      typeof parsed.playerToken === 'string' &&
      typeof parsed.playerName === 'string' &&
      typeof parsed.color === 'string'
    ) {
      return parsed as StoredOnlineSession;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveStoredSession(session: StoredOnlineSession): void {
  try {
    window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage quota / private browsing errors
  }
}

export function clearStoredSession(): void {
  try {
    window.sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignore storage errors
  }
}

let sharedSocket: Socket | null = null;

export function getSocket(): Socket {
  if (!sharedSocket) {
    const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
    const serverUrl = metaEnv?.VITE_SERVER_URL?.trim();
    sharedSocket = io(serverUrl || undefined, {
      transports: ['websocket', 'polling'],
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 800,
      reconnectionDelayMax: 4000,
    });
  }
  return sharedSocket;
}

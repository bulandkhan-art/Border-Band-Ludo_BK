import React, { useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  Gamepad2,
  LogOut,
  Play,
  RefreshCw,
  Share2,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { TEAM_PLAYERS, TURN_ORDER } from '../game/boardGeometry';
import { PLAYER_THEME, TEAM_THEME } from '../game/theme';
import { PlayerColor, TeamId } from '../game/types';
import { RoomSnapshot } from '../multiplayer/types';

interface MultiplayerLobbyProps {
  connected: boolean;
  snapshot: RoomSnapshot | null;
  myColor: PlayerColor | null;
  busy: boolean;
  error: string | null;
  initialJoinCode?: string;
  onCreateRoom: (playerName: string) => void;
  onJoinRoom: (roomCode: string, playerName: string) => void;
  onSelectSeat: (color: PlayerColor) => void;
  onStartMatch: () => void;
  onLeaveRoom: () => void;
  onPlayOffline: () => void;
}

export const MultiplayerLobby: React.FC<MultiplayerLobbyProps> = ({
  connected,
  snapshot,
  myColor,
  busy,
  error,
  initialJoinCode = '',
  onCreateRoom,
  onJoinRoom,
  onSelectSeat,
  onStartMatch,
  onLeaveRoom,
  onPlayOffline,
}) => {
  const [playerName, setPlayerName] = useState<string>(() => {
    try {
      return window.localStorage.getItem('team_ludo_player_name') || '';
    } catch {
      return '';
    }
  });
  const [joinCode, setJoinCode] = useState<string>(initialJoinCode.toUpperCase());
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);

  const persistName = (name: string) => {
    setPlayerName(name);
    try {
      window.localStorage.setItem('team_ludo_player_name', name);
    } catch {
      // Ignore storage errors
    }
  };

  const handleCopy = async (kind: 'code' | 'link') => {
    if (!snapshot) return;
    const text =
      kind === 'code'
        ? snapshot.roomCode
        : `${window.location.origin}/?room=${snapshot.roomCode}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(kind);
      window.setTimeout(() => setCopiedType(null), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  // Waiting Room View (inside a room before match starts)
  if (snapshot && myColor) {
    const humanCount = TURN_ORDER.filter(
      (c) => snapshot.seats[c].occupied && !snapshot.seats[c].isBot
    ).length;
    const isHost = snapshot.hostColor === myColor;
    const hostSeat = snapshot.seats[snapshot.hostColor];
    const canStart = isHost && humanCount >= 2 && !busy;

    return (
      <div className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-2xl bg-[#1C242E] border border-slate-700/80 rounded-2xl p-5 sm:p-7 shadow-2xl flex flex-col gap-6">
          {/* Header */}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-4">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-400 mb-1">
                <Users className="w-3.5 h-3.5" />
                <span>Private 2v2 Game Room</span>
              </div>
              <h1 className="font-display text-2xl font-bold text-white">
                Waiting for Players ({humanCount}/4)
              </h1>
              <p className="text-xs sm:text-sm text-slate-400 mt-1">
                Share the room code with friends on any computer, laptop, or phone.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${
                  connected
                    ? 'bg-emerald-950/50 border-emerald-700/60 text-emerald-300'
                    : 'bg-amber-950/50 border-amber-700/60 text-amber-300'
                }`}
              >
                {connected ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
                {connected ? 'Connected' : 'Reconnecting…'}
              </span>
              <button
                type="button"
                onClick={onLeaveRoom}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-200 flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Leave</span>
              </button>
            </div>
          </div>

          {/* Room Code Banner */}
          <div className="bg-[#141A21] border border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold block">
                Room Code
              </span>
              <span className="font-mono-num text-3xl sm:text-4xl font-bold tracking-[0.22em] text-amber-300">
                {snapshot.roomCode}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleCopy('code')}
                className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
              >
                {copiedType === 'code' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedType === 'code' ? 'Copied Code' : 'Copy Code'}</span>
              </button>
              <button
                type="button"
                onClick={() => handleCopy('link')}
                className="px-3.5 py-2 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-xs font-semibold text-amber-300 flex items-center gap-1.5 cursor-pointer"
              >
                {copiedType === 'link' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Share2 className="w-3.5 h-3.5" />
                )}
                <span>{copiedType === 'link' ? 'Copied Invite Link' : 'Copy Invite Link'}</span>
              </button>
            </div>
          </div>

          {/* 2v2 Teams & Seat Assignment */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {(['team1', 'team2'] as TeamId[]).map((teamId) => {
              const teamTheme = TEAM_THEME[teamId];
              const teamColors = TEAM_PLAYERS[teamId];
              return (
                <div
                  key={teamId}
                  className={`bg-[#141A21] border ${teamTheme.borderClass} rounded-xl p-4 flex flex-col gap-3`}
                >
                  <div>
                    <div className="text-sm font-semibold text-white">{teamTheme.name}</div>
                    <div className="text-xs text-slate-400">{teamTheme.subtitle}</div>
                  </div>

                  <div className="flex flex-col gap-2">
                    {teamColors.map((color) => {
                      const seat = snapshot.seats[color];
                      const pTheme = PLAYER_THEME[color];
                      const isMe = myColor === color;

                      return (
                        <div
                          key={color}
                          className={`rounded-lg p-3 border flex items-center justify-between gap-2 ${
                            isMe
                              ? 'bg-[#1C242E] border-slate-500'
                              : 'bg-[#182029] border-slate-800'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              style={{ backgroundColor: pTheme.hex }}
                              className="w-7 h-7 rounded-md flex items-center justify-center text-white text-xs font-bold shrink-0"
                            >
                              {pTheme.symbol}
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-100">
                                <span>{pTheme.name}</span>
                                {isMe && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-bold">
                                    YOU
                                  </span>
                                )}
                                {seat.isHost && (
                                  <span
                                    title="Room Host"
                                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 text-[10px] font-bold"
                                  >
                                    <Crown className="w-2.5 h-2.5" />
                                    HOST
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-slate-400 truncate">
                                {seat.occupied
                                  ? seat.connected
                                    ? seat.playerName
                                    : `${seat.playerName} (Disconnected)`
                                  : 'Open seat'}
                              </div>
                            </div>
                          </div>

                          {!seat.occupied && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => onSelectSeat(color)}
                              className="px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[11px] font-medium text-slate-200 cursor-pointer shrink-0"
                            >
                              Take Seat
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {error && (
            <div className="rounded-lg bg-rose-950/50 border border-rose-700/60 px-3.5 py-2.5 text-xs sm:text-sm text-rose-200">
              {error}
            </div>
          )}

          {/* Start Match Footer */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-800">
            <div className="text-xs text-slate-400">
              {humanCount < 2
                ? 'At least 2 players must join to start. Share the room code above!'
                : humanCount < 4
                ? `${humanCount} players connected. Empty seats will be filled by Server CPU if started now.`
                : 'All 4 seats filled! Ready for 4-player 2v2 Team Ludo.'}
            </div>

            {isHost ? (
              <button
                type="button"
                disabled={!canStart}
                onClick={onStartMatch}
                className={`px-5 py-2.5 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-all whitespace-nowrap shrink-0 ${
                  canStart
                    ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg cursor-pointer'
                    : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                }`}
              >
                <Play className="w-4 h-4" />
                <span>Start Match</span>
              </button>
            ) : (
              <div className="text-xs sm:text-sm font-medium text-amber-300 flex items-center gap-2">
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>Waiting for {hostSeat.playerName ?? 'Host'} to start…</span>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Entry View: Create or Join a Room
  return (
    <div className="flex-1 flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-xl bg-[#1C242E] border border-slate-700/80 rounded-2xl p-5 sm:p-7 shadow-2xl flex flex-col gap-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
              Team Ludo 2v2 Online
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Create a private room or enter a room code to play 2v2 with friends across devices.
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border shrink-0 ${
              connected
                ? 'bg-emerald-950/50 border-emerald-700/60 text-emerald-300'
                : 'bg-amber-950/50 border-amber-700/60 text-amber-300'
            }`}
          >
            {connected ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
            {connected ? 'Server Online' : 'Connecting…'}
          </span>
        </div>

        {/* Player Name Input */}
        <div className="flex flex-col gap-1.5">
          <label htmlFor="player-name" className="text-xs font-semibold text-slate-300">
            Your Name
          </label>
          <input
            id="player-name"
            type="text"
            maxLength={20}
            value={playerName}
            onChange={(e) => persistName(e.target.value)}
            placeholder="Enter your display name"
            className="w-full rounded-xl bg-[#141A21] border border-slate-700 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
          />
        </div>

        {error && (
          <div className="rounded-lg bg-rose-950/50 border border-rose-700/60 px-3.5 py-2.5 text-xs sm:text-sm text-rose-200">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Create Private Room */}
          <div className="bg-[#141A21] border border-slate-800 rounded-xl p-4 flex flex-col justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-white">Create Private Room</h2>
              <p className="text-xs text-slate-400 mt-1">
                Start a new 4-player room and get a unique code to share with friends.
              </p>
            </div>
            <button
              type="button"
              disabled={!connected || busy}
              onClick={() => onCreateRoom(playerName.trim() || 'Player 1')}
              className="w-full py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-semibold text-sm transition-colors cursor-pointer"
            >
              {busy ? 'Creating…' : 'Create Room'}
            </button>
          </div>

          {/* Join Existing Room */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onJoinRoom(joinCode.trim().toUpperCase(), playerName.trim() || 'Player');
            }}
            className="bg-[#141A21] border border-slate-800 rounded-xl p-4 flex flex-col justify-between gap-3"
          >
            <div>
              <h2 className="text-base font-semibold text-white">Join Room</h2>
              <p className="text-xs text-slate-400 mt-1">
                Enter the 6-character code from your friend.
              </p>
            </div>
            <input
              type="text"
              maxLength={8}
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder="ROOM CODE"
              aria-label="Room Code"
              className="w-full rounded-lg bg-[#1C242E] border border-slate-700 px-3 py-2 text-center font-mono-num text-base font-bold tracking-[0.18em] text-amber-300 placeholder:text-slate-500 placeholder:tracking-normal placeholder:font-sans placeholder:text-xs focus:outline-none focus:border-sky-400"
            />
            <button
              type="submit"
              disabled={!connected || busy || joinCode.trim().length < 4}
              className="w-full py-2.5 px-4 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:bg-slate-800 disabled:text-slate-500 text-white font-semibold text-sm transition-colors cursor-pointer"
            >
              {busy ? 'Joining…' : 'Join Room'}
            </button>
          </form>
        </div>

        {/* Local Practice Fallback */}
        <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-3">
          <span className="text-xs text-slate-400">Want to play pass-and-play on one device?</span>
          <button
            type="button"
            onClick={onPlayOffline}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-200 flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Gamepad2 className="w-3.5 h-3.5" />
            <span>Local 1-Device Mode</span>
          </button>
        </div>
      </div>
    </div>
  );
};

import React from 'react';
import { Handshake, Lock, Unlock } from 'lucide-react';
import { getTeamHomeCount, isPlayerFinished } from '../game/ludoEngine';
import { PLAYER_THEME, TEAM_THEME } from '../game/theme';
import { TEAM_PLAYERS } from '../game/boardGeometry';
import {
  DieSlot,
  PieceState,
  PlayerColor,
  PlayerControlMode,
  TeamAssistanceState,
  TeamId,
} from '../game/types';
import { RoomSeat } from '../multiplayer/types';

interface TeamScoreboardProps {
  pieces: PieceState[];
  activePlayer: PlayerColor;
  captures: Record<PlayerColor, number>;
  teamAssistance: Record<TeamId, TeamAssistanceState>;
  cooperativePool: Record<TeamId, DieSlot[]>;
  controlModes: Record<PlayerColor, PlayerControlMode>;
  onToggleControlMode: (color: PlayerColor) => void;
  onlineSeats?: Record<PlayerColor, RoomSeat> | null;
  myColor?: PlayerColor | null;
}

export const TeamScoreboard: React.FC<TeamScoreboardProps> = ({
  pieces,
  activePlayer,
  captures,
  teamAssistance,
  cooperativePool,
  controlModes,
  onToggleControlMode,
  onlineSeats = null,
  myColor = null,
}) => {
  const renderTeamBlock = (teamId: TeamId) => {
    const teamTheme = TEAM_THEME[teamId];
    const [p1, p2] = TEAM_PLAYERS[teamId];
    const teamHomeCount = getTeamHomeCount(pieces, teamId);
    const assistance = teamAssistance[teamId];
    const bankedPool = cooperativePool[teamId];

    const p1Home = pieces.filter((p) => p.color === p1 && p.progress === 56).length;
    const p2Home = pieces.filter((p) => p.color === p2 && p.progress === 56).length;

    return (
      <div
        key={teamId}
        className={`bg-[#1C242E] border ${teamTheme.borderClass} rounded-xl p-4 flex flex-col gap-3`}
      >
        <div className="flex items-baseline justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">{teamTheme.name}</h2>
            <p className="text-xs text-slate-400">{teamTheme.subtitle}</p>
          </div>
          <div className="text-right">
            <span className="text-lg font-bold text-slate-100 font-mono-num">
              {teamHomeCount}/8
            </span>
            <span className="block text-[11px] text-slate-400">Home</span>
          </div>
        </div>

        {/* 8-Piece Team Victory Progress Bar */}
        <div
          className="grid grid-cols-8 gap-1.5"
          aria-label={`${teamTheme.name} progress: ${teamHomeCount} of 8 home`}
        >
          {Array.from({ length: 4 }).map((_, idx) => (
            <span
              key={`${p1}-pip-${idx}`}
              style={{
                backgroundColor: idx < p1Home ? PLAYER_THEME[p1].hex : '#2A3441',
              }}
              className="h-2 rounded-sm transition-colors duration-200"
            />
          ))}
          {Array.from({ length: 4 }).map((_, idx) => (
            <span
              key={`${p2}-pip-${idx}`}
              style={{
                backgroundColor: idx < p2Home ? PLAYER_THEME[p2].hex : '#2A3441',
              }}
              className="h-2 rounded-sm transition-colors duration-200"
            />
          ))}
        </div>

        {/* Team Assistance Status Strip */}
        {assistance.status !== 'none' && (
          <div
            className={`rounded-lg px-2.5 py-2 border text-xs flex flex-col gap-1 ${
              assistance.status === 'active'
                ? 'bg-emerald-950/35 border-emerald-700/50 text-emerald-300'
                : 'bg-amber-950/30 border-amber-700/40 text-amber-200'
            }`}
          >
            <div className="flex items-center gap-1.5 font-semibold">
              <Handshake className="w-3.5 h-3.5 shrink-0" />
              <span>
                {assistance.status === 'active'
                  ? 'TEAM ASSISTANCE ACTIVATED'
                  : 'Waiting for SIX to Assist'}
              </span>
            </div>
            {assistance.status === 'active' && assistance.beneficiaryColor && (
              <div className="text-[11px] text-slate-300">
                {PLAYER_THEME[assistance.helperColor!].name} assists{' '}
                {PLAYER_THEME[assistance.beneficiaryColor].name}
                {bankedPool.length > 0 && (
                  <span className="font-mono-num text-emerald-300">
                    {' '}
                    · Queued: [{bankedPool.map((d) => d.value).join(', ')}]
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        {/* Teammate Rows */}
        <div className="divide-y divide-slate-800/90">
          {[p1, p2].map((color) => {
            const pTheme = PLAYER_THEME[color];
            const playerPieces = pieces.filter((p) => p.color === color);
            const inBase = playerPieces.filter((p) => p.progress === -1).length;
            const onTrack = playerPieces.filter(
              (p) => p.progress >= 0 && p.progress <= 55
            ).length;
            const inHome = playerPieces.filter((p) => p.progress === 56).length;
            const finished = isPlayerFinished(pieces, color);
            const isTurn = activePlayer === color;
            const mode = controlModes[color];
            const captureCount = captures[color] ?? 0;
            const homeUnlocked = captureCount >= 1;
            const isHelper = assistance.helperColor === color;
            const seat = onlineSeats ? onlineSeats[color] : null;
            const isMe = myColor === color;

            return (
              <div
                key={color}
                className={`py-2.5 first:pt-1 last:pb-0 flex items-start justify-between gap-2 transition-opacity ${
                  finished ? 'opacity-90' : ''
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <span
                    style={{
                      backgroundColor: pTheme.hex,
                      boxShadow: isTurn
                        ? `0 0 0 2px #1C242E, 0 0 0 4px ${pTheme.borderHex}`
                        : undefined,
                    }}
                    className="w-6 h-6 mt-0.5 rounded-md flex items-center justify-center text-white text-xs font-bold shrink-0"
                  >
                    {pTheme.symbol}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-100">
                      <span>{pTheme.name}</span>
                      {isMe && (
                        <span className="px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 text-[10px] font-bold">
                          YOU
                        </span>
                      )}
                      {isTurn && (
                        <span className="text-[11px] font-medium text-amber-300">· Turn</span>
                      )}
                    </div>
                    {seat && (
                      <div className="text-[11px] text-slate-300 truncate">
                        {seat.playerName ?? pTheme.name}
                      </div>
                    )}

                    {finished ? (
                      <div className="text-[11px] font-medium text-emerald-400">
                        All Pieces Completed
                        {isHelper && assistance.status === 'waiting_for_six'
                          ? ' · Waiting for SIX'
                          : isHelper && assistance.status === 'active'
                          ? ' · Assisting'
                          : ''}
                      </div>
                    ) : (
                      <>
                        <div className="text-[11px] text-slate-400 font-mono-num">
                          Base {inBase} · Track {onTrack} · Home {inHome}
                        </div>
                        <div
                          className={`mt-0.5 flex items-center gap-1 text-[11px] font-medium ${
                            homeUnlocked ? 'text-emerald-400' : 'text-amber-300/90'
                          }`}
                        >
                          {homeUnlocked ? (
                            <>
                              <Unlock className="w-3 h-3 shrink-0" aria-hidden="true" />
                              <span>
                                Home Path Unlocked
                                {captureCount > 1 ? ` · ${captureCount} Captures` : ''}
                              </span>
                            </>
                          ) : (
                            <>
                              <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
                              <span className="font-mono-num">Captures: 0/1</span>
                            </>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {seat ? (
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border whitespace-nowrap shrink-0 ${
                      seat.isBot
                        ? 'border-slate-700 bg-[#141A21] text-slate-400'
                        : seat.connected
                        ? 'border-emerald-700/60 bg-emerald-950/40 text-emerald-300'
                        : 'border-rose-700/60 bg-rose-950/40 text-rose-300'
                    }`}
                  >
                    {seat.isBot ? 'CPU' : seat.connected ? 'Online' : 'Offline'}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => onToggleControlMode(color)}
                    title={`Switch ${pTheme.name} between Human and CPU`}
                    className="px-2.5 py-1 rounded-md text-[11px] font-medium border border-slate-700 bg-[#141A21] text-slate-300 hover:text-white hover:border-slate-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {mode === 'human' ? 'Human' : 'CPU'}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-3">
      {renderTeamBlock('team1')}
      {renderTeamBlock('team2')}
    </div>
  );
};

import React from 'react';
import { RotateCcw, Trophy } from 'lucide-react';
import { TEAM_PLAYERS } from '../game/boardGeometry';
import { PLAYER_THEME, TEAM_THEME } from '../game/theme';
import { MatchStats, TeamId } from '../game/types';

interface VictoryModalProps {
  winnerTeam: TeamId | null;
  stats: MatchStats;
  turnNumber: number;
  onPlayAgain: () => void;
  onlineMode?: boolean;
  canRestartOnline?: boolean;
  onLeaveRoom?: () => void;
}

export const VictoryModal: React.FC<VictoryModalProps> = ({
  winnerTeam,
  stats,
  turnNumber,
  onPlayAgain,
  onlineMode = false,
  canRestartOnline = true,
  onLeaveRoom,
}) => {
  if (!winnerTeam) return null;

  const teamTheme = TEAM_THEME[winnerTeam];
  const [p1, p2] = TEAM_PLAYERS[winnerTeam];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="victory-title"
    >
      <div className="bg-[#1C242E] border border-slate-700 rounded-2xl max-w-md w-full p-6 text-center shadow-2xl">
        <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center">
          <Trophy className="w-7 h-7 text-amber-400" />
        </div>

        <h2 id="victory-title" className="font-display text-2xl font-bold text-white mb-1">
          {teamTheme.name} Wins!
        </h2>
        <p className="text-sm text-slate-300 mb-5">
          {PLAYER_THEME[p1].name} and {PLAYER_THEME[p2].name} brought all 8 pieces safely into Home
          in {turnNumber} turns.
        </p>

        <div className="bg-[#141A21] border border-slate-800 rounded-xl p-4 mb-6 text-left">
          <div className="text-xs font-semibold text-slate-400 mb-2.5">Match Summary</div>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <span className="text-slate-400 block">Total Rolls</span>
              <span className="text-base font-bold text-white font-mono-num">{stats.rolls}</span>
            </div>
            <div>
              <span className="text-slate-400 block">Team Captures</span>
              <span className="text-base font-bold text-white font-mono-num">
                {stats.captures[p1] + stats.captures[p2]}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block">{PLAYER_THEME[p1].name} Blockades</span>
              <span className="text-base font-bold text-white font-mono-num">
                {stats.blockadesFormed[p1]}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block">{PLAYER_THEME[p2].name} Blockades</span>
              <span className="text-base font-bold text-white font-mono-num">
                {stats.blockadesFormed[p2]}
              </span>
            </div>
          </div>
        </div>

        {onlineMode ? (
          <div className="flex flex-col gap-2.5">
            {canRestartOnline ? (
              <button
                type="button"
                onClick={onPlayAgain}
                className="w-full py-3 px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 whitespace-nowrap transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Play Rematch</span>
              </button>
            ) : (
              <div className="w-full py-3 px-4 rounded-xl bg-[#141A21] border border-slate-700 text-slate-300 text-xs sm:text-sm font-medium">
                Waiting for the room host to start a rematch…
              </div>
            )}
            {onLeaveRoom && (
              <button
                type="button"
                onClick={onLeaveRoom}
                className="w-full py-2.5 px-5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-medium text-sm transition-colors cursor-pointer"
              >
                Leave Room
              </button>
            )}
          </div>
        ) : (
          <button
            type="button"
            onClick={onPlayAgain}
            className="w-full py-3 px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 whitespace-nowrap transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Play Again</span>
          </button>
        )}
      </div>
    </div>
  );
};

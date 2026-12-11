import React, { useMemo, useState } from 'react';
import { Lock, Shield, Star } from 'lucide-react';
import {
  BASE_SLOT_POSITIONS,
  getPieceCellKey,
  getProgressCenterCoord,
  HOME_COLUMN_COORDS,
  MAIN_TRACK_COORDS,
  STAR_SAFE_INDICES,
  START_TRACK_INDEX,
} from '../game/boardGeometry';
import { getBlockades } from '../game/ludoEngine';
import { PLAYER_THEME } from '../game/theme';
import { LegalMove, PieceState, PlayerColor } from '../game/types';

interface LudoBoardProps {
  pieces: PieceState[];
  activePlayer: PlayerColor;
  captures: Record<PlayerColor, number>;
  legalMoves: LegalMove[];
  isAnimating: boolean;
  animatingPieceId: string | null;
  animatingProgress: number | null;
  onSelectMove: (moveId: string) => void;
}

const STACK_OFFSETS: Record<number, { dx: number; dy: number; scale: number }[]> = {
  1: [{ dx: 0, dy: 0, scale: 1 }],
  2: [
    { dx: -0.18, dy: -0.12, scale: 0.78 },
    { dx: 0.18, dy: 0.12, scale: 0.78 },
  ],
  3: [
    { dx: -0.19, dy: -0.16, scale: 0.72 },
    { dx: 0.19, dy: -0.16, scale: 0.72 },
    { dx: 0, dy: 0.18, scale: 0.72 },
  ],
  4: [
    { dx: -0.19, dy: -0.18, scale: 0.68 },
    { dx: 0.19, dy: -0.18, scale: 0.68 },
    { dx: -0.19, dy: 0.18, scale: 0.68 },
    { dx: 0.19, dy: 0.18, scale: 0.68 },
  ],
};

function getStackOffset(indexInCell: number, totalInCell: number) {
  if (totalInCell <= 1) return { dx: 0, dy: 0, scale: 1 };
  if (totalInCell <= 4) return STACK_OFFSETS[totalInCell][indexInCell];
  const angle = (indexInCell / totalInCell) * Math.PI * 2;
  return {
    dx: Math.cos(angle) * 0.22,
    dy: Math.sin(angle) * 0.22,
    scale: 0.62,
  };
}

export const LudoBoard: React.FC<LudoBoardProps> = ({
  pieces,
  activePlayer,
  captures,
  legalMoves,
  isAnimating,
  animatingPieceId,
  animatingProgress,
  onSelectMove,
}) => {
  const [hoveredPieceId, setHoveredPieceId] = useState<string | null>(null);

  const legalMoveMap = useMemo(() => {
    const map = new Map<string, LegalMove>();
    for (const move of legalMoves) {
      map.set(move.pieceId, move);
    }
    return map;
  }, [legalMoves]);

  const effectivePieces = useMemo(() => {
    if (!animatingPieceId || animatingProgress === null) return pieces;
    return pieces.map((p) =>
      p.id === animatingPieceId ? { ...p, progress: animatingProgress } : p
    );
  }, [pieces, animatingPieceId, animatingProgress]);

  const blockades = useMemo(() => getBlockades(pieces), [pieces]);

  // Group pieces sharing the same square so we can fan them out neatly without overlapping
  const cellGroups = useMemo(() => {
    const groups = new Map<string, PieceState[]>();
    for (const piece of effectivePieces) {
      const key = getPieceCellKey(piece);
      const list = groups.get(key);
      if (list) {
        list.push(piece);
      } else {
        groups.set(key, [piece]);
      }
    }
    return groups;
  }, [effectivePieces]);

  // Destination preview when hovering a legal piece (or auto-preview if exactly 1 legal move)
  const previewMove = useMemo(() => {
    if (hoveredPieceId && legalMoveMap.has(hoveredPieceId)) {
      return legalMoveMap.get(hoveredPieceId)!;
    }
    if (legalMoves.length === 1) {
      return legalMoves[0];
    }
    return null;
  }, [hoveredPieceId, legalMoveMap, legalMoves]);

  const previewCoord = useMemo(() => {
    if (!previewMove) return null;
    const piece = pieces.find((p) => p.id === previewMove.pieceId);
    if (!piece) return null;
    return getProgressCenterCoord(piece.color, piece.index, previewMove.targetProgress);
  }, [previewMove, pieces]);

  const homeCounts = useMemo(() => {
    const counts: Record<PlayerColor, number> = { red: 0, green: 0, yellow: 0, blue: 0 };
    for (const p of effectivePieces) {
      if (p.progress === 56) counts[p.color] += 1;
    }
    return counts;
  }, [effectivePieces]);

  const renderBaseCorner = (
    color: PlayerColor,
    gridAreaStyle: React.CSSProperties,
    cornerLabel: string
  ) => {
    const theme = PLAYER_THEME[color];
    const isActive = activePlayer === color;
    return (
      <div
        key={`base-${color}`}
        style={{
          ...gridAreaStyle,
          backgroundColor: theme.hex,
        }}
        className="relative p-2 sm:p-3 border border-[#D4CCC0] flex items-center justify-center"
      >
        {/* Active player corner indicator */}
        {isActive && (
          <div
            className="absolute inset-1 rounded-xl border-2 border-white/90 pointer-events-none shadow-[inset_0_0_16px_rgba(255,255,255,0.35)]"
            aria-hidden="true"
          />
        )}

        {/* Inner ivory courtyard */}
        <div className="w-full h-full bg-[#FAF6EE] rounded-xl shadow-inner border border-black/10 relative flex flex-col justify-between p-1.5 sm:p-2">
          <div className="flex items-center justify-between px-1">
            <span
              className="text-[10px] sm:text-xs font-bold tracking-tight"
              style={{ color: theme.darkHex }}
            >
              {cornerLabel}
            </span>
            <span
              className="text-[10px] sm:text-xs font-semibold"
              style={{ color: theme.darkHex }}
            >
              {theme.symbol}
            </span>
          </div>
          <span
            className="text-[9px] sm:text-[10px] font-medium px-1 opacity-80"
            style={{ color: theme.darkHex }}
          >
            {theme.teamLabel}
          </span>
        </div>
      </div>
    );
  };

  // Precompute special track cell lookup
  const startCellByTrackIndex = new Map<number, PlayerColor>([
    [START_TRACK_INDEX.red, 'red'],
    [START_TRACK_INDEX.green, 'green'],
    [START_TRACK_INDEX.yellow, 'yellow'],
    [START_TRACK_INDEX.blue, 'blue'],
  ]);
  const starSafeSet = new Set<number>(STAR_SAFE_INDICES);

  return (
    <div className="relative w-full max-w-[660px] mx-auto select-none">
      {/* Outer walnut tabletop frame */}
      <div className="rounded-2xl p-2 sm:p-3 bg-[#261E18] border border-[#3E3228] shadow-[0_20px_50px_rgba(0,0,0,0.55)]">
        {/* 15x15 Ludo Board Grid */}
        <div className="relative w-full aspect-square bg-[#FAF6EE] rounded-xl overflow-hidden border border-[#C7BEB0]">
          {/* Base Grid Layer */}
          <div
            className="grid w-full h-full"
            style={{
              gridTemplateColumns: 'repeat(15, minmax(0, 1fr))',
              gridTemplateRows: 'repeat(15, minmax(0, 1fr))',
            }}
          >
            {/* 4 Corner Bases */}
            {renderBaseCorner('red', { gridColumn: '1 / 7', gridRow: '1 / 7' }, 'Red')}
            {renderBaseCorner('green', { gridColumn: '10 / 16', gridRow: '1 / 7' }, 'Green')}
            {renderBaseCorner('yellow', { gridColumn: '10 / 16', gridRow: '10 / 16' }, 'Yellow')}
            {renderBaseCorner('blue', { gridColumn: '1 / 7', gridRow: '10 / 16' }, 'Blue')}

            {/* Central 3x3 Home Area */}
            <div
              style={{ gridColumn: '7 / 10', gridRow: '7 / 10' }}
              className="relative border border-[#C7BEB0] overflow-hidden bg-[#FAF6EE]"
            >
              <svg viewBox="0 0 100 100" className="w-full h-full block">
                {/* Left Triangle: Red */}
                <polygon
                  points="0,0 50,50 0,100"
                  fill={PLAYER_THEME.red.hex}
                  stroke="#FAF6EE"
                  strokeWidth="1.5"
                />
                {/* Top Triangle: Green */}
                <polygon
                  points="0,0 100,0 50,50"
                  fill={PLAYER_THEME.green.hex}
                  stroke="#FAF6EE"
                  strokeWidth="1.5"
                />
                {/* Right Triangle: Yellow */}
                <polygon
                  points="100,0 100,100 50,50"
                  fill={PLAYER_THEME.yellow.hex}
                  stroke="#FAF6EE"
                  strokeWidth="1.5"
                />
                {/* Bottom Triangle: Blue */}
                <polygon
                  points="0,100 100,100 50,50"
                  fill={PLAYER_THEME.blue.hex}
                  stroke="#FAF6EE"
                  strokeWidth="1.5"
                />
                {/* Center Medallion */}
                <circle
                  cx="50"
                  cy="50"
                  r="14"
                  fill="#FAF6EE"
                  stroke="#261E18"
                  strokeWidth="2"
                />
                <text
                  x="50"
                  y="53.5"
                  textAnchor="middle"
                  fontSize="9"
                  fontWeight="700"
                  fill="#261E18"
                >
                  HOME
                </text>
              </svg>

              {/* Finished counts per triangle */}
              {homeCounts.red > 0 && (
                <span className="absolute left-1.5 top-1/2 -translate-y-1/2 text-[10px] sm:text-xs font-bold text-white drop-shadow font-mono-num">
                  {homeCounts.red}
                </span>
              )}
              {homeCounts.green > 0 && (
                <span className="absolute top-1 left-1/2 -translate-x-1/2 text-[10px] sm:text-xs font-bold text-white drop-shadow font-mono-num">
                  {homeCounts.green}
                </span>
              )}
              {homeCounts.yellow > 0 && (
                <span className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[10px] sm:text-xs font-bold text-white drop-shadow font-mono-num">
                  {homeCounts.yellow}
                </span>
              )}
              {homeCounts.blue > 0 && (
                <span className="absolute bottom-1 left-1/2 -translate-x-1/2 text-[10px] sm:text-xs font-bold text-white drop-shadow font-mono-num">
                  {homeCounts.blue}
                </span>
              )}
            </div>

            {/* 52 Main Track Squares */}
            {MAIN_TRACK_COORDS.map((coord, trackIdx) => {
              const startColor = startCellByTrackIndex.get(trackIdx);
              const isStarSafe = starSafeSet.has(trackIdx);
              const isHighlightedPath = previewMove?.pathTrackIndices.includes(trackIdx) ?? false;

              let bgStyle: React.CSSProperties = {};
              if (startColor) {
                bgStyle = { backgroundColor: PLAYER_THEME[startColor].hex };
              } else if (isStarSafe) {
                bgStyle = { backgroundColor: '#EFE7D6' };
              }

              return (
                <div
                  key={`track-${trackIdx}`}
                  style={{
                    gridColumn: coord.col + 1,
                    gridRow: coord.row + 1,
                    ...bgStyle,
                  }}
                  className="relative border-[0.5px] border-[#D4CCC0] flex items-center justify-center"
                >
                  {startColor && (
                    <Star
                      className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-white/90"
                      fill="rgba(255,255,255,0.3)"
                      strokeWidth={2.2}
                    />
                  )}
                  {isStarSafe && (
                    <Star
                      className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-700/80"
                      fill="rgba(217, 119, 6, 0.2)"
                      strokeWidth={2}
                    />
                  )}
                  {isHighlightedPath && (
                    <div
                      className="absolute inset-0.5 rounded-sm bg-slate-900/15 pointer-events-none"
                      aria-hidden="true"
                    />
                  )}
                </div>
              );
            })}

            {/* 20 Home Column Squares (5 per color) */}
            {(Object.keys(HOME_COLUMN_COORDS) as PlayerColor[]).map((color) => {
              const isLocked = (captures[color] ?? 0) < 1;
              return HOME_COLUMN_COORDS[color].map((coord, idx) => (
                <div
                  key={`homecol-${color}-${idx}`}
                  title={
                    isLocked && idx === 0
                      ? `${PLAYER_THEME[color].name} Home Path Locked — Capture 1 opponent to unlock`
                      : undefined
                  }
                  style={{
                    gridColumn: coord.col + 1,
                    gridRow: coord.row + 1,
                    backgroundColor: PLAYER_THEME[color].tintHex,
                  }}
                  className="relative border-[0.5px] border-[#D4CCC0] flex items-center justify-center"
                >
                  {isLocked && idx === 0 ? (
                    <Lock
                      className="w-3 h-3 sm:w-3.5 sm:h-3.5 opacity-80"
                      style={{ color: PLAYER_THEME[color].darkHex }}
                      strokeWidth={2.4}
                    />
                  ) : (
                    <div
                      className={`w-1.5 h-1.5 rounded-full ${isLocked ? 'opacity-25' : 'opacity-65'}`}
                      style={{ backgroundColor: PLAYER_THEME[color].hex }}
                    />
                  )}
                </div>
              ));
            })}
          </div>

          {/* Base Slot Sockets Overlay */}
          <div className="absolute inset-0 pointer-events-none">
            {(Object.keys(BASE_SLOT_POSITIONS) as PlayerColor[]).map((color) =>
              BASE_SLOT_POSITIONS[color].map((pos, idx) => (
                <div
                  key={`socket-${color}-${idx}`}
                  style={{
                    left: `${(pos.x / 15) * 100}%`,
                    top: `${(pos.y / 15) * 100}%`,
                    width: `${(1.18 / 15) * 100}%`,
                    height: `${(1.18 / 15) * 100}%`,
                    borderColor: PLAYER_THEME[color].borderHex,
                    backgroundColor: PLAYER_THEME[color].tintHex,
                  }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 shadow-inner opacity-90"
                />
              ))
            )}
          </div>

          {/* Active Blockades Visual Layer */}
          <div className="absolute inset-0 pointer-events-none z-10">
            {blockades.map((blockade) => {
              const coord = MAIN_TRACK_COORDS[blockade.trackIndex];
              const theme = PLAYER_THEME[blockade.color];
              const left = `${((coord.col + 0.5) / 15) * 100}%`;
              const top = `${((coord.row + 0.5) / 15) * 100}%`;
              return (
                <div
                  key={`blockade-${blockade.trackIndex}-${blockade.color}`}
                  style={{
                    left,
                    top,
                    width: `${(1 / 15) * 100}%`,
                    height: `${(1 / 15) * 100}%`,
                    borderColor: theme.hex,
                  }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 border-[2.5px] rounded-md bg-black/10 shadow-[inset_0_0_8px_rgba(0,0,0,0.2)]"
                  title={`${theme.name} Blockade (${theme.teamLabel})`}
                >
                  <div
                    style={{ backgroundColor: theme.darkHex }}
                    className="absolute -top-1.5 -right-1.5 px-1 py-0.2 rounded text-[8px] sm:text-[9px] font-bold text-white flex items-center gap-0.5 shadow-sm border border-white/80 leading-tight"
                  >
                    <Shield className="w-2 h-2 sm:w-2.5 sm:h-2.5" />
                    <span>×{blockade.pieceIds.length}</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Destination Preview Ring */}
          {previewCoord && previewMove && !isAnimating && (
            <div
              style={{
                left: `${(previewCoord.x / 15) * 100}%`,
                top: `${(previewCoord.y / 15) * 100}%`,
                width: `${(0.95 / 15) * 100}%`,
                height: `${(0.95 / 15) * 100}%`,
              }}
              className={`absolute -translate-x-1/2 -translate-y-1/2 z-20 pointer-events-none rounded-full border-[3px] animate-ping ${
                previewMove.wouldCapturePieceIds.length > 0
                  ? 'border-red-600 bg-red-500/20'
                  : previewMove.wouldFinish
                  ? 'border-amber-500 bg-amber-400/25'
                  : 'border-slate-900 bg-slate-900/15'
              }`}
            />
          )}

          {/* Animated Pieces Layer */}
          <div className="absolute inset-0 z-30 pointer-events-none">
            {effectivePieces.map((piece) => {
              // Hide finished pieces inside the home triangle once counted, OR keep a neat micro-badge?
              // Keeping them cleanly positioned inside their home triangle shows all 16 pieces!
              const center = getProgressCenterCoord(piece.color, piece.index, piece.progress);
              const cellKey = getPieceCellKey(piece);
              const siblings = cellGroups.get(cellKey) ?? [piece];
              const indexInCell = siblings.findIndex((p) => p.id === piece.id);
              const offset = getStackOffset(indexInCell, siblings.length);

              const x = center.x + offset.dx;
              const y = center.y + offset.dy;

              const theme = PLAYER_THEME[piece.color];
              const legalMove = !isAnimating ? legalMoveMap.get(piece.id) : undefined;
              const isLegal = legalMove !== undefined;
              const isBeingAnimated = animatingPieceId === piece.id;

              return (
                <button
                  key={piece.id}
                  type="button"
                  disabled={!isLegal}
                  onClick={() => legalMove && onSelectMove(legalMove.id)}
                  onMouseEnter={() => isLegal && setHoveredPieceId(piece.id)}
                  onMouseLeave={() => setHoveredPieceId(null)}
                  aria-label={`${theme.name} piece ${piece.index + 1}${isLegal ? ' (movable)' : ''}`}
                  style={{
                    left: `${(x / 15) * 100}%`,
                    top: `${(y / 15) * 100}%`,
                    width: `${(0.86 / 15) * 100}%`,
                    height: `${(0.86 / 15) * 100}%`,
                    transform: `translate(-50%, -50%) scale(${isBeingAnimated ? 1.16 : offset.scale})`,
                    transition:
                      'left 125ms cubic-bezier(0.22, 1, 0.36, 1), top 125ms cubic-bezier(0.22, 1, 0.36, 1), transform 140ms ease',
                    zIndex: isBeingAnimated ? 50 : isLegal ? 40 : 30 + piece.index,
                  }}
                  className={`absolute rounded-full flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                    isLegal
                      ? 'pointer-events-auto cursor-pointer'
                      : 'pointer-events-none cursor-default'
                  }`}
                >
                  {/* Extra invisible touch target for mobile accessibility when legal */}
                  {isLegal && (
                    <span className="absolute -inset-2 sm:-inset-1.5 rounded-full" aria-hidden="true" />
                  )}

                  {/* Legal move pulsing halo */}
                  {isLegal && (
                    <span
                      className="absolute -inset-1 rounded-full bg-white/95 shadow-[0_0_12px_rgba(255,255,255,0.95)] animate-piece-ready"
                      aria-hidden="true"
                    />
                  )}

                  {/* Tactile game piece token */}
                  <span
                    style={{
                      backgroundColor: theme.hex,
                      borderColor: isLegal ? '#FFFFFF' : '#FAF6EE',
                      boxShadow:
                        '0 3px 6px rgba(0,0,0,0.38), inset 0 2px 3px rgba(255,255,255,0.4)',
                    }}
                    className="relative w-full h-full rounded-full border-2 flex items-center justify-center"
                  >
                    <span className="text-[8px] sm:text-[10px] leading-none font-bold text-white drop-shadow-sm">
                      {theme.symbol}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

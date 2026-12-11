import { PieceState, PlayerColor, TeamId } from './types';

export interface GridCoord {
  row: number;
  col: number;
}

export const TURN_ORDER: PlayerColor[] = ['red', 'green', 'yellow', 'blue'];

export const TEAM_PLAYERS: Record<TeamId, [PlayerColor, PlayerColor]> = {
  team1: ['red', 'yellow'],
  team2: ['blue', 'green'],
};

export const START_TRACK_INDEX: Record<PlayerColor, number> = {
  red: 0,
  green: 13,
  yellow: 26,
  blue: 39,
};

export const STAR_SAFE_INDICES: number[] = [8, 21, 34, 47];
export const START_SAFE_INDICES: number[] = [0, 13, 26, 39];
export const SAFE_TRACK_INDICES = new Set<number>([
  ...START_SAFE_INDICES,
  ...STAR_SAFE_INDICES,
]);

/**
 * 52-square outer track clockwise on a 15x15 grid (rows 0..14, cols 0..14).
 * Index 0 is Red's start square at (6, 1).
 */
export const MAIN_TRACK_COORDS: GridCoord[] = [
  // Red arm top row moving right (0..4)
  { row: 6, col: 1 }, // 0: Red start (Safe)
  { row: 6, col: 2 },
  { row: 6, col: 3 },
  { row: 6, col: 4 },
  { row: 6, col: 5 },
  // Top arm left col moving up (5..10)
  { row: 5, col: 6 },
  { row: 4, col: 6 },
  { row: 3, col: 6 },
  { row: 2, col: 6 }, // 8: Star safe
  { row: 1, col: 6 },
  { row: 0, col: 6 },
  // Top edge turn (11..12)
  { row: 0, col: 7 }, // 11: Green home entrance
  { row: 0, col: 8 },
  // Top arm right col moving down (13..17)
  { row: 1, col: 8 }, // 13: Green start (Safe)
  { row: 2, col: 8 },
  { row: 3, col: 8 },
  { row: 4, col: 8 },
  { row: 5, col: 8 },
  // Right arm top row moving right (18..23)
  { row: 6, col: 9 },
  { row: 6, col: 10 },
  { row: 6, col: 11 },
  { row: 6, col: 12 }, // 21: Star safe
  { row: 6, col: 13 },
  { row: 6, col: 14 },
  // Right edge turn (24..25)
  { row: 7, col: 14 }, // 24: Yellow home entrance
  { row: 8, col: 14 },
  // Right arm bottom row moving left (26..30)
  { row: 8, col: 13 }, // 26: Yellow start (Safe)
  { row: 8, col: 12 },
  { row: 8, col: 11 },
  { row: 8, col: 10 },
  { row: 8, col: 9 },
  // Bottom arm right col moving down (31..36)
  { row: 9, col: 8 },
  { row: 10, col: 8 },
  { row: 11, col: 8 },
  { row: 12, col: 8 }, // 34: Star safe
  { row: 13, col: 8 },
  { row: 14, col: 8 },
  // Bottom edge turn (37..38)
  { row: 14, col: 7 }, // 37: Blue home entrance
  { row: 14, col: 6 },
  // Bottom arm left col moving up (39..43)
  { row: 13, col: 6 }, // 39: Blue start (Safe)
  { row: 12, col: 6 },
  { row: 11, col: 6 },
  { row: 10, col: 6 },
  { row: 9, col: 6 },
  // Left arm bottom row moving left (44..49)
  { row: 8, col: 5 },
  { row: 8, col: 4 },
  { row: 8, col: 3 },
  { row: 8, col: 2 }, // 47: Star safe
  { row: 8, col: 1 },
  { row: 8, col: 0 },
  // Left edge turn (50..51)
  { row: 7, col: 0 }, // 50: Red home entrance
  { row: 6, col: 0 },
];

export const HOME_COLUMN_COORDS: Record<PlayerColor, GridCoord[]> = {
  red: [
    { row: 7, col: 1 },
    { row: 7, col: 2 },
    { row: 7, col: 3 },
    { row: 7, col: 4 },
    { row: 7, col: 5 },
  ],
  green: [
    { row: 1, col: 7 },
    { row: 2, col: 7 },
    { row: 3, col: 7 },
    { row: 4, col: 7 },
    { row: 5, col: 7 },
  ],
  yellow: [
    { row: 7, col: 13 },
    { row: 7, col: 12 },
    { row: 7, col: 11 },
    { row: 7, col: 10 },
    { row: 7, col: 9 },
  ],
  blue: [
    { row: 13, col: 7 },
    { row: 12, col: 7 },
    { row: 11, col: 7 },
    { row: 10, col: 7 },
    { row: 9, col: 7 },
  ],
};

/**
 * Fractional grid coordinates (in 0..15 space, center of slots) for pieces resting inside each 6x6 base.
 */
export const BASE_SLOT_POSITIONS: Record<PlayerColor, { x: number; y: number }[]> = {
  red: [
    { x: 2.0, y: 2.0 },
    { x: 4.0, y: 2.0 },
    { x: 2.0, y: 4.0 },
    { x: 4.0, y: 4.0 },
  ],
  green: [
    { x: 11.0, y: 2.0 },
    { x: 13.0, y: 2.0 },
    { x: 11.0, y: 4.0 },
    { x: 13.0, y: 4.0 },
  ],
  yellow: [
    { x: 11.0, y: 11.0 },
    { x: 13.0, y: 11.0 },
    { x: 11.0, y: 13.0 },
    { x: 13.0, y: 13.0 },
  ],
  blue: [
    { x: 2.0, y: 11.0 },
    { x: 4.0, y: 11.0 },
    { x: 2.0, y: 13.0 },
    { x: 4.0, y: 13.0 },
  ],
};

/**
 * Center positions inside each player's home triangle (cells 6..9 x 6..9).
 */
export const HOME_GOAL_POSITIONS: Record<PlayerColor, { x: number; y: number }> = {
  red: { x: 6.62, y: 7.5 },
  green: { x: 7.5, y: 6.62 },
  yellow: { x: 8.38, y: 7.5 },
  blue: { x: 7.5, y: 8.38 },
};

export function getTeamForColor(color: PlayerColor): TeamId {
  return color === 'red' || color === 'yellow' ? 'team1' : 'team2';
}

export function getTeammateColor(color: PlayerColor): PlayerColor {
  switch (color) {
    case 'red':
      return 'yellow';
    case 'yellow':
      return 'red';
    case 'blue':
      return 'green';
    case 'green':
      return 'blue';
  }
}

export function getTrackIndex(color: PlayerColor, progress: number): number | null {
  if (progress < 0 || progress > 50) return null;
  return (START_TRACK_INDEX[color] + progress) % 52;
}

export function getProgressCenterCoord(
  color: PlayerColor,
  pieceIndex: number,
  progress: number
): { x: number; y: number } {
  if (progress < 0) {
    return BASE_SLOT_POSITIONS[color][pieceIndex];
  }
  if (progress <= 50) {
    const trackIdx = getTrackIndex(color, progress)!;
    const cell = MAIN_TRACK_COORDS[trackIdx];
    return { x: cell.col + 0.5, y: cell.row + 0.5 };
  }
  if (progress <= 55) {
    const cell = HOME_COLUMN_COORDS[color][progress - 51];
    return { x: cell.col + 0.5, y: cell.row + 0.5 };
  }
  return HOME_GOAL_POSITIONS[color];
}

/**
 * Computes a clean spatial key for grouping stacked pieces that share the exact same board square.
 */
export function getPieceCellKey(piece: PieceState): string {
  if (piece.progress < 0) {
    return `base-${piece.color}-${piece.index}`;
  }
  if (piece.progress <= 50) {
    return `track-${getTrackIndex(piece.color, piece.progress)}`;
  }
  if (piece.progress <= 55) {
    return `homecol-${piece.color}-${piece.progress}`;
  }
  return `goal-${piece.color}`;
}

import {
  getTeamForColor,
  getTeammateColor,
  getTrackIndex,
  SAFE_TRACK_INDICES,
  START_TRACK_INDEX,
  TURN_ORDER,
} from './boardGeometry';
import {
  BlockadeInfo,
  DieSlot,
  GameState,
  LegalMove,
  MoveLogEntry,
  PieceState,
  PlayerColor,
  TeamId,
} from './types';

export const PLAYER_LABELS: Record<PlayerColor, string> = {
  red: 'Red',
  green: 'Green',
  yellow: 'Yellow',
  blue: 'Blue',
};

export const TEAM_LABELS: Record<TeamId, string> = {
  team1: 'Team 1 (Red & Yellow)',
  team2: 'Team 2 (Blue & Green)',
};

let logCounter = 1;
function nextLogId(): number {
  logCounter += 1;
  return logCounter;
}

let dieSlotCounter = 1;
function nextDieId(): number {
  dieSlotCounter += 1;
  return dieSlotCounter;
}

export function createInitialPieces(): PieceState[] {
  const pieces: PieceState[] = [];
  for (const color of TURN_ORDER) {
    for (let index = 0; index < 4; index += 1) {
      pieces.push({
        id: `${color}-${index}`,
        color,
        index,
        progress: -1,
      });
    }
  }
  return pieces;
}

export function createInitialState(startingPlayer: PlayerColor = 'red'): GameState {
  const team = getTeamForColor(startingPlayer);
  return {
    pieces: createInitialPieces(),
    activePlayer: startingPlayer,
    phase: 'WAIT_ROLL',
    dice: null,
    lastDice: null,
    teamAssistance: {
      team1: { status: 'none', helperColor: null, beneficiaryColor: null },
      team2: { status: 'none', helperColor: null, beneficiaryColor: null },
    },
    cooperativePool: {
      team1: [],
      team2: [],
    },
    legalMoves: [],
    winnerTeam: null,
    turnNumber: 1,
    statusMessage: `${PLAYER_LABELS[startingPlayer]}'s turn — roll both dice.`,
    logs: [
      {
        id: nextLogId(),
        turnNumber: 1,
        player: startingPlayer,
        team,
        message:
          'Match started. Team 1 (Red & Yellow) vs Team 2 (Blue & Green) · 2-Dice & Assistance Rules.',
        kind: 'roll',
      },
    ],
    stats: {
      rolls: 0,
      captures: { red: 0, green: 0, yellow: 0, blue: 0 },
      blockadesFormed: { red: 0, green: 0, yellow: 0, blue: 0 },
    },
  };
}

export function isPlayerFinished(pieces: PieceState[], color: PlayerColor): boolean {
  const playerPieces = pieces.filter((p) => p.color === color);
  return playerPieces.length === 4 && playerPieces.every((p) => p.progress === 56);
}

export function getTeamHomeCount(pieces: PieceState[], team: TeamId): number {
  return pieces.filter((p) => getTeamForColor(p.color) === team && p.progress === 56).length;
}

export function getWinnerTeam(pieces: PieceState[]): TeamId | null {
  if (getTeamHomeCount(pieces, 'team1') === 8) return 'team1';
  if (getTeamHomeCount(pieces, 'team2') === 8) return 'team2';
  return null;
}

/**
 * Returns all active blockades on the 52-square main track.
 */
export function getBlockades(pieces: PieceState[]): BlockadeInfo[] {
  const grouped = new Map<string, { trackIndex: number; color: PlayerColor; pieceIds: string[] }>();

  for (const piece of pieces) {
    const trackIdx = getTrackIndex(piece.color, piece.progress);
    if (trackIdx === null) continue;
    const key = `${trackIdx}:${piece.color}`;
    const existing = grouped.get(key);
    if (existing) {
      existing.pieceIds.push(piece.id);
    } else {
      grouped.set(key, {
        trackIndex: trackIdx,
        color: piece.color,
        pieceIds: [piece.id],
      });
    }
  }

  const blockades: BlockadeInfo[] = [];
  for (const entry of grouped.values()) {
    if (entry.pieceIds.length >= 2) {
      blockades.push({
        trackIndex: entry.trackIndex,
        color: entry.color,
        team: getTeamForColor(entry.color),
        pieceIds: entry.pieceIds,
      });
    }
  }
  return blockades;
}

export function getOpposingBlockadeAt(
  trackIndex: number,
  movingColor: PlayerColor,
  blockades: BlockadeInfo[]
): BlockadeInfo | null {
  const movingTeam = getTeamForColor(movingColor);
  for (const blockade of blockades) {
    if (blockade.trackIndex === trackIndex && blockade.team !== movingTeam) {
      return blockade;
    }
  }
  return null;
}

export function getTeammateBlockadeAt(
  trackIndex: number,
  movingColor: PlayerColor,
  blockades: BlockadeInfo[]
): BlockadeInfo | null {
  const teammate = getTeammateColor(movingColor);
  for (const blockade of blockades) {
    if (blockade.trackIndex === trackIndex && blockade.color === teammate) {
      return blockade;
    }
  }
  return null;
}

export function hasUnlockedHomePath(
  captures: Record<PlayerColor, number>,
  color: PlayerColor
): boolean {
  return captures[color] >= 1;
}

/**
 * Computes legal moves for a single die slot.
 */
export function computeSingleDieMoves(
  pieces: PieceState[],
  color: PlayerColor,
  dieSlot: DieSlot,
  hasCaptured = false
): LegalMove[] {
  const dice = dieSlot.value;
  if (dieSlot.used || dice < 1 || dice > 6) return [];

  const movingTeam = getTeamForColor(color);
  const blockades = getBlockades(pieces);
  const playerPieces = pieces.filter((p) => p.color === color);
  const moves: LegalMove[] = [];

  for (const piece of playerPieces) {
    if (piece.progress === 56) continue;

    if (piece.progress === -1) {
      if (dice !== 6) continue;
      const startTrack = START_TRACK_INDEX[color];
      if (getOpposingBlockadeAt(startTrack, color, blockades)) continue;

      const sameColorAtTarget = pieces.filter(
        (p) => p.color === color && getTrackIndex(p.color, p.progress) === startTrack
      ).length;
      const passedTeammateBlockade = getTeammateBlockadeAt(startTrack, color, blockades) !== null;

      moves.push({
        id: `${piece.id}:single:${dieSlot.id}`,
        pieceId: piece.id,
        kind: 'single',
        dieIdsUsed: [dieSlot.id],
        totalSteps: dice,
        fromProgress: -1,
        targetProgress: 0,
        fromTrackIndex: null,
        targetTrackIndex: startTrack,
        pathTrackIndices: [startTrack],
        passedTeammateBlockade,
        wouldCapturePieceIds: [],
        wouldFormBlockade: sameColorAtTarget === 1,
        wouldBreakBlockade: false,
        wouldFinish: false,
      });
      continue;
    }

    const targetProgress = piece.progress + dice;
    if (targetProgress > 56) continue;
    if (targetProgress >= 51 && !hasCaptured) continue;

    const pathTrackIndices: number[] = [];
    let blocked = false;
    let passedTeammateBlockade = false;

    for (let step = 1; step <= dice; step += 1) {
      const stepProgress = piece.progress + step;
      if (stepProgress <= 50) {
        const stepTrackIdx = getTrackIndex(color, stepProgress)!;
        pathTrackIndices.push(stepTrackIdx);
        if (getOpposingBlockadeAt(stepTrackIdx, color, blockades)) {
          blocked = true;
          break;
        }
        if (getTeammateBlockadeAt(stepTrackIdx, color, blockades)) {
          passedTeammateBlockade = true;
        }
      }
    }

    if (blocked) continue;

    const fromTrackIndex = getTrackIndex(color, piece.progress);
    const targetTrackIndex = getTrackIndex(color, targetProgress);

    let wouldCapturePieceIds: string[] = [];
    if (targetTrackIndex !== null && !SAFE_TRACK_INDICES.has(targetTrackIndex)) {
      wouldCapturePieceIds = pieces
        .filter(
          (p) =>
            getTeamForColor(p.color) !== movingTeam &&
            getTrackIndex(p.color, p.progress) === targetTrackIndex
        )
        .map((p) => p.id);
    }

    const sameColorAtOrigin =
      fromTrackIndex !== null
        ? pieces.filter(
            (p) => p.color === color && getTrackIndex(p.color, p.progress) === fromTrackIndex
          ).length
        : 0;

    const sameColorAtTarget =
      targetTrackIndex !== null
        ? pieces.filter(
            (p) => p.color === color && getTrackIndex(p.color, p.progress) === targetTrackIndex
          ).length
        : 0;

    moves.push({
      id: `${piece.id}:single:${dieSlot.id}`,
      pieceId: piece.id,
      kind: 'single',
      dieIdsUsed: [dieSlot.id],
      totalSteps: dice,
      fromProgress: piece.progress,
      targetProgress,
      fromTrackIndex,
      targetTrackIndex,
      pathTrackIndices,
      passedTeammateBlockade,
      wouldCapturePieceIds,
      wouldFormBlockade: targetTrackIndex !== null && sameColorAtTarget === 1,
      wouldBreakBlockade: fromTrackIndex !== null && sameColorAtOrigin === 2,
      wouldFinish: targetProgress === 56,
    });
  }

  return moves;
}

/**
 * Computes legal combined moves for a specific pair of unused dice `(dieA, dieB)` on one piece.
 */
export function computeCombinedMoves(
  pieces: PieceState[],
  color: PlayerColor,
  dieA: DieSlot,
  dieB: DieSlot,
  hasCaptured = false
): LegalMove[] {
  if (dieA.used || dieB.used || dieA.id === dieB.id) return [];

  const movingTeam = getTeamForColor(color);
  const blockades = getBlockades(pieces);
  const playerPieces = pieces.filter((p) => p.color === color);
  const moves: LegalMove[] = [];
  const totalSum = dieA.value + dieB.value;
  const pairKey = `${dieA.id}+${dieB.id}`;

  for (const piece of playerPieces) {
    if (piece.progress === 56) continue;

    if (piece.progress === -1) {
      if (dieA.value !== 6 && dieB.value !== 6) continue;
      const advanceAfterExit = dieA.value === 6 ? dieB.value : dieA.value;
      const targetProgress = advanceAfterExit;

      const pathTrackIndices: number[] = [];
      let blocked = false;
      let passedTeammateBlockade = false;

      for (let stepProgress = 0; stepProgress <= targetProgress; stepProgress += 1) {
        const stepTrackIdx = getTrackIndex(color, stepProgress)!;
        pathTrackIndices.push(stepTrackIdx);
        if (getOpposingBlockadeAt(stepTrackIdx, color, blockades)) {
          blocked = true;
          break;
        }
        if (getTeammateBlockadeAt(stepTrackIdx, color, blockades)) {
          passedTeammateBlockade = true;
        }
      }

      if (blocked) continue;

      const targetTrackIndex = getTrackIndex(color, targetProgress)!;
      let wouldCapturePieceIds: string[] = [];
      if (!SAFE_TRACK_INDICES.has(targetTrackIndex)) {
        wouldCapturePieceIds = pieces
          .filter(
            (p) =>
              getTeamForColor(p.color) !== movingTeam &&
              getTrackIndex(p.color, p.progress) === targetTrackIndex
          )
          .map((p) => p.id);
      }

      const sameColorAtTarget = pieces.filter(
        (p) => p.color === color && getTrackIndex(p.color, p.progress) === targetTrackIndex
      ).length;

      moves.push({
        id: `${piece.id}:combined:${pairKey}`,
        pieceId: piece.id,
        kind: 'combined',
        dieIdsUsed: [dieA.id, dieB.id],
        totalSteps: totalSum,
        fromProgress: -1,
        targetProgress,
        fromTrackIndex: null,
        targetTrackIndex,
        pathTrackIndices,
        passedTeammateBlockade,
        wouldCapturePieceIds,
        wouldFormBlockade: sameColorAtTarget === 1,
        wouldBreakBlockade: false,
        wouldFinish: false,
      });
      continue;
    }

    const targetProgress = piece.progress + totalSum;
    if (targetProgress > 56) continue;
    if (targetProgress >= 51 && !hasCaptured) continue;

    const pathTrackIndices: number[] = [];
    let blocked = false;
    let passedTeammateBlockade = false;

    for (let step = 1; step <= totalSum; step += 1) {
      const stepProgress = piece.progress + step;
      if (stepProgress <= 50) {
        const stepTrackIdx = getTrackIndex(color, stepProgress)!;
        pathTrackIndices.push(stepTrackIdx);
        if (getOpposingBlockadeAt(stepTrackIdx, color, blockades)) {
          blocked = true;
          break;
        }
        if (getTeammateBlockadeAt(stepTrackIdx, color, blockades)) {
          passedTeammateBlockade = true;
        }
      }
    }

    if (blocked) continue;

    const fromTrackIndex = getTrackIndex(color, piece.progress);
    const targetTrackIndex = getTrackIndex(color, targetProgress);

    let wouldCapturePieceIds: string[] = [];
    if (targetTrackIndex !== null && !SAFE_TRACK_INDICES.has(targetTrackIndex)) {
      wouldCapturePieceIds = pieces
        .filter(
          (p) =>
            getTeamForColor(p.color) !== movingTeam &&
            getTrackIndex(p.color, p.progress) === targetTrackIndex
        )
        .map((p) => p.id);
    }

    const sameColorAtOrigin =
      fromTrackIndex !== null
        ? pieces.filter(
            (p) => p.color === color && getTrackIndex(p.color, p.progress) === fromTrackIndex
          ).length
        : 0;

    const sameColorAtTarget =
      targetTrackIndex !== null
        ? pieces.filter(
            (p) => p.color === color && getTrackIndex(p.color, p.progress) === targetTrackIndex
          ).length
        : 0;

    moves.push({
      id: `${piece.id}:combined:${pairKey}`,
      pieceId: piece.id,
      kind: 'combined',
      dieIdsUsed: [dieA.id, dieB.id],
      totalSteps: totalSum,
      fromProgress: piece.progress,
      targetProgress,
      fromTrackIndex,
      targetTrackIndex,
      pathTrackIndices,
      passedTeammateBlockade,
      wouldCapturePieceIds,
      wouldFormBlockade: targetTrackIndex !== null && sameColorAtTarget === 1,
      wouldBreakBlockade: fromTrackIndex !== null && sameColorAtOrigin === 2,
      wouldFinish: targetProgress === 56,
    });
  }

  return moves;
}

function applyMoveToPieces(pieces: PieceState[], move: LegalMove): PieceState[] {
  const capturedSet = new Set(move.wouldCapturePieceIds);
  return pieces.map((p) => {
    if (p.id === move.pieceId) {
      return { ...p, progress: move.targetProgress };
    }
    if (capturedSet.has(p.id)) {
      return { ...p, progress: -1 };
    }
    return p;
  });
}

/**
 * Computes the maximum number of dice from `remainingDice` that can legally be consumed
 * starting from `pieces` / `hasCaptured` (or terminates early if the player finishes all 4 pieces).
 */
function maxUsableDiceCount(
  pieces: PieceState[],
  color: PlayerColor,
  remainingDice: DieSlot[],
  hasCaptured: boolean
): number {
  if (remainingDice.length === 0 || isPlayerFinished(pieces, color)) {
    return 0;
  }

  let best = 0;
  const seenValues = new Set<number>();

  for (let i = 0; i < remainingDice.length; i += 1) {
    const d = remainingDice[i];
    if (seenValues.has(d.value)) continue;
    seenValues.add(d.value);

    const moves = computeSingleDieMoves(pieces, color, d, hasCaptured);
    if (moves.length === 0) continue;

    const rest = remainingDice.filter((_, idx) => idx !== i);
    for (const move of moves) {
      const nextPieces = applyMoveToPieces(pieces, move);
      const nextCaptured = hasCaptured || move.wouldCapturePieceIds.length > 0;

      // If this move finishes the player's last piece, no further dice are needed
      if (isPlayerFinished(nextPieces, color)) {
        return remainingDice.length;
      }

      const sub = 1 + maxUsableDiceCount(nextPieces, color, rest, nextCaptured);
      if (sub > best) {
        best = sub;
        if (best === remainingDice.length) return best;
      }
    }
  }

  return best;
}

/**
 * Computes all legal moves (single-die and combined 2-die pairs) for `dicePool`.
 * Enforces mandatory maximum dice usage (so a player must use all usable dice whenever
 * a legal combination exists, and cannot strand a usable die with a dead-end choice).
 */
export function computeLegalMovesForTurn(
  pieces: PieceState[],
  color: PlayerColor,
  dicePool: DieSlot[],
  hasCaptured = false
): LegalMove[] {
  const unused = dicePool.filter((d) => !d.used);
  if (unused.length === 0 || isPlayerFinished(pieces, color)) return [];

  if (unused.length === 1) {
    return computeSingleDieMoves(pieces, color, unused[0], hasCaptured);
  }

  // Gather all raw single moves and all distinct unordered pairs for combined moves
  const allSingleMoves: LegalMove[] = [];
  for (const d of unused) {
    allSingleMoves.push(...computeSingleDieMoves(pieces, color, d, hasCaptured));
  }

  const allCombinedMoves: LegalMove[] = [];
  for (let i = 0; i < unused.length; i += 1) {
    for (let j = i + 1; j < unused.length; j += 1) {
      allCombinedMoves.push(
        ...computeCombinedMoves(pieces, color, unused[i], unused[j], hasCaptured)
      );
    }
  }

  const candidateMoves = [...allSingleMoves, ...allCombinedMoves];
  if (candidateMoves.length === 0) return [];

  // Compute maximum usable dice count achievable from this state
  const targetMaxDice = maxUsableDiceCount(pieces, color, unused, hasCaptured);
  if (targetMaxDice <= 1) {
    // At most 1 die can be used anyway (only singles could possibly be valid here)
    return candidateMoves;
  }

  // Filter moves to only those that preserve achieving `targetMaxDice` (or immediately finish the player)
  const validMoves: LegalMove[] = [];
  for (const move of candidateMoves) {
    const nextPieces = applyMoveToPieces(pieces, move);
    if (isPlayerFinished(nextPieces, color)) {
      validMoves.push(move);
      continue;
    }

    const usedSet = new Set(move.dieIdsUsed);
    const remaining = unused.filter((d) => !usedSet.has(d.id));
    const nextCaptured = hasCaptured || move.wouldCapturePieceIds.length > 0;
    const totalAchievable =
      move.dieIdsUsed.length + maxUsableDiceCount(nextPieces, color, remaining, nextCaptured);

    if (totalAchievable >= targetMaxDice) {
      validMoves.push(move);
    }
  }

  return validMoves.length > 0 ? validMoves : candidateMoves;
}

/**
 * Clockwise turn rotation across all 4 seats.
 * Scheduled turns for finished players remain in rotation so they can roll for Assistance!
 */
export function getNextScheduledPlayer(currentPlayer: PlayerColor): PlayerColor {
  const idx = TURN_ORDER.indexOf(currentPlayer);
  return TURN_ORDER[(idx + 1) % TURN_ORDER.length];
}

function appendLog(logs: MoveLogEntry[], entry: MoveLogEntry): MoveLogEntry[] {
  return [entry, ...logs].slice(0, 40);
}

/**
 * Rolls two independent six-sided dice for `activePlayer`.
 * Handles:
 * - Helper waiting for SIX to activate Teammate Assistance
 * - Helper with active Assistance transferring rolled dice into team's cooperativePool (no independent move!)
 * - Beneficiary combining transferred cooperativePool dice with their own rolled dice
 * - Normal 2-dice turn
 */
export function rollDice(state: GameState, forcedValues?: [number, number]): GameState {
  if (state.phase !== 'WAIT_ROLL') {
    return state;
  }

  const d1 =
    forcedValues !== undefined ? forcedValues[0] : Math.floor(Math.random() * 6) + 1;
  const d2 =
    forcedValues !== undefined ? forcedValues[1] : Math.floor(Math.random() * 6) + 1;

  if (d1 < 1 || d1 > 6 || d2 < 1 || d2 > 6) {
    throw new Error(`Invalid dice values: [${d1}, ${d2}]`);
  }

  const active = state.activePlayer;
  const activeTeam = getTeamForColor(active);
  const assistance = state.teamAssistance[activeTeam];
  const nextStats = {
    ...state.stats,
    rolls: state.stats.rolls + 1,
  };

  // Case A: Active player has finished all 4 pieces (Helper seat)
  if (isPlayerFinished(state.pieces, active)) {
    const nextPlayer = getNextScheduledPlayer(active);

    // Subcase A1: Waiting for a SIX to activate Teammate Assistance
    if (assistance.status === 'waiting_for_six' && assistance.helperColor === active) {
      const rolledSix = d1 === 6 || d2 === 6;
      if (rolledSix) {
        const teammate = getTeammateColor(active);
        const msg = `TEAM ASSISTANCE ACTIVATED! ${PLAYER_LABELS[active]} rolled a 6 — future rolls transfer to ${PLAYER_LABELS[teammate]}.`;
        return {
          ...state,
          activePlayer: nextPlayer,
          dice: null,
          lastDice: [d1, d2],
          legalMoves: [],
          phase: 'WAIT_ROLL',
          turnNumber: state.turnNumber + 1,
          teamAssistance: {
            ...state.teamAssistance,
            [activeTeam]: {
              ...assistance,
              status: 'active',
            },
          },
          statusMessage: `${msg} ${PLAYER_LABELS[nextPlayer]}'s turn.`,
          stats: nextStats,
          logs: appendLog(state.logs, {
            id: nextLogId(),
            turnNumber: state.turnNumber,
            player: active,
            team: activeTeam,
            message: msg,
            kind: 'assistance',
          }),
        };
      }

      const msg = `${PLAYER_LABELS[active]} rolled ${d1} & ${d2} (Waiting for SIX to Assist). ${PLAYER_LABELS[nextPlayer]}'s turn.`;
      return {
        ...state,
        activePlayer: nextPlayer,
        dice: null,
        lastDice: [d1, d2],
        legalMoves: [],
        phase: 'WAIT_ROLL',
        turnNumber: state.turnNumber + 1,
        statusMessage: msg,
        stats: nextStats,
        logs: appendLog(state.logs, {
          id: nextLogId(),
          turnNumber: state.turnNumber,
          player: active,
          team: activeTeam,
          message: `${PLAYER_LABELS[active]} rolled ${d1} & ${d2} — still waiting for a 6 to activate assistance.`,
          kind: 'assistance',
        }),
      };
    }

    // Subcase A2: Assistance is ALREADY active -> transfer helper's rolled dice to teammate's cooperative pool!
    if (assistance.status === 'active' && assistance.helperColor === active) {
      const teammate = assistance.beneficiaryColor ?? getTeammateColor(active);
      const transferredDice: DieSlot[] = [
        { id: nextDieId(), value: d1, used: false, owner: active },
        { id: nextDieId(), value: d2, used: false, owner: active },
      ];
      const updatedPool = [...state.cooperativePool[activeTeam], ...transferredDice];
      const msg = `${PLAYER_LABELS[active]} rolled ${d1} & ${d2} — transferred to ${PLAYER_LABELS[teammate]}'s dice pool. ${PLAYER_LABELS[nextPlayer]}'s turn.`;

      return {
        ...state,
        activePlayer: nextPlayer,
        dice: null,
        lastDice: [d1, d2],
        legalMoves: [],
        phase: 'WAIT_ROLL',
        turnNumber: state.turnNumber + 1,
        cooperativePool: {
          ...state.cooperativePool,
          [activeTeam]: updatedPool,
        },
        statusMessage: msg,
        stats: nextStats,
        logs: appendLog(state.logs, {
          id: nextLogId(),
          turnNumber: state.turnNumber,
          player: active,
          team: activeTeam,
          message: `${PLAYER_LABELS[active]} transferred ${d1} & ${d2} to ${PLAYER_LABELS[teammate]}'s cooperative pool.`,
          kind: 'assistance',
        }),
      };
    }
  }

  // Case B: Regular player (or Beneficiary receiving cooperative pool dice)
  const ownDice: DieSlot[] = [
    { id: nextDieId(), value: d1, used: false, owner: active },
    { id: nextDieId(), value: d2, used: false, owner: active },
  ];

  const pooledFromHelper =
    assistance.status === 'active' && assistance.beneficiaryColor === active
      ? state.cooperativePool[activeTeam]
      : [];

  const combinedDicePool: DieSlot[] = [...pooledFromHelper, ...ownDice];
  const hasCaptured = hasUnlockedHomePath(state.stats.captures, active);
  const legalMoves = computeLegalMovesForTurn(
    state.pieces,
    active,
    combinedDicePool,
    hasCaptured
  );

  // Clear team's drained pool once merged into active turn's `dice`
  const nextCooperativePool =
    pooledFromHelper.length > 0
      ? { ...state.cooperativePool, [activeTeam]: [] }
      : state.cooperativePool;

  if (legalMoves.length === 0) {
    const waitingAtApproach =
      !hasCaptured &&
      state.pieces.some((p) => p.color === active && p.progress >= 45 && p.progress <= 50);

    const nextPlayer = getNextScheduledPlayer(active);
    const poolStr = combinedDicePool.map((d) => d.value).join(', ');
    const msg = waitingAtApproach
      ? `${PLAYER_LABELS[active]} rolled ${d1} & ${d2} (capture needed for Home Path) — ${PLAYER_LABELS[nextPlayer]}'s turn.`
      : `${PLAYER_LABELS[active]} has no legal moves with [${poolStr}] — ${PLAYER_LABELS[nextPlayer]}'s turn.`;

    return {
      ...state,
      activePlayer: nextPlayer,
      dice: null,
      lastDice: [d1, d2],
      cooperativePool: nextCooperativePool,
      legalMoves: [],
      phase: 'WAIT_ROLL',
      turnNumber: state.turnNumber + 1,
      statusMessage: msg,
      stats: nextStats,
      logs: appendLog(state.logs, {
        id: nextLogId(),
        turnNumber: state.turnNumber,
        player: active,
        team: activeTeam,
        message: waitingAtApproach
          ? `${PLAYER_LABELS[active]} rolled ${d1} & ${d2} (Home Path locked until 1 capture).`
          : `${PLAYER_LABELS[active]} had no legal moves with [${poolStr}].`,
        kind: 'pass',
      }),
    };
  }

  const helperNote =
    pooledFromHelper.length > 0
      ? ` + ${PLAYER_LABELS[assistance.helperColor!]}'s [${pooledFromHelper.map((d) => d.value).join(', ')}]`
      : '';

  return {
    ...state,
    dice: combinedDicePool,
    lastDice: [d1, d2],
    cooperativePool: nextCooperativePool,
    legalMoves,
    phase: 'SELECT_MOVE',
    statusMessage: `Move ${PLAYER_LABELS[active]}'s pieces using ${d1} & ${d2}${helperNote}.`,
    stats: nextStats,
  };
}

/**
 * Executes a validated move (`moveId`) for `activePlayer`.
 * Updates captures, blockades, assistance activation state (when 4th piece finishes),
 * team victory, remaining dice in the cooperative pool, and scheduled turn rotation.
 */
export function executeMove(state: GameState, moveId: string): GameState {
  if (state.phase !== 'SELECT_MOVE' || state.dice === null) {
    return state;
  }

  const move = state.legalMoves.find((m) => m.id === moveId);
  if (!move) {
    return state;
  }

  const active = state.activePlayer;
  const activeTeam = getTeamForColor(active);
  const capturedSet = new Set(move.wouldCapturePieceIds);
  const updatedPieces = applyMoveToPieces(state.pieces, move);

  const nextStats = {
    ...state.stats,
    captures: {
      ...state.stats.captures,
      [active]: state.stats.captures[active] + capturedSet.size,
    },
    blockadesFormed: {
      ...state.stats.blockadesFormed,
      [active]: state.stats.blockadesFormed[active] + (move.wouldFormBlockade ? 1 : 0),
    },
  };

  const eventParts: string[] = [];
  let logKind: MoveLogEntry['kind'] = 'move';

  if (move.fromProgress === -1) {
    if (move.kind === 'combined') {
      eventParts.push(
        `${PLAYER_LABELS[active]} exited base and moved to space ${move.targetProgress} (${move.totalSteps} pts).`
      );
    } else {
      eventParts.push(`${PLAYER_LABELS[active]} brought a piece out of base.`);
    }
  } else if (move.wouldFinish) {
    eventParts.push(
      `${PLAYER_LABELS[active]} moved a piece into Home (${move.totalSteps} pts)!`
    );
    logKind = 'home';
  } else {
    eventParts.push(
      `${PLAYER_LABELS[active]} moved ${move.totalSteps} ${move.totalSteps === 1 ? 'space' : 'spaces'}${
        move.kind === 'combined' ? ' (combined)' : ''
      }.`
    );
  }

  if (move.passedTeammateBlockade) {
    const teammate = getTeammateColor(active);
    eventParts.push(`Crossed ${PLAYER_LABELS[teammate]}'s blockade.`);
  }
  if (move.wouldBreakBlockade) {
    eventParts.push(`Blockade opened.`);
    if (logKind === 'move') logKind = 'blockade';
  }
  if (move.wouldFormBlockade) {
    eventParts.push(`Formed a ${PLAYER_LABELS[active]} blockade!`);
    if (logKind === 'move') logKind = 'blockade';
  }

  const unlockedHomeNow =
    capturedSet.size > 0 && state.stats.captures[active] === 0;
  if (capturedSet.size > 0) {
    const capturedColors = state.pieces
      .filter((p) => capturedSet.has(p.id))
      .map((p) => PLAYER_LABELS[p.color])
      .join(', ');
    eventParts.push(`Captured ${capturedColors}!`);
    if (unlockedHomeNow) {
      eventParts.push(`Home Path unlocked!`);
    }
    logKind = 'capture';
  }

  let logs = appendLog(state.logs, {
    id: nextLogId(),
    turnNumber: state.turnNumber,
    player: active,
    team: activeTeam,
    message: eventParts.join(' '),
    kind: logKind,
  });

  // Check 8-piece team victory
  const winnerTeam = getWinnerTeam(updatedPieces);
  if (winnerTeam) {
    const winMsg = `${TEAM_LABELS[winnerTeam]} wins the match with all 8 pieces home!`;
    logs = appendLog(logs, {
      id: nextLogId(),
      turnNumber: state.turnNumber,
      player: active,
      team: winnerTeam,
      message: winMsg,
      kind: 'victory',
    });

    return {
      ...state,
      pieces: updatedPieces,
      phase: 'GAME_OVER',
      dice: null,
      legalMoves: [],
      winnerTeam,
      statusMessage: winMsg,
      logs,
      stats: nextStats,
    };
  }

  // Check if active player just finished all 4 of their pieces (teammate still playing)
  const activeJustFinished = isPlayerFinished(updatedPieces, active);
  let nextTeamAssistance = state.teamAssistance;

  if (activeJustFinished && state.teamAssistance[activeTeam].status === 'none') {
    const teammate = getTeammateColor(active);
    nextTeamAssistance = {
      ...state.teamAssistance,
      [activeTeam]: {
        status: 'waiting_for_six',
        helperColor: active,
        beneficiaryColor: teammate,
      },
    };
    logs = appendLog(logs, {
      id: nextLogId(),
      turnNumber: state.turnNumber,
      player: active,
      team: activeTeam,
      message: `${PLAYER_LABELS[active]} — All Pieces Completed! Waiting for SIX to Assist ${PLAYER_LABELS[teammate]}.`,
      kind: 'assistance',
    });
  }

  const usedSet = new Set(move.dieIdsUsed);
  const updatedDice = state.dice.map((d) =>
    usedSet.has(d.id) ? { ...d, used: true } : d
  );

  // If active player just finished all 4 pieces, they have no pieces left to move on remaining dice
  const hasCapturedNow = hasUnlockedHomePath(nextStats.captures, active);
  const remainingMoves = !activeJustFinished
    ? computeLegalMovesForTurn(updatedPieces, active, updatedDice, hasCapturedNow)
    : [];

  if (remainingMoves.length > 0) {
    const unusedList = updatedDice.filter((d) => !d.used).map((d) => d.value);
    const unlockNote = unlockedHomeNow ? 'Home Path unlocked! ' : '';
    return {
      ...state,
      pieces: updatedPieces,
      dice: updatedDice,
      teamAssistance: nextTeamAssistance,
      legalMoves: remainingMoves,
      phase: 'SELECT_MOVE',
      statusMessage: `${unlockNote}Move ${PLAYER_LABELS[active]}'s pieces — remaining dice: [${unusedList.join(', ')}].`,
      logs,
      stats: nextStats,
    };
  }

  // All possible dice moves for this turn are complete -> advance clockwise to next scheduled seat
  const nextPlayer = getNextScheduledPlayer(active);
  const unusedRemaining = updatedDice.filter((d) => !d.used);
  let statusMessage = `${PLAYER_LABELS[nextPlayer]}'s turn — roll both dice.`;

  if (activeJustFinished) {
    statusMessage = `${PLAYER_LABELS[active]} completed all 4 pieces! Waiting for a 6 next turn to assist. ${PLAYER_LABELS[nextPlayer]}'s turn.`;
  } else if (unusedRemaining.length > 0) {
    statusMessage = `No legal move for remaining [${unusedRemaining.map((d) => d.value).join(', ')}] — ${PLAYER_LABELS[nextPlayer]}'s turn.`;
  } else if (unlockedHomeNow) {
    statusMessage = `${PLAYER_LABELS[active]} unlocked Home Path! ${PLAYER_LABELS[nextPlayer]}'s turn.`;
  }

  return {
    ...state,
    pieces: updatedPieces,
    activePlayer: nextPlayer,
    phase: 'WAIT_ROLL',
    dice: null,
    teamAssistance: nextTeamAssistance,
    legalMoves: [],
    turnNumber: state.turnNumber + 1,
    statusMessage,
    logs,
    stats: nextStats,
  };
}

/**
 * Heuristic move selector for optional local CPU seats.
 */
export function chooseCpuMove(state: GameState): string | null {
  if (state.legalMoves.length === 0) return null;

  let bestMove = state.legalMoves[0];
  let bestScore = -Infinity;

  for (const move of state.legalMoves) {
    let score = 0;
    if (move.wouldCapturePieceIds.length > 0) score += 130;
    if (move.wouldFinish) score += 105;
    if (move.wouldFormBlockade) score += 65;
    if (move.fromProgress === -1) score += 55;
    if (move.targetTrackIndex !== null && SAFE_TRACK_INDICES.has(move.targetTrackIndex)) score += 35;
    if (move.wouldBreakBlockade) score -= 15;
    if (move.kind === 'combined') score += 5;
    score += move.targetProgress * 0.6;

    if (score > bestScore) {
      bestScore = score;
      bestMove = move;
    }
  }

  return bestMove.id;
}

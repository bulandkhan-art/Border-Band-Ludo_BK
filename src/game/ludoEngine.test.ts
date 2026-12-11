import { getTrackIndex, SAFE_TRACK_INDICES } from './boardGeometry';
import {
  computeCombinedMoves,
  computeSingleDieMoves,
  createInitialState,
  executeMove,
  getBlockades,
  getTeamHomeCount,
  getWinnerTeam,
  isPlayerFinished,
  rollDice,
} from './ludoEngine';
import { DieSlot, GameState, PieceState, PlayerColor } from './types';

const assert = {
  equal<T>(actual: T, expected: T, message?: string) {
    if (actual !== expected) {
      throw new Error(
        `${message ?? 'Assertion failed'}: expected ${String(expected)}, got ${String(actual)}`
      );
    }
  },
  deepEqual<T>(actual: T, expected: T, message?: string) {
    const a = JSON.stringify(actual);
    const e = JSON.stringify(expected);
    if (a !== e) {
      throw new Error(`${message ?? 'Assertion failed'}: expected ${e}, got ${a}`);
    }
  },
};

function setPieceProgress(
  pieces: PieceState[],
  id: string,
  progress: number
): PieceState[] {
  return pieces.map((p) => (p.id === id ? { ...p, progress } : p));
}

function makeState(
  overrides: Partial<GameState>,
  pieceUpdates?: Record<string, number>
): GameState {
  const base = createInitialState(overrides.activePlayer ?? 'red');
  let pieces = base.pieces;
  if (pieceUpdates) {
    for (const [id, progress] of Object.entries(pieceUpdates)) {
      pieces = setPieceProgress(pieces, id, progress);
    }
  }
  return {
    ...base,
    ...overrides,
    pieces: overrides.pieces ?? pieces,
  };
}

function die(value: number, id = 0, owner: PlayerColor = 'red'): DieSlot {
  return { id, value, used: false, owner };
}

function findMoveId(
  state: GameState,
  pieceId: string,
  kind: 'single' | 'combined',
  steps?: number
): string {
  const match = state.legalMoves.find(
    (m) =>
      m.pieceId === pieceId &&
      m.kind === kind &&
      (steps === undefined || m.totalSteps === steps)
  );
  if (!match) {
    throw new Error(
      `Expected legal move for ${pieceId} (${kind}, steps=${steps}) not found in [${state.legalMoves
        .map((m) => m.id)
        .join(', ')}]`
    );
  }
  return match.id;
}

function runAllTests() {
  // Scenario 1: Two same-coloured pieces occupy one square, creating a blockade.
  {
    const state = makeState(
      { activePlayer: 'red' },
      { 'red-0': 5, 'red-1': 5 }
    );
    const blockades = getBlockades(state.pieces);
    assert.equal(blockades.length, 1, 'Expected exactly 1 blockade');
    assert.equal(blockades[0].color, 'red');
    assert.equal(blockades[0].team, 'team1');
    assert.equal(blockades[0].trackIndex, getTrackIndex('red', 5));
    assert.deepEqual(blockades[0].pieceIds, ['red-0', 'red-1']);

    const mixedState = makeState(
      { activePlayer: 'red' },
      { 'red-0': 5, 'yellow-0': 31 }
    );
    assert.equal(
      getBlockades(mixedState.pieces).length,
      0,
      'Different-colored teammates on same square must not form a blockade'
    );
  }

  // Scenario 2: Opposing player prevented from crossing blockade (single & combined).
  {
    const state = makeState(
      { activePlayer: 'green' },
      { 'red-0': 5, 'red-1': 5, 'green-0': 42 }
    );

    assert.equal(
      computeSingleDieMoves(state.pieces, 'green', die(2, 0, 'green')).length,
      0,
      'Opponent must not land on blockade'
    );
    assert.equal(
      computeSingleDieMoves(state.pieces, 'green', die(4, 0, 'green')).length,
      0,
      'Opponent must not pass through blockade'
    );
    assert.equal(
      computeCombinedMoves(
        state.pieces,
        'green',
        die(2, 0, 'green'),
        die(3, 1, 'green')
      ).length,
      0,
      'Opponent must not cross blockade using combined dice (2+3=5)'
    );

    const movesRoll1 = computeSingleDieMoves(state.pieces, 'green', die(1, 0, 'green'));
    assert.equal(movesRoll1.length, 1);
    assert.equal(movesRoll1[0].targetTrackIndex, 4);

    const startBlockedState = makeState(
      { activePlayer: 'red' },
      { 'green-0': 39, 'green-1': 39 }
    );
    assert.equal(
      computeSingleDieMoves(startBlockedState.pieces, 'red', die(6)).length,
      0
    );
    assert.equal(
      computeCombinedMoves(startBlockedState.pieces, 'red', die(6, 0), die(2, 1)).length,
      0
    );
  }

  // Scenario 3: Teammate crosses and lands on partner's blockade.
  {
    const state = makeState(
      { activePlayer: 'yellow' },
      { 'red-0': 5, 'red-1': 5, 'yellow-0': 29 }
    );

    const movesLandOn = computeSingleDieMoves(state.pieces, 'yellow', die(2, 0, 'yellow'));
    assert.equal(movesLandOn.length, 1);
    assert.equal(movesLandOn[0].targetTrackIndex, 5);
    assert.equal(movesLandOn[0].passedTeammateBlockade, true);

    const movesCrossCombined = computeCombinedMoves(
      state.pieces,
      'yellow',
      die(2, 0, 'yellow'),
      die(3, 1, 'yellow')
    );
    assert.equal(movesCrossCombined.length, 1);
    assert.equal(movesCrossCombined[0].targetTrackIndex, 8);
    assert.equal(movesCrossCombined[0].passedTeammateBlockade, true);
  }

  // Scenario 4: One piece leaves blockade, allowing opponents to pass.
  {
    let state = makeState(
      { activePlayer: 'red' },
      { 'red-0': 5, 'red-1': 5, 'green-0': 42 }
    );

    assert.equal(computeSingleDieMoves(state.pieces, 'green', die(4, 0, 'green')).length, 0);

    state = rollDice(state, [2, 1]);
    state = executeMove(state, findMoveId(state, 'red-0', 'single', 2));
    assert.equal(getBlockades(state.pieces).length, 0, 'Blockade must break when 1 piece leaves');
    state = executeMove(state, findMoveId(state, 'red-0', 'single', 1));

    assert.equal(state.activePlayer, 'green');
    state = rollDice(state, [4, 1]);
    assert.equal(
      state.legalMoves.some((m) => m.kind === 'single' && m.totalSteps === 4 && m.targetTrackIndex === 7),
      true,
      'Opponent must pass once blockade is broken'
    );
  }

  // Scenario 5: Capture on non-safe square returns opponent to base with NO extra turn.
  {
    assert.equal(SAFE_TRACK_INDICES.has(4), false);
    let state = makeState(
      { activePlayer: 'red' },
      { 'red-0': 1, 'blue-0': 17, 'red-1': 10 }
    );
    state = rollDice(state, [3, 2]);
    const capMoveId = findMoveId(state, 'red-0', 'single', 3);
    state = executeMove(state, capMoveId);

    const bluePiece = state.pieces.find((p) => p.id === 'blue-0')!;
    assert.equal(bluePiece.progress, -1);
    assert.equal(state.stats.captures.red, 1);

    assert.equal(state.activePlayer, 'red');
    state = executeMove(state, findMoveId(state, 'red-1', 'single', 2));
    assert.equal(state.activePlayer, 'green', 'Capturing does not grant an extra turn');
  }

  // Scenario 6: Safe square protects from capture; blockades on safe squares still block opponents.
  {
    assert.equal(SAFE_TRACK_INDICES.has(8), true);
    let state = makeState(
      { activePlayer: 'red' },
      { 'red-0': 5, 'green-0': 47 }
    );
    state = rollDice(state, [3, 1]);
    state = executeMove(state, findMoveId(state, 'red-0', 'single', 3));
    state = executeMove(state, findMoveId(state, 'red-0', 'single', 1));

    assert.equal(state.pieces.find((p) => p.id === 'green-0')!.progress, 47);
    assert.equal(state.activePlayer, 'green');

    const safeBlockadeState = makeState(
      { activePlayer: 'red' },
      { 'red-0': 5, 'green-0': 47, 'green-1': 47 }
    );
    assert.equal(computeSingleDieMoves(safeBlockadeState.pieces, 'red', die(3)).length, 0);
  }

  // Scenario 7: Teammate cannot be captured on non-safe square.
  {
    assert.equal(SAFE_TRACK_INDICES.has(4), false);
    let state = makeState(
      { activePlayer: 'red' },
      { 'red-0': 1, 'yellow-0': 30 }
    );
    state = rollDice(state, [3, 1]);
    state = executeMove(state, findMoveId(state, 'red-0', 'single', 3));
    assert.equal(state.pieces.find((p) => p.id === 'yellow-0')!.progress, 30);
  }

  // Scenario 8: Exact dice number required to enter home.
  {
    const state = makeState(
      { activePlayer: 'red' },
      { 'red-0': 54, 'red-1': 56, 'red-2': 56, 'red-3': 56 }
    );
    assert.equal(computeSingleDieMoves(state.pieces, 'red', die(3), true).length, 0);
    assert.equal(
      computeCombinedMoves(state.pieces, 'red', die(1, 0), die(2, 1), true).length,
      0
    );
    const exactMoves = computeSingleDieMoves(state.pieces, 'red', die(2), true);
    assert.equal(exactMoves.length, 1);
    assert.equal(exactMoves[0].targetProgress, 56);
    assert.equal(exactMoves[0].wouldFinish, true);
  }

  // Scenario 9 & 10: One teammate finishes all 4 pieces, game continues until all 8 pieces reach home.
  {
    let state = makeState(
      {
        activePlayer: 'red',
        stats: {
          rolls: 10,
          captures: { red: 1, green: 0, yellow: 1, blue: 0 },
          blockadesFormed: { red: 0, green: 0, yellow: 0, blue: 0 },
        },
      },
      {
        'red-0': 56,
        'red-1': 56,
        'red-2': 56,
        'red-3': 55,
        'yellow-0': 56,
        'yellow-1': 56,
        'yellow-2': 56,
        'yellow-3': 53,
        'green-0': 10,
        'blue-0': 10,
      }
    );

    state = rollDice(state, [1, 4]);
    state = executeMove(state, findMoveId(state, 'red-3', 'single', 1));

    assert.equal(isPlayerFinished(state.pieces, 'red'), true);
    assert.equal(getTeamHomeCount(state.pieces, 'team1'), 7);
    assert.equal(getWinnerTeam(state.pieces), null);
    assert.equal(state.phase, 'WAIT_ROLL');
    assert.equal(state.activePlayer, 'green');

    state = rollDice(state, [1, 2]);
    state = executeMove(state, findMoveId(state, 'green-0', 'combined', 3));

    assert.equal(state.activePlayer, 'yellow');
    state = rollDice(state, [1, 2]);
    state = executeMove(state, findMoveId(state, 'yellow-3', 'combined', 3));

    assert.equal(isPlayerFinished(state.pieces, 'yellow'), true);
    assert.equal(getTeamHomeCount(state.pieces, 'team1'), 8);
    assert.equal(state.phase, 'GAME_OVER');
    assert.equal(state.winnerTeam, 'team1');
  }

  // Scenario 11 (Section 10): Personal Capture Requirement Before Entering the Home Stretch
  {
    let state = makeState(
      { activePlayer: 'red' },
      {
        'red-0': 48,
        'red-1': 1,
        'yellow-0': 49,
        'yellow-1': 1,
        'blue-0': 17,
        'green-0': 17,
      }
    );

    state = rollDice(state, [2, 3]);
    assert.equal(
      state.legalMoves.some((m) => m.pieceId === 'red-0' && m.totalSteps >= 3),
      false,
      'red-0 must not enter 51 before capture'
    );

    state = executeMove(state, findMoveId(state, 'red-1', 'single', 3));
    assert.equal(state.stats.captures.red, 1);

    state = executeMove(state, findMoveId(state, 'red-0', 'single', 2));
    assert.equal(state.pieces.find((p) => p.id === 'red-0')!.progress, 50);
    assert.equal(state.activePlayer, 'green');

    assert.equal(
      computeSingleDieMoves(
        state.pieces,
        'yellow',
        die(3, 0, 'yellow'),
        state.stats.captures.yellow >= 1
      ).some((m) => m.pieceId === 'yellow-0'),
      false,
      'Red capture must NOT unlock Yellow home path'
    );
  }

  // Scenario 12 (Section 11): Two-Dice System, Distribution, Combined Moves, Mandatory Use & No Extra Turns
  {
    let state = makeState(
      { activePlayer: 'red' },
      { 'red-0': 2, 'red-1': 10 }
    );
    state = rollDice(state, [5, 3]);
    state = executeMove(state, findMoveId(state, 'red-0', 'single', 5));
    assert.equal(state.pieces.find((p) => p.id === 'red-0')!.progress, 7);
    assert.equal(state.dice![0].used, true);
    assert.equal(state.dice![1].used, false);
    assert.equal(state.legalMoves.some((m) => m.totalSteps === 5), false);

    state = executeMove(state, findMoveId(state, 'red-1', 'single', 3));
    assert.equal(state.pieces.find((p) => p.id === 'red-1')!.progress, 13);
    assert.equal(state.activePlayer, 'green');

    // Doubles do not grant extra turn
    let doubleState = makeState({ activePlayer: 'red' }, { 'red-0': 2, 'red-1': 10 });
    doubleState = rollDice(doubleState, [4, 4]);
    doubleState = executeMove(doubleState, findMoveId(doubleState, 'red-0', 'combined', 8));
    assert.equal(doubleState.activePlayer, 'green');

    // Combined base exit [6, 3]
    let baseComboState = makeState({ activePlayer: 'red' });
    baseComboState = rollDice(baseComboState, [6, 3]);
    baseComboState = executeMove(baseComboState, findMoveId(baseComboState, 'red-0', 'combined', 9));
    assert.equal(baseComboState.pieces.find((p) => p.id === 'red-0')!.progress, 3);
    assert.equal(baseComboState.activePlayer, 'green');

    // Must use both dice whenever 2-die combo exists
    const forcedBothState = makeState(
      {
        activePlayer: 'red',
        stats: {
          rolls: 5,
          captures: { red: 1, green: 0, yellow: 0, blue: 0 },
          blockadesFormed: { red: 0, green: 0, yellow: 0, blue: 0 },
        },
      },
      { 'red-0': 54, 'red-1': 53, 'red-2': 56, 'red-3': 56 }
    );
    const afterForcedRoll = rollDice(forcedBothState, [2, 3]);
    assert.equal(
      afterForcedRoll.legalMoves.some((m) => m.pieceId === 'red-1' && m.totalSteps === 2),
      false,
      'Must forbid dead-end move (53+2=55) that strands 3'
    );
    assert.equal(
      afterForcedRoll.legalMoves.some((m) => m.pieceId === 'red-0' && m.totalSteps === 2),
      true
    );
  }

  // Scenario 13 (Section 12): Teammate Assistance System
  {
    // A. Player with only 3 pieces home CANNOT activate assistance
    let state = makeState(
      {
        activePlayer: 'red',
        stats: {
          rolls: 20,
          captures: { red: 1, green: 0, yellow: 1, blue: 0 },
          blockadesFormed: { red: 0, green: 0, yellow: 0, blue: 0 },
        },
      },
      {
        'red-0': 56,
        'red-1': 56,
        'red-2': 56,
        'red-3': 54, // Needs 2 to finish 4th piece
        'yellow-0': 10,
        'yellow-1': 52,
        'green-0': 10,
        'blue-0': 10,
      }
    );

    // Move red-3 from 54 -> 55 (still only 3 pieces home!)
    state = rollDice(state, [1, 4]);
    state = executeMove(state, findMoveId(state, 'red-3', 'single', 1));
    assert.equal(isPlayerFinished(state.pieces, 'red'), false);
    assert.equal(
      state.teamAssistance.team1.status,
      'none',
      'Assistance must NOT activate with only 3 pieces home'
    );

    // Advance Green -> Yellow -> Blue back to Red
    state = rollDice(state, [1, 2]);
    state = executeMove(state, findMoveId(state, 'green-0', 'combined', 3));
    state = rollDice(state, [1, 2]);
    state = executeMove(state, findMoveId(state, 'yellow-0', 'combined', 3)); // yellow-0 now 13
    state = rollDice(state, [1, 2]);
    state = executeMove(state, findMoveId(state, 'blue-0', 'combined', 3));

    // B. Red finishes 4th piece (55 -> 56) -> enters 'waiting_for_six'
    assert.equal(state.activePlayer, 'red');
    state = rollDice(state, [1, 5]);
    state = executeMove(state, findMoveId(state, 'red-3', 'single', 1));

    assert.equal(isPlayerFinished(state.pieces, 'red'), true);
    assert.equal(state.teamAssistance.team1.status, 'waiting_for_six');
    assert.equal(state.teamAssistance.team1.helperColor, 'red');
    assert.equal(state.teamAssistance.team1.beneficiaryColor, 'yellow');
    assert.equal(
      state.activePlayer,
      'green',
      'Turn must pass to Green after Red completes 4th piece (remaining die cannot activate assistance same turn)'
    );

    // Green -> Yellow -> Blue
    state = rollDice(state, [1, 1]);
    state = executeMove(state, findMoveId(state, 'green-0', 'combined', 2));
    state = rollDice(state, [1, 1]);
    state = executeMove(state, findMoveId(state, 'yellow-0', 'combined', 2)); // yellow-0 now 15
    state = rollDice(state, [1, 1]);
    state = executeMove(state, findMoveId(state, 'blue-0', 'combined', 2));

    // C. On Red's next turn, Red rolls [3, 4] (NO SIX) -> still waiting_for_six!
    assert.equal(state.activePlayer, 'red');
    state = rollDice(state, [3, 4]);
    assert.equal(
      state.teamAssistance.team1.status,
      'waiting_for_six',
      'Must NOT activate without rolling a 6'
    );
    assert.equal(state.cooperativePool.team1.length, 0, 'No dice transferred before activation');
    assert.equal(state.activePlayer, 'green', 'Scheduled turn passes to Green');

    // Green -> Yellow -> Blue
    state = rollDice(state, [1, 1]);
    state = executeMove(state, findMoveId(state, 'green-0', 'combined', 2));
    state = rollDice(state, [1, 1]);
    state = executeMove(state, findMoveId(state, 'yellow-0', 'combined', 2)); // yellow-0 now 17
    state = rollDice(state, [1, 1]);
    state = executeMove(state, findMoveId(state, 'blue-0', 'combined', 2));

    // D. On Red's subsequent turn, Red rolls [6, 2] -> TEAM ASSISTANCE ACTIVATED!
    assert.equal(state.activePlayer, 'red');
    state = rollDice(state, [6, 2]);
    assert.equal(
      state.teamAssistance.team1.status,
      'active',
      'Rolling a 6 activates teammate assistance permanently'
    );
    assert.equal(
      state.cooperativePool.team1.length,
      0,
      'Activating turn unlocks assistance; future rolls transfer'
    );
    assert.equal(state.activePlayer, 'green');

    // Green -> Yellow -> Blue
    state = rollDice(state, [1, 1]);
    state = executeMove(state, findMoveId(state, 'green-0', 'combined', 2));
    state = rollDice(state, [1, 1]);
    state = executeMove(state, findMoveId(state, 'yellow-0', 'combined', 2)); // yellow-0 now 19
    state = rollDice(state, [1, 1]);
    state = executeMove(state, findMoveId(state, 'blue-0', 'combined', 2));

    // E. Subsequent Red turn: Red rolls [5, 3] -> transferred to Yellow's cooperative pool!
    assert.equal(state.activePlayer, 'red');
    state = rollDice(state, [5, 3]);
    assert.equal(state.phase, 'WAIT_ROLL', 'Helper does NOT get an independent movement turn');
    assert.equal(state.activePlayer, 'green', 'Turn immediately passes to Green');
    assert.equal(state.cooperativePool.team1.length, 2, 'Red dice [5, 3] queued for Yellow');
    assert.deepEqual(
      state.cooperativePool.team1.map((d) => ({ value: d.value, owner: d.owner })),
      [
        { value: 5, owner: 'red' },
        { value: 3, owner: 'red' },
      ]
    );

    // Green plays
    state = rollDice(state, [1, 1]);
    state = executeMove(state, findMoveId(state, 'green-0', 'combined', 2));

    // F. Yellow's turn: Yellow rolls [4, 2] -> Combined Dice Pool has ALL 4 dice [5, 3, 4, 2]!
    assert.equal(state.activePlayer, 'yellow');
    state = rollDice(state, [4, 2]);
    assert.equal(state.phase, 'SELECT_MOVE');
    assert.equal(state.cooperativePool.team1.length, 0, 'Queued pool drained into active turn dice');
    assert.equal(state.dice!.length, 4, 'Combined pool should contain Red [5,3] + Yellow [4,2]');
    assert.deepEqual(
      state.dice!.map((d) => ({ value: d.value, owner: d.owner })),
      [
        { value: 5, owner: 'red' },
        { value: 3, owner: 'red' },
        { value: 4, owner: 'yellow' },
        { value: 2, owner: 'yellow' },
      ]
    );

    // Yellow combines Red's 5 + Yellow's 2 (= 7) on yellow-0 (19 -> 26),
    // then uses Red's 3 on yellow-0 (26 -> 29),
    // then uses Yellow's 4 on yellow-1 (52 -> 56 Home)!
    const red5 = state.dice![0].id;
    const red3 = state.dice![1].id;
    const yellow4 = state.dice![2].id;
    const yellow2 = state.dice![3].id;

    state = executeMove(state, `yellow-0:combined:${red5}+${yellow2}`);
    assert.equal(state.pieces.find((p) => p.id === 'yellow-0')!.progress, 26);
    assert.equal(state.phase, 'SELECT_MOVE');

    state = executeMove(state, `yellow-0:single:${red3}`);
    assert.equal(state.pieces.find((p) => p.id === 'yellow-0')!.progress, 29);
    assert.equal(state.phase, 'SELECT_MOVE');

    state = executeMove(state, `yellow-1:single:${yellow4}`);
    assert.equal(state.pieces.find((p) => p.id === 'yellow-1')!.progress, 56);
    assert.equal(
      state.activePlayer,
      'blue',
      'After all 4 cooperative dice used, turn passes clockwise to Blue'
    );
    assert.equal(
      state.teamAssistance.team1.status,
      'active',
      'Assistance remains permanently activated'
    );
  }

  console.log(
    'ALL 13 LUDO RULE SCENARIOS (INCLUDING TEAMMATE ASSISTANCE SYSTEM) PASSED!'
  );
}

runAllTests();

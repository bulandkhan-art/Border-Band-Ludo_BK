export type PlayerColor = 'red' | 'green' | 'yellow' | 'blue';

export type TeamId = 'team1' | 'team2';

export type PlayerControlMode = 'human' | 'cpu';

export interface PieceState {
  id: string;
  color: PlayerColor;
  index: number; // 0..3
  /**
   * -1: inside starting base
   * 0..50: steps from player's start square along the 52-square main track
   * 51..55: player's private 5-square home column
   * 56: inside central home area (finished)
   */
  progress: number;
}

export interface BlockadeInfo {
  trackIndex: number;
  color: PlayerColor;
  team: TeamId;
  pieceIds: string[];
}

export interface DieSlot {
  id: number;
  value: number;
  used: boolean;
  owner: PlayerColor;
}

export type MoveSelectionKind = 'single' | 'combined';

export interface LegalMove {
  id: string; // e.g. "yellow-0:single:2" | "yellow-0:combined:0+2"
  pieceId: string;
  kind: MoveSelectionKind;
  dieIdsUsed: number[];
  totalSteps: number;
  fromProgress: number;
  targetProgress: number;
  fromTrackIndex: number | null;
  targetTrackIndex: number | null;
  pathTrackIndices: number[];
  passedTeammateBlockade: boolean;
  wouldCapturePieceIds: string[];
  wouldFormBlockade: boolean;
  wouldBreakBlockade: boolean;
  wouldFinish: boolean;
}

export type AssistanceStatus = 'none' | 'waiting_for_six' | 'active';

export interface TeamAssistanceState {
  status: AssistanceStatus;
  helperColor: PlayerColor | null;
  beneficiaryColor: PlayerColor | null;
}

export type TurnPhase = 'WAIT_ROLL' | 'SELECT_MOVE' | 'GAME_OVER';

export interface MoveLogEntry {
  id: number;
  turnNumber: number;
  player: PlayerColor;
  team: TeamId;
  message: string;
  kind: 'roll' | 'move' | 'capture' | 'blockade' | 'home' | 'assistance' | 'victory' | 'pass';
}

export interface MatchStats {
  rolls: number;
  captures: Record<PlayerColor, number>;
  blockadesFormed: Record<PlayerColor, number>;
}

export interface GameState {
  pieces: PieceState[];
  activePlayer: PlayerColor;
  phase: TurnPhase;
  dice: DieSlot[] | null;
  lastDice: [number, number] | null;
  teamAssistance: Record<TeamId, TeamAssistanceState>;
  cooperativePool: Record<TeamId, DieSlot[]>;
  legalMoves: LegalMove[];
  winnerTeam: TeamId | null;
  turnNumber: number;
  statusMessage: string;
  logs: MoveLogEntry[];
  stats: MatchStats;
}

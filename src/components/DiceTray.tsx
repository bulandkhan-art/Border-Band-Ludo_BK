import React, { useMemo } from 'react';
import { Check, Dices, Handshake, Layers } from 'lucide-react';
import { getTeamForColor, getTeammateColor } from '../game/boardGeometry';
import { isPlayerFinished } from '../game/ludoEngine';
import { PLAYER_THEME } from '../game/theme';
import {
  DieSlot,
  LegalMove,
  PieceState,
  PlayerColor,
  TeamAssistanceState,
  TeamId,
  TurnPhase,
} from '../game/types';

interface DiceTrayProps {
  pieces: PieceState[];
  activePlayer: PlayerColor;
  captures: Record<PlayerColor, number>;
  teamAssistance: Record<TeamId, TeamAssistanceState>;
  cooperativePool: Record<TeamId, DieSlot[]>;
  phase: TurnPhase;
  dice: DieSlot[] | null;
  lastDice: [number, number] | null;
  legalMoves: LegalMove[];
  selectedDieIds: number[];
  combineMode: boolean;
  onSelectDieIds: (ids: number[], combineMode: boolean) => void;
  isRolling: boolean;
  isAnimating: boolean;
  isCpuTurn: boolean;
  isRemoteTurn?: boolean;
  turnOwnerLabel?: string;
  statusMessage: string;
  onRoll: () => void;
}

const PIP_POSITIONS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

export const DiceTray: React.FC<DiceTrayProps> = ({
  pieces,
  activePlayer,
  captures,
  teamAssistance,
  cooperativePool,
  phase,
  dice,
  lastDice,
  legalMoves,
  selectedDieIds,
  combineMode,
  onSelectDieIds,
  isRolling,
  isAnimating,
  isCpuTurn,
  isRemoteTurn = false,
  turnOwnerLabel,
  statusMessage,
  onRoll,
}) => {
  const theme = PLAYER_THEME[activePlayer];
  const teammate = PLAYER_THEME[getTeammateColor(activePlayer)];
  const activeTeam = getTeamForColor(activePlayer);
  const assistance = teamAssistance[activeTeam];
  const bankedPool = cooperativePool[activeTeam];
  const activeFinished = isPlayerFinished(pieces, activePlayer);

  const canInteract = !isCpuTurn && !isRemoteTurn;
  const canRoll = phase === 'WAIT_ROLL' && !isRolling && !isAnimating && canInteract;
  const activeCaptures = captures[activePlayer] ?? 0;
  const homeUnlocked = activeCaptures >= 1;

  // Determine dice slots to display
  const activeDiceSlots: DieSlot[] = useMemo(() => {
    if (phase === 'SELECT_MOVE' && dice && dice.length > 0) {
      return dice;
    }
    const v0 = lastDice ? lastDice[0] : 6;
    const v1 = lastDice ? lastDice[1] : 6;
    return [
      { id: -1, value: v0, used: false, owner: activePlayer },
      { id: -2, value: v1, used: false, owner: activePlayer },
    ];
  }, [phase, dice, lastDice, activePlayer]);

  const unusedDice = useMemo(
    () => (phase === 'SELECT_MOVE' && dice ? dice.filter((d) => !d.used) : []),
    [phase, dice]
  );

  const hasCombinedMoves = useMemo(
    () => legalMoves.some((m) => m.kind === 'combined'),
    [legalMoves]
  );

  const totalRolledPts = dice ? dice.reduce((acc, d) => acc + d.value, 0) : 0;
  const usedPts = dice ? dice.reduce((acc, d) => acc + (d.used ? d.value : 0), 0) : 0;
  const remainingPts = totalRolledPts - usedPts;

  const isCooperativeTurn =
    phase === 'SELECT_MOVE' &&
    dice !== null &&
    dice.some((d) => d.owner !== activePlayer);

  const handleDieClick = (slot: DieSlot) => {
    if (canRoll) {
      onRoll();
      return;
    }
    if (phase !== 'SELECT_MOVE' || slot.used || !canInteract || isAnimating) return;

    if (!combineMode) {
      // Single-die mode: select this die
      onSelectDieIds([slot.id], false);
      return;
    }

    // Combine-2-dice mode: build a 2-die selection
    if (selectedDieIds.includes(slot.id)) {
      const remaining = selectedDieIds.filter((id) => id !== slot.id);
      if (remaining.length > 0) {
        onSelectDieIds(remaining, true);
      }
      return;
    }
    if (selectedDieIds.length < 2) {
      onSelectDieIds([...selectedDieIds, slot.id], true);
    } else {
      onSelectDieIds([selectedDieIds[1], slot.id], true);
    }
  };

  const handleToggleCombineMode = () => {
    if (phase !== 'SELECT_MOVE' || unusedDice.length < 2 || !hasCombinedMoves || !canInteract) return;

    if (combineMode) {
      // Switch back to single-die mode picking the first legal single die
      const firstSingle = legalMoves.find((m) => m.kind === 'single');
      if (firstSingle) {
        onSelectDieIds(firstSingle.dieIdsUsed, false);
      } else {
        onSelectDieIds([unusedDice[0].id], false);
      }
    } else {
      // Switch to combine-2-dice mode picking the first legal combined pair
      const firstCombined = legalMoves.find((m) => m.kind === 'combined');
      if (firstCombined) {
        onSelectDieIds(firstCombined.dieIdsUsed, true);
      } else {
        onSelectDieIds([unusedDice[0].id, unusedDice[1].id], true);
      }
    }
  };

  const renderDieFace = (slot: DieSlot) => {
    const pips = PIP_POSITIONS[slot.value] ?? PIP_POSITIONS[1];
    const ownerTheme = PLAYER_THEME[slot.owner];
    const isSelectable = phase === 'SELECT_MOVE' && !slot.used && canInteract;
    const isSelected = phase === 'SELECT_MOVE' && !slot.used && selectedDieIds.includes(slot.id);
    const hasLegalForSlot =
      phase === 'SELECT_MOVE' &&
      !slot.used &&
      legalMoves.some((m) => m.dieIdsUsed.includes(slot.id));

    return (
      <div key={slot.id} className="flex flex-col items-center gap-1">
        <button
          type="button"
          onClick={() => handleDieClick(slot)}
          disabled={!canRoll && (!isSelectable || !hasLegalForSlot)}
          aria-label={`${ownerTheme.name} die: ${slot.value}${slot.used ? ' (used)' : ''}`}
          style={{
            borderColor: isSelected
              ? theme.borderHex
              : canRoll
              ? theme.borderHex
              : slot.used
              ? '#334155'
              : ownerTheme.borderHex,
            boxShadow: isSelected
              ? `0 0 0 2px #141A21, 0 0 0 4px ${theme.borderHex}`
              : '0 6px 14px rgba(0,0,0,0.38)',
          }}
          className={`relative w-12 h-12 sm:w-13 sm:h-13 rounded-xl bg-[#FAF6EE] border-2 p-2 grid grid-cols-3 grid-rows-3 gap-0.5 shrink-0 transition-transform duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
            isRolling ? 'animate-dice-tumble' : ''
          } ${slot.used ? 'opacity-35 scale-95 cursor-default' : ''} ${
            !canRoll && isSelectable && !hasLegalForSlot ? 'opacity-45 cursor-not-allowed' : ''
          } ${
            canRoll || (isSelectable && hasLegalForSlot)
              ? 'hover:scale-105 active:scale-95 cursor-pointer'
              : ''
          }`}
        >
          {Array.from({ length: 9 }).map((_, idx) => {
            const hasPip = pips.includes(idx);
            return (
              <span key={idx} className="flex items-center justify-center">
                {hasPip && (
                  <span
                    style={{
                      backgroundColor: slot.value === 6 ? ownerTheme.hex : '#1E293B',
                    }}
                    className="w-2 h-2 rounded-full shadow-inner"
                  />
                )}
              </span>
            );
          })}
          {slot.used && (
            <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-emerald-600 text-white flex items-center justify-center shadow border border-white/80">
              <Check className="w-2.5 h-2.5" strokeWidth={3} />
            </span>
          )}
        </button>

        {/* Owner label when cooperative pool mixes both teammates' dice */}
        {phase === 'SELECT_MOVE' && activeDiceSlots.length > 2 && (
          <span
            className="text-[10px] font-semibold"
            style={{ color: ownerTheme.borderHex }}
          >
            {ownerTheme.name} · {slot.value}
          </span>
        )}
      </div>
    );
  };

  // Determine explicit roll button label for helper vs regular player
  let rollButtonLabel = 'Roll Both Dice';
  if (isRolling) {
    rollButtonLabel = 'Rolling Both Dice…';
  } else if (isCpuTurn) {
    rollButtonLabel = `${theme.name} Thinking…`;
  } else if (isRemoteTurn) {
    rollButtonLabel = `Waiting for ${turnOwnerLabel ?? theme.name}…`;
  } else if (activeFinished && assistance.status === 'waiting_for_six') {
    rollButtonLabel = 'Roll for SIX to Assist';
  } else if (activeFinished && assistance.status === 'active') {
    rollButtonLabel = `Roll Dice for ${teammate.name}`;
  }

  return (
    <div className="bg-[#1C242E] border border-slate-700/70 rounded-xl p-4 sm:p-5 flex flex-col gap-3.5">
      {/* Active Player Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            style={{ backgroundColor: theme.hex }}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-white text-sm font-bold shrink-0 shadow-sm border border-white/20"
            aria-hidden="true"
          >
            {theme.symbol}
          </span>
          <div className="min-w-0">
            <div className="text-sm sm:text-base font-semibold text-slate-100 truncate">
              {theme.name}&apos;s Turn
            </div>
            <div className="text-xs text-slate-400 truncate">
              {theme.teamLabel} · Partner: {teammate.name}
            </div>
            {activeFinished ? (
              <div
                className={`text-[11px] font-semibold truncate ${
                  assistance.status === 'active' ? 'text-emerald-400' : 'text-amber-300'
                }`}
              >
                {assistance.status === 'active'
                  ? 'TEAM ASSISTANCE ACTIVATED'
                  : 'All Pieces Completed · Waiting for SIX to Assist'}
              </div>
            ) : (
              <div
                className={`text-[11px] font-medium truncate ${
                  homeUnlocked ? 'text-emerald-400' : 'text-amber-300/90'
                }`}
              >
                {homeUnlocked ? 'Home Path Unlocked' : 'Captures: 0/1 · Home Path Locked'}
              </div>
            )}
          </div>
        </div>
        <span className="text-xs font-medium text-slate-300 whitespace-nowrap shrink-0">
          {isCpuTurn
            ? 'Auto'
            : isRemoteTurn
            ? turnOwnerLabel ?? 'Remote'
            : phase === 'WAIT_ROLL'
            ? 'Ready'
            : phase === 'SELECT_MOVE'
            ? `Move ${theme.name}`
            : 'Finished'}
        </span>
      </div>

      {/* Team Assistance / Cooperative Pool Banner */}
      {assistance.status === 'active' &&
        (assistance.helperColor === activePlayer ||
          assistance.beneficiaryColor === activePlayer) && (
          <div className="rounded-lg px-3 py-2 bg-emerald-950/35 border border-emerald-700/50 text-xs flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-emerald-300 font-semibold">
              <Handshake className="w-3.5 h-3.5 shrink-0" />
              <span>TEAM ASSISTANCE ACTIVATED</span>
            </div>
            {assistance.beneficiaryColor === activePlayer && phase === 'SELECT_MOVE' && (
              <span className="text-[11px] text-slate-200 font-medium">
                Moving {theme.name}&apos;s Pieces
              </span>
            )}
          </div>
        )}

      {/* Banked Helper Dice Notice when waiting for Beneficiary to roll */}
      {phase === 'WAIT_ROLL' &&
        assistance.status === 'active' &&
        assistance.beneficiaryColor === activePlayer &&
        bankedPool.length > 0 && (
          <div className="rounded-lg px-3 py-2 bg-[#141A21] border border-slate-700 text-xs flex items-center justify-between gap-2">
            <span className="text-slate-300">
              {PLAYER_THEME[assistance.helperColor!].name}&apos;s Transferred Dice:
            </span>
            <span className="font-bold text-emerald-300 font-mono-num">
              [{bankedPool.map((d) => d.value).join(', ')}]
            </span>
          </div>
        )}

      {/* Dice Pool & Controls */}
      <div className="bg-[#141A21] border border-slate-800 rounded-lg p-3.5 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {activeDiceSlots.map((slot) => renderDieFace(slot))}
          </div>

          <div className="text-right shrink-0">
            <div className="text-[11px] text-slate-400">
              {phase === 'SELECT_MOVE'
                ? isCooperativeTurn
                  ? 'Combined Pool'
                  : 'Points Used'
                : lastDice
                ? 'Last Roll'
                : 'Two Dice'}
            </div>
            <div className="text-base font-bold text-slate-100 font-mono-num">
              {isRolling
                ? '…'
                : phase === 'SELECT_MOVE'
                ? `${usedPts}/${totalRolledPts}`
                : lastDice
                ? `${lastDice[0]} + ${lastDice[1]}`
                : '—'}
            </div>
            {phase === 'SELECT_MOVE' && (
              <div className="text-[11px] text-slate-400 font-mono-num">
                {remainingPts} left
              </div>
            )}
          </div>
        </div>

        {/* Movement Selector during SELECT_MOVE OR Roll Button during WAIT_ROLL */}
        {phase === 'SELECT_MOVE' && dice ? (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-slate-400">
                {combineMode
                  ? `Select 2 dice (${selectedDieIds.length}/2) to combine:`
                  : `Click a die, then move ${theme.name}:`}
              </span>
              {unusedDice.length >= 2 && hasCombinedMoves && (
                <button
                  type="button"
                  disabled={!canInteract || isAnimating}
                  onClick={handleToggleCombineMode}
                  style={
                    combineMode
                      ? { backgroundColor: theme.hex, borderColor: theme.borderHex }
                      : undefined
                  }
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border flex items-center gap-1 whitespace-nowrap transition-colors cursor-pointer ${
                    combineMode
                      ? 'text-white'
                      : 'bg-[#1C242E] border-slate-700 text-slate-200 hover:border-slate-500'
                  }`}
                >
                  <Layers className="w-3 h-3" />
                  <span>
                    {combineMode
                      ? `Combining (${selectedDieIds
                          .map((id) => dice.find((d) => d.id === id)?.value ?? 0)
                          .reduce((a, b) => a + b, 0)})`
                      : 'Combine 2 Dice'}
                  </span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={onRoll}
            disabled={!canRoll}
            style={canRoll ? { backgroundColor: theme.hex } : undefined}
            className={`w-full py-2.5 px-4 rounded-lg text-sm font-semibold text-white flex items-center justify-center gap-2 whitespace-nowrap transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
              canRoll
                ? 'hover:brightness-110 active:scale-[0.98] shadow-md cursor-pointer'
                : 'bg-slate-700/60 text-slate-400 cursor-not-allowed'
            }`}
          >
            <Dices className="w-4 h-4 shrink-0" />
            <span>{rollButtonLabel}</span>
          </button>
        )}
      </div>

      {/* Clear Status Prompt */}
      <p className="text-xs sm:text-sm text-slate-300 leading-relaxed min-h-[2.25rem]">
        {statusMessage}
      </p>
    </div>
  );
};

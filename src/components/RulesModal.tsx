import React from 'react';
import { Handshake, Lock, Shield, Star, Trophy, X } from 'lucide-react';

interface RulesModalProps {
  open: boolean;
  onClose: () => void;
}

export const RulesModal: React.FC<RulesModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rules-title"
    >
      <div className="bg-[#1C242E] border border-slate-700 rounded-2xl max-w-xl w-full max-h-[88vh] overflow-y-auto p-6 text-slate-200 shadow-2xl">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-700/70">
          <h2 id="rules-title" className="font-display text-xl font-bold text-white">
            2v2 Team Ludo Rules
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close rules"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="py-4 flex flex-col gap-5 text-sm leading-relaxed text-slate-300">
          <section>
            <h3 className="text-base font-semibold text-white mb-1.5 flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-400" />
              <span>Teams &amp; Victory</span>
            </h3>
            <p>
              Opposite corners are partners: <strong className="text-white">Team 1</strong> is Red &amp;
              Yellow, and <strong className="text-white">Team 2</strong> is Blue &amp; Green. If one
              teammate finishes all 4 pieces, the match continues until BOTH teammates bring all 8
              pieces into Home.
            </p>
          </section>

          <section>
            <h3 className="text-base font-semibold text-white mb-1.5 flex items-center gap-2">
              <Shield className="w-4 h-4 text-sky-400" />
              <span>Team Border Blockades</span>
            </h3>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                When <strong className="text-white">two pieces of the same color</strong> occupy a
                main-track square, they form a fortified blockade.
              </li>
              <li>
                <strong className="text-white">Opponents are blocked:</strong> They cannot land on,
                pass through, or jump over an opposing blockade, even with a higher dice roll.
              </li>
              <li>
                <strong className="text-white">Teammates pass freely:</strong> Your partner can
                pass through or land on your blockade square without restriction.
              </li>
              <li>
                Moving one piece away breaks the blockade immediately, reopening the track.
              </li>
            </ul>
          </section>

          <section>
            <h3 className="text-base font-semibold text-white mb-1.5 flex items-center gap-2">
              <Star className="w-4 h-4 text-amber-400" />
              <span>Two-Dice Movement &amp; Captures</span>
            </h3>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                Each turn rolls <strong className="text-white">two independent dice</strong>. You
                can assign them to two separate pieces or combine both values onto one piece.
              </li>
              <li>
                You must use <strong className="text-white">both dice</strong> whenever a legal
                two-die combination exists; if only one die is legal, you may use that die.
              </li>
              <li>
                Roll a <strong className="text-white">6</strong> on a die to exit base. Entering Home
                requires an exact roll.
              </li>
              <li>
                Starting squares and Star squares are Safe Zones. Landing on a single opposing piece
                on a non-safe square sends it back to base.
              </li>
              <li>
                <strong className="text-white">One turn per round:</strong> Doubles, captures, and
                reaching Home do not grant extra turns.
              </li>
            </ul>
          </section>

          <section>
            <h3 className="text-base font-semibold text-white mb-1.5 flex items-center gap-2">
              <Lock className="w-4 h-4 text-rose-400" />
              <span>Capture Requirement for Home Path</span>
            </h3>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                Every player starts with <strong className="text-white">0/1 captures</strong> and
                their colored home corridor locked.
              </li>
              <li>
                You must personally capture at least <strong className="text-white">1 opponent piece</strong>{' '}
                before any of your pieces can enter your colored home corridor.
              </li>
              <li>
                A capture by your teammate does <strong className="text-white">not</strong> unlock
                your home path—each player must earn their own first capture.
              </li>
              <li>
                Once unlocked, all four of your pieces can enter your home corridor for the rest of
                the match.
              </li>
            </ul>
          </section>

          <section>
            <h3 className="text-base font-semibold text-white mb-1.5 flex items-center gap-2">
              <Handshake className="w-4 h-4 text-emerald-400" />
              <span>Teammate Assistance System</span>
            </h3>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                Once a player completes all 4 of their own pieces (<strong className="text-white">All Pieces Completed</strong>),
                they become a helper for their partner.
              </li>
              <li>
                On their next scheduled turn, the helper must roll at least one <strong className="text-white">6</strong>{' '}
                (<strong className="text-white">Waiting for SIX to Assist</strong>).
              </li>
              <li>
                Once rolled, <strong className="text-white">TEAM ASSISTANCE ACTIVATED</strong> turns
                on permanently: all future rolls by the helper transfer into the teammate&apos;s
                combined cooperative dice pool.
              </li>
              <li>
                The teammate uses both their own dice and the helper&apos;s transferred dice to
                finish the remaining pieces and win with all 8 pieces home.
              </li>
            </ul>
          </section>
        </div>

        <div className="pt-4 border-t border-slate-700/70 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="py-2 px-5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm transition-colors cursor-pointer"
          >
            Back to Board
          </button>
        </div>
      </div>
    </div>
  );
};

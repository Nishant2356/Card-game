import { TypeBadge } from "@/components/CombatType";
import { matchup, typeBonus, typeMultiplier } from "@/socket-server/src/battleEngine/combatTypes";
import { Character, Move, TargetDetails } from "../../app/types";

interface TargetSelectionModalProps {
  battlefieldCards: any[];
  targetModal: {
    type: "single" | "double" | "select";
    deckid: string;
    moveMaker: Character;
    move: Move;
    player: "Player 1" | "Player 2";
  } | null;
  setTargetModal: React.Dispatch<
    React.SetStateAction<{
      type: "single" | "double" | "select";
      deckid: string;
      moveMaker: Character;
      move: Move;
      player: "Player 1" | "Player 2";
    } | null>
  >;
  tempTargets: TargetDetails[];
  toggleTempTarget: (card: any) => void;
  handleTargetConfirm: () => void;
  getUniqueKey: (player: string, id: string | number) => string;
}

const TargetSelectionModal: React.FC<TargetSelectionModalProps> = ({
  battlefieldCards,
  targetModal,
  setTargetModal,
  tempTargets,
  toggleTempTarget,
  handleTargetConfirm,
  getUniqueKey,
}) => {
  if (!targetModal) return null;

  const attack = targetModal.move.combatType;
  const user = targetModal.moveMaker.combatType;
  const damaging = targetModal.move.power > 0 && targetModal.move.category !== "STATUS";
  const isConfirmDisabled =
    targetModal.type === "select"
      ? tempTargets.length < 1
      : tempTargets.length !== (targetModal.type === "single" ? 1 : 2);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="max-w-2xl max-h-[90dvh] overflow-y-auto w-full bg-gradient-to-b from-neutral-900 to-black p-6 rounded-2xl border border-white/10 shadow-2xl">
        <div className="flex items-center justify-between mb-5 gap-2">
          <h3 className="text-white text-lg font-bold">
            Select{" "}
            {targetModal.type === "single"
              ? "1 Target"
              : targetModal.type === "double"
                ? "2 Targets"
                : `1+ Targets (${tempTargets.length} selected)`}{" "}
            for <span className="text-amber-400">{targetModal.move.name}</span>
          </h3>
          <div className="text-xs text-white/60 shrink-0">
            Move by <span className="font-semibold text-white">{targetModal.moveMaker.name}</span>
          </div>
        </div>

        <div className="mb-3 text-xs"><TypeBadge value={attack}/> {damaging && typeBonus(attack,user)>1 && "Matching type +25%"}{!damaging && "No type damage modifier"}</div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-6">
          {battlefieldCards
            .filter((c) => c.deckid !== targetModal.deckid)
            .sort(
              (a, b) =>
                Number(b.player === targetModal.player) -
                Number(a.player === targetModal.player)
            )
            .map((card) => {
              const rate = matchup(attack,card.character.combatType);
              const total = typeMultiplier(attack,user,card.character.combatType);
              const isMine = card.player === targetModal.player;
              const selected = tempTargets.some(
                (t) =>
                  t.player === card.player &&
                  t.targetIndex === card.activeIndex &&
                  t.deckid === card.deckid
              );

              const sideStyle = isMine
                ? "bg-emerald-500/[0.08] border-emerald-400/25 shadow-[0_0_18px_rgba(16,185,129,0.12)] hover:bg-emerald-500/[0.14]"
                : "bg-rose-500/[0.08] border-rose-400/25 shadow-[0_0_18px_rgba(244,63,94,0.12)] hover:bg-rose-500/[0.14]";

              return (
                <div
                  key={getUniqueKey("Target", `${card.player}-${card.deckid}`)}
                  onClick={() => toggleTempTarget(card)}
                  className={`p-2 min-w-0 rounded-xl cursor-pointer border transition-all flex flex-col items-center ${sideStyle} ${
                    selected
                      ? "ring-2 ring-amber-400 border-amber-300 scale-[1.02]"
                      : ""
                  }`}
                >
                  <img
                    src={card.character.image}
                    alt={card.character.name}
                    className="w-24 h-24 object-cover object-top rounded-lg border border-white/10"
                  />
                  <div className="mt-2.5 text-white font-semibold text-sm text-center truncate w-full">
                    {card.character.name}
                  </div>
                  <TypeBadge value={card.character.combatType}/>
                  {damaging && <div className="multiplier text-center mt-1" data-rate={rate}>
                    {rate>1 ? "Super effective" : rate<1 ? "Resisted" : "Neutral"}
                    <div>{total}&times; type damage</div>
                  </div>}
                  <div
                    className={`text-[11px] font-semibold mt-0.5 tracking-wide ${
                      isMine ? "text-emerald-300/85" : "text-rose-300/85"
                    }`}
                  >
                    {isMine ? "Your team" : "Opponent"}
                    {card.currentStats.hp === 0 && <span className="block">{card.activeIndex < 2 ? "Field" : "Bench"}</span>}
                  </div>
                </div>
              );
            })}
        </div>

        <div className="flex items-center justify-end gap-3">
          <button
            className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white/80 text-sm font-semibold transition"
            onClick={() => setTargetModal(null)}
          >
            Cancel
          </button>
          <button
            className={`px-5 py-2 rounded-xl text-sm font-bold transition ${
              isConfirmDisabled
                ? "bg-white/10 text-white/40 cursor-not-allowed"
                : "arena-action shadow-[0_0_16px_rgba(210,72,55,0.5)] hover:scale-105"
            }`}
            disabled={isConfirmDisabled}
            onClick={handleTargetConfirm}
          >
            Confirm Target
          </button>
        </div>
      </div>
    </div>
  );
};

export default TargetSelectionModal;

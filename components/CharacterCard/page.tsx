"use client";

import { TypeBadge } from "@/components/CombatType";
import { useState } from "react";
import { AiOutlineInfoCircle } from "react-icons/ai";
import { Heart, Sword, Shield, Zap, RotateCw } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import MoveSelectionModal from "@/components/modals/MoveSelectionModal";

type Move = { combatType?: import("@/socket-server/src/battleEngine/combatTypes").CombatType; name: string; type: string; power?: number; description?: string };
type Ability = { id?: string; name: string; description: string };
type Character = {
  combatType?: import("@/socket-server/src/battleEngine/combatTypes").CombatType;
  id: number;
  name: string;
  title: string;
  universe: string;
  image: string;
  stats: { spAttack: number; spDefense: number; hp: number; attack: number; defense: number; speed: number };
  movePool: Move[];
  abilities: Ability[];
  theme: { primaryColor: string; secondaryColor: string; borderColor: string; glowColor: string };
};

export default function CharacterCard({
  character,
  selected,
  selectionOrder,
  equippedMoves,
  onSelect,
  onInspect,
  onSelectionChange,
}: {
  character: Character;
  selected: boolean;
  selectionOrder?: number;
  equippedMoves?: Move[];
  onSelect: (id: number) => void;
  onInspect?: (id: number) => void;
  onSelectionChange: (id: number, data: { name: string; moves: Move[] }) => void;
}) {
  const [flipped, setFlipped] = useState(false);
  const [localMoves, setLocalMoves] = useState<Move[]>(character.movePool.slice(0, 4));
  const selectedMoves = equippedMoves && equippedMoves.length > 0 ? equippedMoves : localMoves;
  const [moveModalOpen, setMoveModalOpen] = useState(false);
  const [moveIndexToEdit, setMoveIndexToEdit] = useState<number | null>(null);

  const theme = character.theme || {
    primaryColor: "#00e6ff",
    secondaryColor: "#0033cc",
    borderColor: "#38bdf8",
    glowColor: "rgba(0, 150, 255, 0.55)",
  };

  const handleMoveClick = (e: React.MouseEvent, index: number) => {
    e.stopPropagation();
    setMoveIndexToEdit(index);
    setMoveModalOpen(true);
  };

  const handleMoveSelect = (newMove: Move) => {
    if (moveIndexToEdit !== null) {
      const updated = [...selectedMoves];
      updated[moveIndexToEdit] = newMove;
      setLocalMoves(updated);
      onSelectionChange(character.id, { name: character.name, moves: updated });
    }
    setMoveModalOpen(false);
  };

  const handleSelectClick = () => {
    onSelect(character.id);
    if (!selected) {
      onSelectionChange(character.id, { name: character.name, moves: selectedMoves });
    }
  };

  const handleFlip = (e: React.MouseEvent) => {
    e.stopPropagation();
    setFlipped((prev) => !prev);
  };

  const cardShadow = selected
    ? "0 0 13px 1px rgba(255, 154, 79, 0.62)"
    : `0 0 18px ${theme.glowColor}`;

  const cardBorder = selected ? "2px solid #ffffff" : `1.5px solid ${theme.borderColor}`;

  return (
    <TooltipProvider>
      <div
        className="picker-card relative select-none transition-all duration-300 ease-out hover:-translate-y-1.5 hover:scale-[1.03]"
        style={{ perspective: "1000px" }}
      >
        <div
          className={`relative w-full h-full transition-transform duration-500 ${
            flipped ? "[transform:rotateY(180deg)]" : ""
          }`}
          style={{
            transformStyle: "preserve-3d",
            borderRadius: "16px",
            boxShadow: cardShadow,
          }}
        >
          {/* ── FRONT SIDE (Full-Art + Bottom Stats) ─────────────────────── */}
          <div
            onClick={handleSelectClick}
            role="button"
            tabIndex={flipped ? -1 : 0}
            aria-pressed={selected}
            aria-label={character.name}
            onKeyDown={event => {
              if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) {
                event.preventDefault();
                handleSelectClick();
              }
            }}
            className="absolute inset-0 rounded-2xl overflow-hidden cursor-pointer bg-slate-950 flex flex-col justify-end"
            style={{
              backfaceVisibility: "hidden",
              border: cardBorder,
            }}
          >
            {/* Full-bleed Character Image */}
            <img
              src={character.image}
              alt={character.name}
              className="absolute inset-0 w-full h-full object-cover object-top transition-transform duration-300 hover:scale-105"
            />

            {/* Top-left Flip & Details (!) Buttons */}
            <div className="absolute top-2.5 left-2.5 z-20 flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleFlip}
                title="Flip to view abilities & moves"
                className="w-7 h-7 rounded-full bg-black/60 hover:bg-black/85 border border-white/25 text-white flex items-center justify-center backdrop-blur-sm transition"
              >
                <RotateCw className="w-3.5 h-3.5" />
              </button>
              {onInspect && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onInspect(character.id);
                  }}
                  title="Character details & loadout"
                  className="w-7 h-7 rounded-full bg-black/65 hover:bg-amber-500 border border-amber-400/50 text-amber-300 hover:text-black font-black text-xs flex items-center justify-center backdrop-blur-sm transition"
                >
                  !
                </button>
              )}
            </div>

            <div className="absolute top-2.5 right-2.5 z-20 flex flex-col items-center gap-1.5">
              <TypeBadge value={character.combatType} compact />
              {selected && selectionOrder !== undefined && (
                <span className="w-7 h-7 rounded-full bg-white text-black font-extrabold text-xs flex items-center justify-center shadow-lg">
                  {selectionOrder}
                </span>
              )}
            </div>

            {/* Bottom Gradient Overlay with Name + Base Stats */}
            <div className="relative z-10 pt-10 pb-2.5 px-2.5 bg-gradient-to-t from-black/95 via-black/80 to-transparent">
              <h3 className="text-center text-white font-extrabold text-xs tracking-wider uppercase leading-tight drop-shadow mb-2 line-clamp-2">
                {character.name}
              </h3>

              <div className="grid grid-cols-3 gap-1 border-t border-white/15 pt-1.5 text-center">
                <div className="flex flex-col items-center">
                  <span className="flex items-center gap-0.5 text-[9px] text-white/60 font-semibold">
                    <Heart className="w-2.5 h-2.5 text-rose-400" /> HP
                  </span>
                  <span className="text-xs font-bold text-white leading-tight">
                    {character.stats?.hp ?? 0}
                  </span>
                </div>
                <div className="flex flex-col items-center">
                  <span className="flex items-center gap-0.5 text-[9px] text-white/60 font-semibold">
                    <Sword className="w-2.5 h-2.5 text-amber-400" /> ATK
                  </span>
                  <span className="text-xs font-bold text-white leading-tight">
                    {character.stats?.attack ?? 0}
                  </span>
                </div>
                <div className="flex flex-col items-center">
                  <span className="flex items-center gap-0.5 text-[9px] text-white/60 font-semibold">
                    <Shield className="w-2.5 h-2.5 text-sky-400" /> DEF
                  </span>
                  <span className="text-xs font-bold text-white leading-tight">
                    {character.stats?.defense ?? 0}
                  </span>
                </div>
                <div className="flex flex-col items-center">
                  <span className="text-[9px] text-orange-200 font-semibold">SpA</span>
                  <span className="text-xs font-bold text-white leading-tight">{character.stats.spAttack}</span>
                </div>
                <div className="flex flex-col items-center">
                  <span className="text-[9px] text-indigo-200 font-semibold">SpD</span>
                  <span className="text-xs font-bold text-white leading-tight">{character.stats.spDefense}</span>
                </div>
                <div className="flex flex-col items-center">
                  <span className="flex items-center gap-0.5 text-[9px] text-white/60 font-semibold">
                    <Zap className="w-2.5 h-2.5 text-emerald-400" /> SPE
                  </span>
                  <span className="text-xs font-bold text-white leading-tight">
                    {character.stats?.speed ?? 0}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* ── BACK SIDE (Abilities & Moves) ────────────────────────────── */}
          <div
            className="absolute inset-0 rounded-2xl overflow-hidden flex flex-col p-2.5 text-white"
            style={{
              transform: "rotateY(180deg)",
              backfaceVisibility: "hidden",
              border: cardBorder,
              background: `linear-gradient(160deg, #0f172a 0%, ${theme.secondaryColor} 100%)`,
            }}
          >
            {/* Header + Flip Back Button */}
            <div className="flex items-center justify-between border-b border-white/15 pb-1.5 mb-2">
              <span className="text-xs font-bold truncate pr-2">{character.name}</span>
              <button
                type="button"
                onClick={handleFlip}
                title="Flip back to front"
                className="px-2 py-0.5 rounded-full bg-white/15 hover:bg-white/25 text-[10px] font-semibold flex items-center gap-1 transition shrink-0"
              >
                <RotateCw className="w-3 h-3" /> Flip
              </button>
            </div>

            {/* Abilities */}
            {Array.isArray(character.abilities) && character.abilities.length > 0 && (
              <div className="mb-2">
                <div className="text-[9px] uppercase tracking-wider text-white/50 font-semibold mb-1">
                  Abilities
                </div>
                <div className="space-y-1 max-h-16 overflow-y-auto pr-0.5">
                  {character.abilities.map((ability, idx) => (
                    <div
                      key={ability.id || idx}
                      className="flex items-center justify-between text-[10px] bg-black/35 border border-white/10 rounded-md px-2 py-1"
                    >
                      <span className="truncate font-medium">✨ {ability.name}</span>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <AiOutlineInfoCircle className="ml-1 shrink-0 text-white/60 hover:text-white cursor-pointer" />
                        </TooltipTrigger>
                        <TooltipContent className="max-w-xs">
                          {ability.description || "No description available"}
                        </TooltipContent>
                      </Tooltip>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Moves */}
            <div className="flex-1 flex flex-col min-h-0">
              <div className="text-[9px] uppercase tracking-wider text-white/50 font-semibold mb-1">
                Moves (Click to swap)
              </div>
              <ul className="space-y-1.5 flex-1 overflow-y-auto pr-0.5">
                {selectedMoves.map((move, idx) => (
                  <li
                    key={idx}
                    onClick={(e) => handleMoveClick(e, idx)}
                    data-combat={move.combatType} className="type-move flex items-center justify-between text-[10px] font-semibold px-2 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 cursor-pointer transition"
                  >
                    <span><TypeBadge value={move.combatType} compact/><span>{move.name}</span></span>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <AiOutlineInfoCircle
                          className="ml-1.5 shrink-0 text-white/60 hover:text-white"
                          onClick={(e) => e.stopPropagation()}
                        />
                      </TooltipTrigger>
                      <TooltipContent className="max-w-xs">
                        {move.description || "No description available"}
                      </TooltipContent>
                    </Tooltip>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        <MoveSelectionModal
          open={moveModalOpen}
          onClose={() => setMoveModalOpen(false)}
          movePool={character.movePool}
          onSelect={handleMoveSelect}
        />
      </div>
    </TooltipProvider>
  );
}

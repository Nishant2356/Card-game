"use client";

import { TypeBadge } from "@/components/CombatType";
import { Move, Character, type StatStages } from "@/app/types";
import { useState } from "react";
import { needsNeutralAttack, cloneActive, hpMoveFailure } from "@/lib/battleEngine/engine";
import { AiOutlineInfoCircle } from "react-icons/ai";
import { RotateCw } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

interface BattleCardProps {
  crystalClone?: boolean;
  substituteHP?: number;
  character: Character;
  currentHP: number;
  maxHP: number;
  currentStats: { hp: number; attack: number; defense: number; speed: number };
  statStages?: Partial<StatStages>;
  moveCooldowns?: { [moveName: string]: number };
  lockedMoveIds?: Move["id"][];
  selectedMoves?: Move[];
  onMoveSelect?: (move: Move | null) => void;
  selectedMove?: Move | null;
  pendingSwitch?: { benchCharacterName: string } | null;
  onUndoSwitch?: () => void;
  disabled?: boolean;
  isGlowing?: boolean;
  isTargetGlowing?: boolean;
}

export default function BattleCard({
  character,
  currentHP,
  maxHP,
  currentStats,
  statStages,
  moveCooldowns,
  crystalClone,
  substituteHP,
  lockedMoveIds,
  selectedMoves: initialSelectedMoves,
  onMoveSelect,
  selectedMove,
  pendingSwitch = null,
  onUndoSwitch,
  disabled = false,
  isGlowing = false,
  isTargetGlowing = false,
}: BattleCardProps) {
  const [flipped, setFlipped] = useState(false);

  const selectedMoves =
    initialSelectedMoves && initialSelectedMoves.length > 0
      ? initialSelectedMoves
      : character.movePool.slice(0, 4);

  const theme = character.theme || {
    primaryColor: "#00e6ff",
    secondaryColor: "#0033cc",
    borderColor: "#38bdf8",
    glowColor: "rgba(0, 150, 255, 0.7)",
  };

  const hpPercent = Math.max(0, Math.min(100, (currentHP / (maxHP || 100)) * 100));
  const hpColor =
    hpPercent > 50 ? "bg-emerald-400" : hpPercent > 30 ? "bg-amber-400" : "bg-rose-500";

  const glowStyle = isGlowing
    ? { boxShadow: `0 0 12px 2px ${theme.primaryColor}, 0 0 32px 7px ${theme.glowColor}` }
    : isTargetGlowing
      ? { boxShadow: "0 0 22px 6px rgba(244, 63, 94, 0.85)" }
      : { boxShadow: `0 0 18px ${theme.glowColor}` };

  const handleMoveClick = (move: Move) => {
    if (disabled) return;
    if (selectedMove?.name === move.name) {
      onMoveSelect?.(null);
    } else {
      onMoveSelect?.(move);
    }
  };

  const handleFlip = (e: React.MouseEvent) => {
    e.stopPropagation();
    setFlipped((prev) => !prev);
  };

  return (
    <TooltipProvider>
      <div className="card-container relative select-none" style={{ perspective: "1000px" }}>
        <div
          className={`card relative ${flipped ? "flipped" : ""}`}
          style={{
            width: "190px",
            height: "295px",
            borderRadius: "16px",
            transformStyle: "preserve-3d",
            transition: "transform 0.6s, box-shadow 0.3s",
            ...glowStyle,
          }}
        >
          {/* Floating HP Bar */}
          <div className="absolute top-2.5 left-2.5 right-10 h-2 bg-black/60 border border-white/20 rounded-full overflow-hidden z-30 backdrop-blur-sm">
            <div
              className={`h-full ${hpColor} transition-all duration-300`}
              style={{ width: `${hpPercent}%` }}
            />
          </div>

          {/* Flip Button */}
          <button
            type="button"
            onClick={handleFlip}
            title={flipped ? "Show moves" : "Show live stats"}
            className="absolute top-1.5 right-2 z-30 w-6 h-6 rounded-full bg-black/65 hover:bg-black/90 border border-white/25 text-white flex items-center justify-center backdrop-blur-sm transition"
          >
            <RotateCw className="w-3 h-3" />
          </button>

          {/* ── FRONT SIDE (Full-Bleed Art + Glassmorphic Move Overlay) ─── */}
          <div
            className="card-side absolute inset-0 rounded-2xl overflow-hidden flex flex-col justify-end bg-neutral-950"
            style={{
              backfaceVisibility: "hidden",
              border: `2px solid ${theme.borderColor}`,
            }}
          >
            {/* Full-bleed Character Portrait */}
            <img
              src={character.image}
              alt={character.name}
              className="absolute inset-0 w-full h-full object-cover object-top"
            />

            {/* Bottom Gradient + Controls */}
            <div className="relative z-10 pt-10 pb-2 px-2 bg-gradient-to-t from-black/95 via-black/80 to-transparent">
              <div className="flex items-center justify-between gap-1 mb-1">
                <h2 className="text-xs font-extrabold text-white truncate drop-shadow">
                  <TypeBadge value={character.combatType} compact/> {character.name}
                </h2>
                <span className="text-[10px] font-bold text-white/80 shrink-0">
                  {Math.max(0, currentHP)}/{maxHP}
                </span>
              </div>

              {/* Compact Abilities Row */}
              {Array.isArray(character.abilities) && character.abilities.length > 0 && (
                <div className="flex flex-wrap gap-1 mb-1.5">
                  {character.abilities.map((ability, idx) => (
                    <Tooltip key={ability.id || idx}>
                      <TooltipTrigger asChild>
                        <span className="inline-flex items-center gap-0.5 text-[9px] px-1.5 py-0.5 rounded-full bg-white/10 border border-white/15 text-white/90 backdrop-blur-sm cursor-help">
                          ✨ {ability.name}
                        </span>
                      </TooltipTrigger>
                      <TooltipContent className="max-w-xs">
                        {ability.description || "No description available"}
                      </TooltipContent>
                    </Tooltip>
                  ))}
                </div>
              )}

              {/* Move List or Pending Switch Lock */}
              {pendingSwitch ? (
                <div className="mt-1 p-2 rounded-xl bg-red-950/90 border border-red-400/50 text-center space-y-1.5 backdrop-blur-md">
                  <div className="text-[10px] font-bold text-indigo-200 uppercase tracking-wide">
                    🔄 Switching to
                  </div>
                  <div className="text-xs font-extrabold text-white truncate">
                    {pendingSwitch.benchCharacterName}
                  </div>
                  {onUndoSwitch && !disabled && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onUndoSwitch();
                      }}
                      className="w-full py-1 rounded-lg bg-rose-500/80 hover:bg-rose-500 text-white text-[10px] font-bold transition"
                    >
                      Undo Switch
                    </button>
                  )}
                </div>
              ) : (
              <ul className="space-y-1">
                {selectedMoves.map((move, idx) => {
                  const isSelected = selectedMove?.name === move.name;
                  const cooldownLeft = moveCooldowns?.[move.name] ?? 0;
                  const locked = lockedMoveIds?.includes(move.id);
                  const waiting = cloneActive(move, crystalClone);
                  const lowAttack = needsNeutralAttack(move, statStages?.attack);
                  const reason = lowAttack ? "Requires Attack stage 0 or higher." : waiting ? "A Crystal Clone is already waiting." : hpMoveFailure(move, currentHP, maxHP, substituteHP);
                  const unavailable = locked || cooldownLeft > 0 || !!reason;
                  const isDisabled = unavailable || (!!selectedMove && !isSelected);

                  return (
                    <li
                      key={idx}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (isDisabled) return;
                        handleMoveClick(move);
                      }}
                      data-combat={move.combatType} data-chosen={isSelected} data-unavailable={unavailable}
                      className={`type-move flex items-center justify-between text-[10px] font-semibold px-2 py-1 rounded-lg border backdrop-blur-md transition ${
                        isSelected
                          ? "bg-gradient-to-r from-amber-400 to-orange-500 text-black border-amber-200 shadow-[0_0_10px_rgba(251,191,36,0.7)]"
                          : unavailable
                            ? "bg-slate-900/80 text-white/40 border-white/10 cursor-not-allowed"
                            : "bg-black/55 hover:bg-white/20 text-white border-white/20 cursor-pointer"
                      }`}
                      style={{
                        opacity: disabled ? 0.45 : isDisabled && !unavailable ? 0.5 : 1,
                        cursor: disabled || unavailable ? "not-allowed" : "pointer",
                      }}
                    >
                      <span><TypeBadge value={move.combatType} compact/><span>{move.name}</span></span>
                      <span className="flex items-center shrink-0 ml-1">
                        {unavailable && (
                          <span className="text-[9px] px-1 rounded bg-amber-500/25 text-amber-300 mr-1">
                            {locked ? "Locked" : cooldownLeft > 0 ? `⏳${cooldownLeft}t` : lowAttack ? "Needs ATK 0+" : waiting || substituteHP ? "Active" : "Low HP"}
                          </span>
                        )}
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <AiOutlineInfoCircle
                              className="cursor-pointer opacity-75 hover:opacity-100"
                              onClick={(e) => e.stopPropagation()}
                            />
                          </TooltipTrigger>
                          <TooltipContent className="max-w-xs">
                            <TypeBadge value={move.combatType}/> {locked ? "Already used successfully this battle." : cooldownLeft > 0
                              ? `On cooldown (${cooldownLeft} turn${cooldownLeft > 1 ? "s" : ""} remaining)`
                              : reason ?? move.description}
                          </TooltipContent>
                        </Tooltip>
                      </span>
                    </li>
                  );
                })}
              </ul>
              )}
            </div>
          </div>

          {/* ── BACK SIDE (Dimmed Full-Bleed Art + Live Stats) ──────────── */}
          <div
            className="card-side absolute inset-0 rounded-2xl overflow-hidden flex flex-col justify-center p-3 text-white bg-neutral-950"
            style={{
              transform: "rotateY(180deg)",
              backfaceVisibility: "hidden",
              border: `2px solid ${theme.borderColor}`,
            }}
            onClick={handleFlip}
          >
            <img
              src={character.image}
              alt={character.name}
              className="absolute inset-0 w-full h-full object-cover object-top opacity-25 blur-[2px]"
            />
            <div className="relative z-10 bg-black/60 backdrop-blur-md rounded-xl p-2.5 border border-white/10">
              <h2 className="text-center text-xs font-extrabold uppercase tracking-wider mb-2.5 text-white">
                <TypeBadge value={character.combatType} compact /> {character.name} — Stats
              </h2>
              {Object.entries(currentStats).map(([key, value]) => {
                const stage = statStages?.[key as keyof StatStages] ?? 0;
                const label = key === "spAttack" ? "SpA" : key === "spDefense" ? "SpD" : key.toUpperCase();
                const stageBadge = stage > 0 ? ` (+${stage})` : stage < 0 ? ` (${stage})` : "";
                return (
                  <div
                    key={key}
                    className="my-1 flex items-center justify-between gap-1"
                  >
                    <span className="font-bold text-[10px] w-12 text-white/80">
                      {label}
                    </span>
                    <div className="flex-1 bg-white/15 h-2 rounded-full overflow-hidden border border-white/10">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.min(100, Math.max(0, Number(value) * 100 / (key === "hp" ? maxHP : 275)))}%`,
                          background: `linear-gradient(90deg, ${theme.primaryColor}, ${theme.secondaryColor})`,
                        }}
                      />
                    </div>
                    <span className="text-[10px] font-bold w-12 text-right">
                      {value}
                      {stageBadge && (
                        <span className={stage > 0 ? "text-emerald-400" : "text-rose-400"}>
                          {stageBadge}
                        </span>
                      )}
                    </span>
                  </div>
                );
              })}
              <div className="flex justify-between gap-2 border-t border-white/15 pt-1 text-[10px] font-bold">
                {(["accuracy", "evasiveness"] as const).map(key => {
                  const stage = statStages?.[key] ?? 0;
                  return (
                    <span key={key} title={key}>
                      {key === "accuracy" ? "ACC" : "EVA"}{" "}
                      <span className={stage > 0 ? "text-emerald-400" : stage < 0 ? "text-rose-400" : "text-white/80"}>
                        {stage > 0 ? "+" : ""}{stage}
                      </span>
                    </span>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        <style>{`
          .card { position: relative; }
          .flipped { transform: rotateY(180deg); }
          @media (max-width: 768px) {
            .card { width: 150px !important; height: 235px !important; }
          }
        `}</style>
      </div>
    </TooltipProvider>
  );
}

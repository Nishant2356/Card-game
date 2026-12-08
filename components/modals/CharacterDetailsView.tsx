"use client";

import React, { useEffect, useState } from "react";
import { ArrowLeft, Heart, Shield, Sparkles, Sword, Zap, AlertCircle, RotateCcw, Check } from "lucide-react";
import { Button } from "@/components/ui/button";

type MoveItem = {
  name: string;
  type: string;
  power?: number;
  accuracy?: number;
  cooldown?: number;
  description?: string;
};

type AbilityItem = {
  id?: string;
  name: string;
  description: string;
};

type CharacterItem = {
  id: number;
  name: string;
  title: string;
  universe: string;
  image: string;
  description?: string;
  stats: { hp: number; attack: number; defense: number; speed: number };
  movePool: MoveItem[];
  abilities: AbilityItem[];
  theme: { primaryColor: string; secondaryColor: string; borderColor: string; glowColor: string };
};

export default function CharacterDetailsView({
  character,
  initialMoves,
  onBack,
  onSaveLoadout,
}: {
  character: CharacterItem;
  initialMoves: MoveItem[];
  onBack: () => void;
  onSaveLoadout: (characterId: number, moves: MoveItem[]) => void;
}) {
  const [equipped, setEquipped] = useState<MoveItem[]>(
    initialMoves.length > 0 ? initialMoves : character.movePool.slice(0, 4)
  );
  const [inspectedMove, setInspectedMove] = useState<MoveItem | null>(
    equipped[0] ?? character.movePool[0] ?? null
  );
  const [moveDetailsMap, setMoveDetailsMap] = useState<Record<string, any>>({});
  const [tilt, setTilt] = useState<{ rx: number; ry: number; gx: number; gy: number } | null>(null);

  const theme = character.theme || {
    primaryColor: "#6366f1",
    secondaryColor: "#1e1b4b",
    borderColor: "#818cf8",
    glowColor: "rgba(99, 102, 241, 0.7)",
  };

  // Fetch full move metadata (cooldown, targetTypes, contact, etc.) for rich tooltips
  useEffect(() => {
    const names = character.movePool.map((m) => m.name).filter(Boolean);
    if (names.length === 0) return;
    fetch(`/api/moveByName?names=${encodeURIComponent(names.join(","))}`)
      .then((res) => (res.ok ? res.json() : []))
      .then((rows: any[]) => {
        const map: Record<string, any> = {};
        for (const r of rows) map[r.name] = r;
        setMoveDetailsMap(map);
      })
      .catch(() => {});
  }, [character]);

  const reserveMoves = character.movePool.filter(
    (m) => !equipped.some((e) => e.name === m.name)
  );

  const handleUnequip = (moveName: string) => {
    setEquipped((prev) => prev.filter((m) => m.name !== moveName));
  };

  const handleEquip = (move: MoveItem) => {
    if (equipped.some((m) => m.name === move.name)) return;
    if (equipped.length >= 4) {
      // Replace the last slot so customization stays 1-click smooth
      setEquipped((prev) => [...prev.slice(0, 3), move]);
    } else {
      setEquipped((prev) => [...prev, move]);
    }
    setInspectedMove(move);
  };

  const handleReset = () => {
    const defaults = character.movePool.slice(0, 4);
    setEquipped(defaults);
    setInspectedMove(defaults[0] ?? null);
  };

  const handleSave = () => {
    if (equipped.length === 0) return;
    onSaveLoadout(character.id, equipped);
    onBack();
  };

  const inspectedFull = inspectedMove ? moveDetailsMap[inspectedMove.name] : null;

  return (
    <div className="relative flex flex-col bg-gradient-to-br from-[#060919] via-[#0a0f2c] to-black text-white overflow-y-auto max-h-[84vh] rounded-2xl p-4 sm:p-6">
      {/* Ambient background glow matching character theme */}
      <div
        className="pointer-events-none absolute inset-0 opacity-20 blur-3xl -z-10"
        style={{
          background: `radial-gradient(circle at 50% 45%, ${theme.glowColor}, transparent 65%)`,
        }}
      />

      {/* ── TOP BAR ──────────────────────────────────────────────────────── */}
      <header className="max-w-7xl w-full mx-auto flex flex-wrap items-center justify-between gap-4 mb-6">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/5 hover:bg-white/15 border border-white/15 text-xs sm:text-sm font-bold tracking-wide uppercase transition"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Selection
        </button>

        <div className="text-center">
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-wide uppercase">
            Character Details &amp; Loadout
          </h1>
          <p className="text-xs text-white/55">
            Configure Move Pool • View Stats &amp; Passives
          </p>
        </div>

        <div className="px-4 py-1.5 rounded-xl bg-white/5 border border-white/15 text-xs font-bold tracking-wider uppercase text-indigo-300">
          {character.universe || "Multiverse"}
        </div>
      </header>

      {/* ── 3-COLUMN SHOWCASE ────────────────────────────────────────────── */}
      <main className="max-w-7xl w-full mx-auto flex-1 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        {/* LEFT PANEL: Character Details, Stats, Passives */}
        <section className="lg:col-span-4 bg-white/[0.04] backdrop-blur-xl border border-white/10 rounded-2xl p-5 space-y-5 shadow-2xl">
          <div>
            <h2 className="text-2xl font-black uppercase tracking-tight text-white">
              {character.name}
            </h2>
            <p className="text-xs text-indigo-300 font-semibold mt-0.5">
              {character.title} • {character.universe}
            </p>
            {character.description && (
              <p className="mt-3 text-xs text-white/75 leading-relaxed bg-black/35 border border-white/10 rounded-xl p-3">
                {character.description}
              </p>
            )}
          </div>

          {/* Base Attributes */}
          <div>
            <div className="text-[11px] uppercase tracking-wider text-white/50 font-bold mb-2.5">
              Base Attributes
            </div>
            <div className="space-y-2.5">
              {[
                { label: "HP", val: character.stats.hp, icon: Heart, bar: "from-emerald-400 to-teal-500", text: "text-emerald-300" },
                { label: "ATK", val: character.stats.attack, icon: Sword, bar: "from-rose-400 to-red-500", text: "text-rose-300" },
                { label: "DEF", val: character.stats.defense, icon: Shield, bar: "from-sky-400 to-blue-500", text: "text-sky-300" },
                { label: "SPD", val: character.stats.speed, icon: Zap, bar: "from-amber-300 to-orange-500", text: "text-amber-300" },
              ].map(({ label, val, icon: Icon, bar, text }) => (
                <div key={label} className="flex items-center gap-2.5">
                  <span className="flex items-center gap-1.5 w-14 text-xs font-bold text-white/80">
                    <Icon className={`w-3.5 h-3.5 ${text}`} /> {label}
                  </span>
                  <div className="flex-1 h-2 bg-white/10 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full bg-gradient-to-r ${bar}`}
                      style={{ width: `${Math.min(100, Math.max(0, val))}%` }}
                    />
                  </div>
                  <span className={`w-8 text-right text-xs font-extrabold ${text}`}>{val}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Passive Abilities */}
          <div>
            <div className="text-[11px] uppercase tracking-wider text-white/50 font-bold mb-2">
              Passive Abilities
            </div>
            <div className="space-y-2">
              {Array.isArray(character.abilities) && character.abilities.length > 0 ? (
                character.abilities.map((ab, idx) => (
                  <div
                    key={ab.id || idx}
                    className="p-3 rounded-xl bg-black/40 border border-white/10 space-y-1"
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold text-white uppercase tracking-wide">
                      <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                      {ab.name}
                    </div>
                    <p className="text-[11px] text-white/70 leading-snug">
                      {ab.description || "Passive battle effect."}
                    </p>
                  </div>
                ))
              ) : (
                <p className="text-xs text-white/45">No passive abilities listed.</p>
              )}
            </div>
          </div>
        </section>

        {/* CENTER: Smooth Hover-Interactive 3D Card Showcase */}
        <section className="lg:col-span-4 flex flex-col items-center justify-center py-6 relative">
          <div
            className="relative cursor-pointer"
            style={{ perspective: "1200px" }}
            onMouseMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const nx = (e.clientX - rect.left) / rect.width;
              const ny = (e.clientY - rect.top) / rect.height;
              setTilt({
                rx: (0.5 - ny) * 24,
                ry: (nx - 0.5) * 28,
                gx: nx * 100,
                gy: ny * 100,
              });
            }}
            onMouseLeave={() => setTilt(null)}
          >
            <div
              className={`relative w-[240px] h-[355px] rounded-2xl overflow-hidden ${
                tilt === null ? "showcase-float" : ""
              }`}
              style={{
                border: `2.5px solid ${theme.borderColor}`,
                boxShadow: tilt
                  ? `0 0 55px ${theme.glowColor}, 0 24px 55px rgba(0,0,0,0.85)`
                  : `0 0 36px ${theme.glowColor}, 0 18px 45px rgba(0,0,0,0.75)`,
                transform: tilt
                  ? `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) scale(1.05)`
                  : undefined,
                transition: "transform 0.18s ease-out, box-shadow 0.25s ease-out",
              }}
            >
              <img
                src={character.image}
                alt={character.name}
                className="w-full h-full object-cover object-top"
              />
              {/* Holographic glare following cursor */}
              <div
                className="pointer-events-none absolute inset-0 transition-opacity duration-200"
                style={{
                  opacity: tilt ? 0.55 : 0,
                  background: tilt
                    ? `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, rgba(255,255,255,0.45), transparent 55%)`
                    : undefined,
                }}
              />
              <div className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-black via-black/75 to-transparent">
                <div className="text-lg font-black uppercase tracking-wider text-center">
                  {character.name}
                </div>
                <div className="text-[11px] text-center text-white/65">
                  {character.title}
                </div>
              </div>
            </div>
          </div>

          {/* Pedestal Ring */}
          <div
            className="mt-5 w-52 h-4 rounded-full blur-sm opacity-75"
            style={{
              background: `radial-gradient(ellipse at center, ${theme.borderColor}, transparent 70%)`,
            }}
          />
          <p className="mt-2 text-[11px] text-white/45">
            Hover over card to tilt in 3D
          </p>
        </section>

        {/* RIGHT PANEL: Move Pool Customization + ! Move Inspector */}
        <section className="lg:col-span-4 bg-white/[0.04] backdrop-blur-xl border border-white/10 rounded-2xl p-5 flex flex-col gap-4 shadow-2xl">
          <div>
            <h3 className="text-sm font-extrabold uppercase tracking-wider">
              Move Pool Customization
            </h3>
            <p className="text-xs text-white/55">
              Equip up to 4 active moves • Click <span className="text-amber-300 font-bold">!</span> to inspect
            </p>
          </div>

          {/* Equipped Moves (4/4) */}
          <div>
            <div className="text-[11px] uppercase tracking-wider text-emerald-300/80 font-bold mb-2">
              Equipped Moves ({equipped.length}/4)
            </div>
            <div className="space-y-2">
              {equipped.map((m) => {
                const full = moveDetailsMap[m.name];
                const isInspected = inspectedMove?.name === m.name;
                return (
                  <div
                    key={m.name}
                    onClick={() => handleUnequip(m.name)}
                    className={`flex items-center justify-between p-2.5 rounded-xl border cursor-pointer transition ${
                      isInspected
                        ? "bg-indigo-500/20 border-indigo-400"
                        : "bg-black/45 border-white/15 hover:bg-white/10"
                    }`}
                  >
                    <div className="min-w-0 pr-2">
                      <div className="text-xs font-bold text-white truncate">{m.name}</div>
                      <div className="text-[10px] text-white/60">
                        {full?.moveType || m.type} • Pwr {full?.power ?? m.power ?? 0} • Acc {full?.accuracy ?? m.accuracy ?? 100}%
                        {(full?.cooldown ?? 0) > 0 ? ` • CD ${full.cooldown}t` : ""}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setInspectedMove(m);
                      }}
                      title="Inspect move details"
                      className="w-6 h-6 rounded-full bg-amber-500/20 hover:bg-amber-500/40 border border-amber-400/40 text-amber-300 text-xs font-black flex items-center justify-center shrink-0"
                    >
                      !
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Available Move Reserve */}
          {reserveMoves.length > 0 && (
            <div>
              <div className="text-[11px] uppercase tracking-wider text-white/50 font-bold mb-2">
                Available Move Reserve (Click to equip)
              </div>
              <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                {reserveMoves.map((m) => {
                  const full = moveDetailsMap[m.name];
                  return (
                    <div
                      key={m.name}
                      onClick={() => handleEquip(m)}
                      className="flex items-center justify-between p-2 rounded-xl bg-white/[0.03] hover:bg-white/10 border border-white/10 cursor-pointer transition"
                    >
                      <div className="min-w-0 pr-2">
                        <div className="text-xs font-semibold text-white/90 truncate">{m.name}</div>
                        <div className="text-[10px] text-white/50">
                          {full?.moveType || m.type} • Pwr {full?.power ?? m.power ?? 0}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setInspectedMove(m);
                        }}
                        title="Inspect move details"
                        className="w-6 h-6 rounded-full bg-amber-500/20 hover:bg-amber-500/40 border border-amber-400/40 text-amber-300 text-xs font-black flex items-center justify-center shrink-0"
                      >
                        !
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Inspected Move Description Box */}
          {inspectedMove && (
            <div className="p-3 rounded-xl bg-black/55 border border-amber-400/30 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-amber-300 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5" /> {inspectedMove.name}
                </span>
                <span className="text-[10px] text-white/55 uppercase">
                  {inspectedFull?.target || inspectedFull?.targetTypes?.[0] || "single"}
                </span>
              </div>
              <p className="text-[11px] text-white/80 leading-relaxed">
                {inspectedFull?.description || inspectedMove.description || "No description available."}
              </p>
            </div>
          )}

          {/* Bottom Actions */}
          <div className="flex items-center gap-3 pt-1">
            <Button
              type="button"
              onClick={handleReset}
              className="flex-1 bg-white/10 hover:bg-white/15 text-white text-xs font-bold uppercase"
            >
              <RotateCcw className="w-3.5 h-3.5 mr-1.5" /> Reset Moves
            </Button>
            <Button
              type="button"
              onClick={handleSave}
              disabled={equipped.length === 0}
              className="flex-1 bg-gradient-to-r from-indigo-500 via-purple-500 to-indigo-600 text-white text-xs font-bold uppercase shadow-[0_0_20px_rgba(139,92,246,0.5)] hover:scale-[1.02] transition"
            >
              <Check className="w-3.5 h-3.5 mr-1.5" /> Save Loadout
            </Button>
          </div>
        </section>
      </main>

      <style>{`
        @keyframes showcaseFloat {
          0%   { transform: rotateY(-12deg) translateY(0px); }
          50%  { transform: rotateY(12deg) translateY(-8px); }
          100% { transform: rotateY(-12deg) translateY(0px); }
        }
        .showcase-float {
          animation: showcaseFloat 6s ease-in-out infinite;
          transform-style: preserve-3d;
        }
      `}</style>
    </div>
  );
}

"use client";

import { combatTypes } from "@/socket-server/src/battleEngine/combatTypes";
import React, { useEffect, useState } from "react";
import { ABILITIES } from "@/lib/constants/abilities";
import { statusTypes } from "@/socket-server/src/battleEngine/statusEffects";
import { EffectType, MoveEffect, StatName, StatusEffect } from "@/app/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import toast, { Toaster } from "react-hot-toast";

const MOVE_CATEGORIES_LEGACY = ["target", "domain", "protection", "exception"];
const MOVE_ROLES = [
  "damage",
  "support",
  "selfsupport",
  "supportpartymember",
  "selfheal",
  "healpartymember",
  "durationeffect",
];
const MOVE_EFFECT_TAGS = ["buff", "debuff"];
const TARGET_TYPES_LEGACY = ["single", "double", "select", "all", "self"];

const ELEMENTS = ["normal", "fire", "ice", "water", "lightning", "dark", "psychic", "holy", "physical_force", "void"];
const CATEGORIES_V2 = ["DAMAGE", "STATUS", "DAMAGE_STATUS", "EXCEPTION"];
const TARGETS_V2 = ["SINGLE", "DOUBLE", "SELECT", "ALL", "SELF", "PARTY_MEMBER"];
const EFFECT_TYPES: EffectType[] = [
  "STAT_CHANGE",
  "BURN",
  "PARALYZE",
  "POISON",
  "SLEEP",
  "FREEZE",
  "FLINCH",
  "HEAL",
  "RECOIL",
];
const STATS: StatName[] = ["attack", "defense", "spAttack", "spDefense", "speed", "accuracy", "evasiveness"];

type StatStageRow = { stat: StatName; stage: number };

export default function AdminEntryPage() {
  const [tab, setTab] = useState<"move" | "character">("move");
  const [moves, setMoves] = useState<any[]>([]);
  const [characters, setCharacters] = useState<any[]>([]);
  const [editingPool, setEditingPool] = useState<number | null>(null);
  const [poolNames, setPoolNames] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  // ── Move Form State (1:1 with Prisma Move schema) ─────────────────────────
  const [moveName, setMoveName] = useState("");
  const [categories, setCategories] = useState<string[]>(["target"]);
  const [roles, setRoles] = useState<string[]>(["damage"]);
  const [effects, setEffects] = useState<string[]>([]);
  const [affectedStats, setAffectedStats] = useState<StatStageRow[]>([]);
  const [affectedStats2, setAffectedStats2] = useState<StatStageRow[]>([]);
  const [selfeffects, setSelfeffects] = useState<StatStageRow[]>([]);
  const [durationeffects, setDurationeffects] = useState<{ type: string; amount: number; mode: "damage" | "heal" }[]>([]);

  const [moveCombat, setMoveCombat] = useState("");
  const [charCombat, setCharCombat] = useState("");
  const [element, setElement] = useState("normal");
  const [category, setCategory] = useState("DAMAGE");
  const [priority, setPriority] = useState(0);
  const [target, setTarget] = useState("SINGLE");
  const [statuseffects, setStatusEffects] = useState<StatusEffect[]>([]);
  const [moveEffects, setMoveEffects] = useState<MoveEffect[]>([]);

  const [power, setPower] = useState(60);
  const [accuracy, setAccuracy] = useState(100);
  const [healamount, setHealamount] = useState(0);
  const [targetTypes, setTargetTypes] = useState<string[]>(["single"]);
  const [duration, setDuration] = useState(1);
  const [cooldown, setCooldown] = useState(0);
  const [moveType, setMoveType] = useState<"physical" | "special">("physical");
  const [contact, setContact] = useState(true);

  const [exceptionHandler, setExceptionHandler] = useState("");
  const [moveSound, setMoveSound] = useState("");
  const [animation, setAnimation] = useState("");
  const [moveDesc, setMoveDesc] = useState("");

  // ── Character Form State (1:1 with Prisma Character schema) ───────────────
  const [charName, setCharName] = useState("");
  const [charTitle, setCharTitle] = useState("");
  const [charUniverse, setCharUniverse] = useState("");
  const [charImage, setCharImage] = useState("");
  const [charDesc, setCharDesc] = useState("");
  const [hp, setHp] = useState(95);
  const [attack, setAttack] = useState(85);
  const [defense, setDefense] = useState(80);
  const [spAttack, setSpAttack] = useState(85);
  const [spDefense, setSpDefense] = useState(80);
  const [speed, setSpeed] = useState(90);
  const [primaryColor, setPrimaryColor] = useState("#6366f1");
  const [secondaryColor, setSecondaryColor] = useState("#312e81");
  const [borderColor, setBorderColor] = useState("#818cf8");
  const [glowColor, setGlowColor] = useState("rgba(99, 102, 241, 0.7)");
  const [selectedAbilityIds, setSelectedAbilityIds] = useState<string[]>([]);
  const [selectedMoveNames, setSelectedMoveNames] = useState<string[]>([]);

  const loadData = async () => {
    const [mRes, cRes] = await Promise.all([
      fetch("/api/admin/moves"),
      fetch("/api/admin/characters"),
    ]);
    if (mRes.ok) setMoves(await mRes.json());
    if (cRes.ok) setCharacters(await cRes.json());
  };

  useEffect(() => {
    loadData();
  }, []);

  const toggleItem = (list: string[], setList: (v: string[]) => void, val: string) => {
    setList(list.includes(val) ? list.filter((x) => x !== val) : [...list, val]);
  };

  // ── Stat Stage Row Helpers (for affectedStats / affectedStats2) ──────────
  const addStatRow = (setter: React.Dispatch<React.SetStateAction<StatStageRow[]>>) => {
    setter((prev) => [...prev, { stat: "attack", stage: 1 }]);
  };

  // ── Move Effects Builder Helpers ─────────────────────────────────────────
  const addEffectRow = () => {
    setMoveEffects((prev) => [
      ...prev,
      {
        type: "STAT_CHANGE",
        chance: 100,
        target: "TARGET",
        statChanges: [{ stat: "attack", stages: -1 }],
      },
    ]);
  };

  // ── Submit Move ──────────────────────────────────────────────────────────
  const handleCreateMove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!moveName.trim()) return toast.error("Move name is required");
    setSaving(true);
    try {
      const res = await fetch("/api/admin/moves", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: moveName.trim(),
          categories,
          roles,
          effects,
          affectedStats,
          affectedStats2,
          selfeffects,
          durationeffects,
          combatType: moveCombat,
          element,
          category,
          priority,
          target,
          statuseffects,
          moveEffects,
          power,
          accuracy,
          healamount,
          targetTypes,
          duration,
          cooldown,
          moveType,
          contact,
          exceptionHandler: exceptionHandler.trim() || null,
          moveSound: moveSound.trim() || null,
          animation: animation.trim() || null,
          description: moveDesc.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to add move");
      } else {
        toast.success(`Added move "${data.name}"!`);
        setMoveName("");
        setMoveDesc("");
        setAffectedStats([]);
        setAffectedStats2([]);
        setSelfeffects([]);
        setDurationeffects([]);
        setStatusEffects([]);
        setMoveEffects([]);
        setExceptionHandler("");
        setMoveSound("");
        setMoveCombat("");
        setAnimation("");
        await loadData();
      }
    } finally {
      setSaving(false);
    }
  };

  // ── Submit Character ─────────────────────────────────────────────────────
  const moveRefs = (names: string[]) => names.map(name => ({ id: moves.find(m => m.name === name).id, name }));

  const savePool = async (id: number) => {
    setSaving(true);
    try {
      const response = await fetch("/api/admin/characters", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, movePool: moveRefs(poolNames) }),
      });
      if (!response.ok) return toast.error("Could not save the move pool");
      setEditingPool(null);
      await loadData();
      toast.success("Move pool saved");
    } catch {
      toast.error("Could not refresh the move pool");
    } finally {
      setSaving(false);
    }
  };

  const handleCreateCharacter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!charName.trim()) return toast.error("Character name is required");
    setSaving(true);
    try {
      const abilitiesList = selectedAbilityIds
        .map((id) => (ABILITIES as Record<string, any>)[id])
        .filter(Boolean)
        .map((ab) => ({ id: ab.id, name: ab.name, description: ab.description }));

      const movePoolList = moveRefs(selectedMoveNames);

      const res = await fetch("/api/admin/characters", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          combatType: charCombat,
          name: charName.trim(),
          title: charTitle.trim() || "Fighter",
          universe: charUniverse.trim() || "Multiverse",
          image: charImage.trim() || "/images/landing-bg.png",
          description: charDesc.trim(),
          stats: { hp, attack, defense, spAttack, spDefense, speed },
          abilities: abilitiesList,
          movePool: movePoolList,
          theme: {
            primaryColor,
            secondaryColor,
            borderColor,
            glowColor,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to add character");
      } else {
        toast.success(`Added character "${data.name}"!`);
        setCharCombat("");
        setCharName("");
        setCharTitle("");
        setCharUniverse("");
        setCharImage("");
        setCharDesc("");
        setSelectedAbilityIds([]);
        setSelectedMoveNames([]);
        await loadData();
      }
    } finally {
      setSaving(false);
    }
  };

  const selectClass =
    "w-full h-9 rounded-md border border-white/20 bg-gray-800 px-3 text-sm text-white";
  const inputClass = "bg-gray-800/70 border-white/20 text-white placeholder:text-white/40";

  const renderChipGroup = (
    label: string,
    options: string[],
    selected: string[],
    setter: (v: string[]) => void
  ) => (
    <div className="border border-white/10 rounded-xl p-3 bg-black/30">
      <div className="text-xs font-semibold text-white/70 mb-2">{label}</div>
      <div className="flex flex-wrap gap-1.5">
        {options.map((opt) => {
          const active = selected.includes(opt);
          return (
            <button
              type="button"
              key={opt}
              onClick={() => toggleItem(selected, setter, opt)}
              className={`text-xs px-2.5 py-1 rounded-full border transition ${
                active
                  ? "bg-red-800 border-red-400 text-white"
                  : "bg-white/5 border-white/15 text-white/70 hover:bg-white/10"
              }`}
            >
              {opt}
            </button>
          );
        })}
      </div>
    </div>
  );

  const renderStatStageBuilder = (
    label: string,
    rows: StatStageRow[],
    setter: React.Dispatch<React.SetStateAction<StatStageRow[]>>
  ) => (
    <div className="border border-white/10 rounded-xl p-3 bg-black/30 space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-white/80">{label}</span>
        <Button type="button" size="sm" onClick={() => addStatRow(setter)} className="bg-emerald-600 hover:bg-emerald-500 h-7 text-xs">
          + Add Stat
        </Button>
      </div>
      {rows.length === 0 && <p className="text-xs text-white/40">None</p>}
      {rows.map((row, idx) => (
        <div key={idx} className="grid grid-cols-3 gap-2 items-center">
          <select
            value={row.stat}
            onChange={(e) =>
              setter((prev) =>
                prev.map((r, i) => (i === idx ? { ...r, stat: e.target.value as StatName } : r))
              )
            }
            className={selectClass}
          >
            {STATS.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <Input
            type="number"
            value={row.stage}
            onChange={(e) =>
              setter((prev) =>
                prev.map((r, i) => (i === idx ? { ...r, stage: Number(e.target.value) } : r))
              )
            }
            placeholder="stage (e.g. -1, 1, 2)"
            className={inputClass}
          />
          <Button
            type="button"
            variant="destructive"
            size="sm"
            onClick={() => setter((prev) => prev.filter((_, i) => i !== idx))}
          >
            Remove
          </Button>
        </div>
      ))}
    </div>
  );

  return (
    <div className="arena-stage admin-stage text-white p-6">
      <Toaster position="top-center" />
      <div className="max-w-7xl mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold">BackupDB Entry Studio</h1>
            <p className="text-sm text-white/60">
              All fields match <code>prisma/schema.prisma</code> and save to <code>prisma/backup-db.json</code>
            </p>
          </div>
          <div className="flex gap-2">
            <Button
              onClick={() => setTab("move")}
              className={tab === "move" ? "bg-red-800" : "bg-white/10 hover:bg-white/20"}
            >
              + Add Move ({moves.length})
            </Button>
            <Button
              onClick={() => setTab("character")}
              className={tab === "character" ? "bg-red-800" : "bg-white/10 hover:bg-white/20"}
            >
              + Add Character ({characters.length})
            </Button>
          </div>
        </header>

        {tab === "move" ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <Card className="lg:col-span-8 bg-neutral-900/95 border-white/10 text-white">
              <CardHeader>
                <CardTitle>New Move (All Schema Fields)</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleCreateMove} className="space-y-4">
                  {/* Basic & Classification */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="text-xs text-white/70">name *</label>
                      <Input
                        value={moveName}
                        onChange={(e) => setMoveName(e.target.value)}
                        placeholder="e.g. Thunderclap Flash"
                        className={inputClass}
                      />
                    </div>
                    <label className="text-xs text-white/70">Combat type
                      <select value={moveCombat} onChange={e=>setMoveCombat(e.target.value)} className={selectClass}>
                        <option value="">Untyped</option>
                        {combatTypes.map(t=><option key={t}>{t}</option>)}
                      </select>
                    </label>
                    <div>
                      <label className="text-xs text-white/70">element</label>
                      <select value={element} onChange={(e) => setElement(e.target.value)} className={selectClass}>
                        {ELEMENTS.map((el) => <option key={el} value={el}>{el}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="text-xs text-white/70">category (v2)</label>
                      <select value={category} onChange={(e) => setCategory(e.target.value)} className={selectClass}>
                        {CATEGORIES_V2.map((c) => <option key={c} value={c}>{c}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="text-xs text-white/70">moveType</label>
                      <select value={moveType} onChange={(e) => setMoveType(e.target.value as "physical" | "special")} className={selectClass}>
                        <option value="physical">physical</option>
                        <option value="special">special</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-xs text-white/70">target (v2)</label>
                      <select value={target} onChange={(e) => setTarget(e.target.value)} className={selectClass}>
                        {TARGETS_V2.map((t) => <option key={t} value={t}>{t}</option>)}
                      </select>
                    </div>
                    <div className="flex items-center gap-2 pt-5">
                      <input id="contact" type="checkbox" checked={contact} onChange={(e) => setContact(e.target.checked)} className="w-4 h-4" />
                      <label htmlFor="contact" className="text-sm text-white/80">contact (physical touch)</label>
                    </div>
                  </div>

                  {/* Numbers */}
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                    <div>
                      <label className="text-xs text-white/70">power</label>
                      <Input type="number" value={power} onChange={(e) => setPower(Number(e.target.value))} className={inputClass} />
                    </div>
                    <div>
                      <label className="text-xs text-white/70">accuracy</label>
                      <Input type="number" value={accuracy} onChange={(e) => setAccuracy(Number(e.target.value))} className={inputClass} />
                    </div>
                    <div>
                      <label className="text-xs text-white/70">healamount</label>
                      <Input type="number" value={healamount} onChange={(e) => setHealamount(Number(e.target.value))} className={inputClass} />
                    </div>
                    <div>
                      <label className="text-xs text-white/70">duration</label>
                      <Input type="number" value={duration} onChange={(e) => setDuration(Number(e.target.value))} className={inputClass} />
                    </div>
                    <div>
                      <label className="text-xs text-white/70">priority</label>
                      <Input type="number" value={priority} onChange={(e) => setPriority(Number(e.target.value))} className={inputClass} />
                    </div>
                    <div>
                      <label className="text-xs text-white/70">cooldown (turns)</label>
                      <Input type="number" value={cooldown} onChange={(e) => setCooldown(Number(e.target.value))} className={inputClass} />
                    </div>
                  </div>

                  {/* Array Classification Tags */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {renderChipGroup("categories (String[])", MOVE_CATEGORIES_LEGACY, categories, setCategories)}
                    {renderChipGroup("roles (String[])", MOVE_ROLES, roles, setRoles)}
                    {renderChipGroup("effects (String[])", MOVE_EFFECT_TAGS, effects, setEffects)}
                    {renderChipGroup("targetTypes (String[])", TARGET_TYPES_LEGACY, targetTypes, setTargetTypes)}
                  </div>

                  {/* affectedStats, affectedStats2 & selfeffects (stage-based) */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {renderStatStageBuilder("affectedStats (role: support)", affectedStats, setAffectedStats)}
                    {renderStatStageBuilder("affectedStats2 (selfsupport or supportpartymember)", affectedStats2, setAffectedStats2)}
                    {renderStatStageBuilder("selfeffects (selfsupport when affectedStats2 is empty or targets a partner)", selfeffects, setSelfeffects)}
                  </div>

                  {/* durationeffects (role: durationeffect) */}
                  <div className="border border-white/10 rounded-xl p-4 bg-black/30 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold">durationeffects (role: durationeffect, ticks each turn for duration)</span>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => setDurationeffects((prev) => [...prev, { type: "hpeffect", amount: 10, mode: "damage" }])}
                        className="bg-cyan-600 hover:bg-cyan-500"
                      >
                        + Add Duration Effect
                      </Button>
                    </div>
                    {durationeffects.length === 0 && (
                      <p className="text-xs text-white/50">No per-turn duration effects added.</p>
                    )}
                    {durationeffects.map((de, idx) => (
                      <div key={idx} className="grid grid-cols-2 sm:grid-cols-4 gap-2 items-end bg-white/5 p-2.5 rounded-lg">
                        <div>
                          <label className="text-[11px] text-white/60">type</label>
                          <select
                            value={de.type}
                            onChange={(e) =>
                              setDurationeffects((prev) => prev.map((x, i) => (i === idx ? { ...x, type: e.target.value } : x)))
                            }
                            className={selectClass}
                          >
                            <option value="hpeffect">hpeffect</option>
                          </select>
                        </div>
                        <div>
                          <label className="text-[11px] text-white/60">amount (% maxHP)</label>
                          <Input
                            type="number"
                            value={de.amount}
                            onChange={(e) =>
                              setDurationeffects((prev) => prev.map((x, i) => (i === idx ? { ...x, amount: Number(e.target.value) } : x)))
                            }
                            className={inputClass}
                          />
                        </div>
                        <div>
                          <label className="text-[11px] text-white/60">mode</label>
                          <select
                            value={de.mode}
                            onChange={(e) =>
                              setDurationeffects((prev) => prev.map((x, i) => (i === idx ? { ...x, mode: e.target.value as "damage" | "heal" } : x)))
                            }
                            className={selectClass}
                          >
                            <option value="damage">damage (-HP)</option>
                            <option value="heal">heal (+HP)</option>
                          </select>
                        </div>
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          onClick={() => setDurationeffects((prev) => prev.filter((_, i) => i !== idx))}
                        >
                          Remove
                        </Button>
                      </div>
                    ))}
                  </div>

                  <div className="border border-white/10 rounded-xl p-4 bg-black/30 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold">Status effects</span>
                      <Button type="button" size="sm" onClick={() => setStatusEffects(rows => [...rows, { effectname: "freeze", accuracy: 100 }])}>
                        + Add status
                      </Button>
                    </div>
                    <p className="text-xs text-white/60">After a hit, try each chance in order. Only one major condition can affect a fighter at a time.</p>
                    {statuseffects.map((row, idx) => (
                      <div key={idx} className="flex items-end gap-2">
                        <label className="flex-1 text-xs">Condition
                          <select className={selectClass} value={row.effectname}
                            onChange={e => setStatusEffects(rows => rows.map((r, i) => i === idx
                              ? { ...r, effectname: e.target.value as StatusEffect["effectname"] } : r))}>
                            {Object.keys(statusTypes).map(name => <option key={name} value={name}>{name}</option>)}
                          </select>
                        </label>
                        <label className="w-24 text-xs">Chance (%)
                          <Input type="number" required min={0} max={100} step="any" value={row.accuracy}
                            onChange={e => setStatusEffects(rows => rows.map((r, i) => i === idx
                              ? { ...r, accuracy: Number(e.target.value) } : r))} />
                        </label>
                        <Button type="button" size="sm" onClick={() => setStatusEffects(rows => rows.filter((_, i) => i !== idx))}>Remove</Button>
                      </div>
                    ))}
                  </div>

                  {/* moveEffects (v2 chance-based secondary effects) */}
                  <div className="border border-white/10 rounded-xl p-4 bg-black/30 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold">moveEffects (Chance-based Secondary Effects)</span>
                      <Button type="button" size="sm" onClick={addEffectRow} className="bg-emerald-600 hover:bg-emerald-500">
                        + Add Effect
                      </Button>
                    </div>
                    {moveEffects.length === 0 && (
                      <p className="text-xs text-white/50">No chance-based secondary effects added.</p>
                    )}
                    {moveEffects.map((eff, idx) => (
                      <div key={idx} className="grid grid-cols-2 sm:grid-cols-6 gap-2 items-end bg-white/5 p-2.5 rounded-lg">
                        <div>
                          <label className="text-[11px] text-white/60">type</label>
                          <select
                            value={eff.type}
                            onChange={(e) =>
                              setMoveEffects((prev) =>
                                prev.map((x, i) => (i === idx ? { ...x, type: e.target.value as EffectType } : x))
                              )
                            }
                            className={selectClass}
                          >
                            {EFFECT_TYPES.map((et) => <option key={et} value={et}>{et}</option>)}
                          </select>
                        </div>
                        <div>
                          <label className="text-[11px] text-white/60">chance %</label>
                          <Input
                            type="number"
                            value={eff.chance}
                            onChange={(e) =>
                              setMoveEffects((prev) =>
                                prev.map((x, i) => (i === idx ? { ...x, chance: Number(e.target.value) } : x))
                              )
                            }
                            className={inputClass}
                          />
                        </div>
                        <div>
                          <label className="text-[11px] text-white/60">target</label>
                          <select
                            value={eff.target}
                            onChange={(e) =>
                              setMoveEffects((prev) =>
                                prev.map((x, i) => (i === idx ? { ...x, target: e.target.value as "SELF" | "TARGET" } : x))
                              )
                            }
                            className={selectClass}
                          >
                            <option value="TARGET">TARGET</option>
                            <option value="SELF">SELF</option>
                          </select>
                        </div>
                        {eff.type === "STAT_CHANGE" && (
                          <>
                            <div>
                              <label className="text-[11px] text-white/60">stat</label>
                              <select
                                value={eff.statChanges?.[0]?.stat || "attack"}
                                onChange={(e) =>
                                  setMoveEffects((prev) =>
                                    prev.map((x, i) =>
                                      i === idx
                                        ? { ...x, statChanges: [{ stat: e.target.value as StatName, stages: x.statChanges?.[0]?.stages ?? -1 }] }
                                        : x
                                    )
                                  )
                                }
                                className={selectClass}
                              >
                                {STATS.map((s) => <option key={s} value={s}>{s}</option>)}
                              </select>
                            </div>
                            <div>
                              <label className="text-[11px] text-white/60">stages</label>
                              <Input
                                type="number"
                                value={eff.statChanges?.[0]?.stages ?? -1}
                                onChange={(e) =>
                                  setMoveEffects((prev) =>
                                    prev.map((x, i) =>
                                      i === idx
                                        ? { ...x, statChanges: [{ stat: x.statChanges?.[0]?.stat || "attack", stages: Number(e.target.value) }] }
                                        : x
                                    )
                                  )
                                }
                                className={inputClass}
                              />
                            </div>
                          </>
                        )}
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          onClick={() => setMoveEffects((prev) => prev.filter((_, i) => i !== idx))}
                        >
                          Remove
                        </Button>
                      </div>
                    ))}
                  </div>

                  {/* Multimedia & Metadata */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs text-white/70">exceptionHandler (optional)</label>
                      <Input value={exceptionHandler} onChange={(e) => setExceptionHandler(e.target.value)} placeholder="e.g. handleCustom" className={inputClass} />
                    </div>
                    <div>
                      <label className="text-xs text-white/70">moveSound (optional)</label>
                      <Input value={moveSound} onChange={(e) => setMoveSound(e.target.value)} placeholder="e.g. compass_needle.mp3" className={inputClass} />
                    </div>
                    <div>
                      <label className="text-xs text-white/70">animation (optional)</label>
                      <Input value={animation} onChange={(e) => setAnimation(e.target.value)} list="domain-effects" placeholder="e.g. infinite_void" className={inputClass} />
                      <datalist id="domain-effects">
                        <option value="infinite_void" />
                        <option value="malevolent_shrine" />
                      </datalist>
                      <p className="mt-1 text-xs text-white/60">Use infinite_void or malevolent_shrine. A hit activates the field for the move's duration in turns.</p>
                    </div>
                  </div>

                  <div>
                    <label className="text-xs text-white/70">description</label>
                    <Input value={moveDesc} onChange={(e) => setMoveDesc(e.target.value)} placeholder="Battle tooltip..." className={inputClass} />
                  </div>

                  <Button type="submit" disabled={saving} className="w-full py-5 bg-red-800 hover:bg-red-700 font-bold">
                    {saving ? "Saving..." : "Save Move to backup-db.json"}
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card className="lg:col-span-4 bg-neutral-900/95 border-white/10 text-white">
              <CardHeader>
                <CardTitle>Existing Moves ({moves.length})</CardTitle>
              </CardHeader>
              <CardContent className="max-h-[760px] overflow-y-auto space-y-2">
                {moves.map((m) => (
                  <div key={m.id} className="p-2.5 rounded-lg bg-black/40 border border-white/10 flex justify-between items-center">
                    <div>
                      <div className="font-semibold text-sm">{m.name}</div>
                      <p className="text-xs text-red-200">{m.relatedCharacters.map((c: { name: string }) => c.name).join(", ") || "Unassigned"}</p>
                      <div className="text-xs text-white/50">
                        {m.moveType} • Pwr {m.power} • Acc {m.accuracy}% • Contact: {m.contact ? "Yes" : "No"}
                      </div>
                    </div>
                    <span className="text-[11px] px-2 py-0.5 rounded bg-white/10">
                      {m.target || m.targetTypes?.[0] || "single"}
                    </span>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <Card className="lg:col-span-8 bg-neutral-900/95 border-white/10 text-white">
              <CardHeader>
                <CardTitle>New Character (All Schema Fields)</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleCreateCharacter} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs text-white/70">name *</label>
                      <Input value={charName} onChange={(e) => setCharName(e.target.value)} placeholder="e.g. Tanjiro Kamado" className={inputClass} />
                    </div>
                    <label className="text-xs text-white/70">Combat type
                      <select value={charCombat} onChange={e=>setCharCombat(e.target.value)} className={selectClass}>
                        <option value="">Untyped</option>
                        {combatTypes.map(t=><option key={t}>{t}</option>)}
                      </select>
                    </label>
                    <div>
                      <label className="text-xs text-white/70">title</label>
                      <Input value={charTitle} onChange={(e) => setCharTitle(e.target.value)} placeholder="e.g. Demon Slayer" className={inputClass} />
                    </div>
                    <div>
                      <label className="text-xs text-white/70">universe</label>
                      <Input value={charUniverse} onChange={(e) => setCharUniverse(e.target.value)} placeholder="e.g. Demon Slayer" className={inputClass} />
                    </div>
                    <div>
                      <label className="text-xs text-white/70">image URL</label>
                      <Input value={charImage} onChange={(e) => setCharImage(e.target.value)} placeholder="https://..." className={inputClass} />
                    </div>
                  </div>

                  <div>
                    <label className="text-xs text-white/70">description</label>
                    <Input value={charDesc} onChange={(e) => setCharDesc(e.target.value)} placeholder="Character lore..." className={inputClass} />
                  </div>

                  <fieldset>
                    <legend className="text-sm mb-2">Base stats · 1–255 each</legend>
                    <p className="text-xs text-white/70 mb-3">Level 50 adds 75 to HP and 20 to each other stat.</p>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                      {([
                        ["HP", hp, setHp], ["Attack", attack, setAttack], ["Defense", defense, setDefense],
                        ["Sp. Attack", spAttack, setSpAttack], ["Sp. Defense", spDefense, setSpDefense], ["Speed", speed, setSpeed],
                      ] as const).map(([label, value, setValue]) => (
                        <label key={label} className="text-xs text-white/70">{label}
                          <Input type="number" min={1} max={255} required value={value} onChange={e => setValue(Number(e.target.value))} className={inputClass} />
                        </label>
                      ))}
                    </div>
                  </fieldset>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="text-xs text-white/70">theme.primaryColor</label>
                      <Input type="color" value={primaryColor} onChange={(e) => setPrimaryColor(e.target.value)} className="h-9 bg-gray-800 border-white/20" />
                    </div>
                    <div>
                      <label className="text-xs text-white/70">theme.secondaryColor</label>
                      <Input type="color" value={secondaryColor} onChange={(e) => setSecondaryColor(e.target.value)} className="h-9 bg-gray-800 border-white/20" />
                    </div>
                    <div>
                      <label className="text-xs text-white/70">theme.borderColor</label>
                      <Input type="color" value={borderColor} onChange={(e) => setBorderColor(e.target.value)} className="h-9 bg-gray-800 border-white/20" />
                    </div>
                    <div>
                      <label className="text-xs text-white/70">theme.glowColor</label>
                      <Input value={glowColor} onChange={(e) => setGlowColor(e.target.value)} placeholder="rgba(...)" className={inputClass} />
                    </div>
                  </div>

                  {/* Abilities Picker */}
                  <div className="border border-white/10 rounded-xl p-3 bg-black/30">
                    <div className="text-sm font-semibold mb-2">abilities ({selectedAbilityIds.length} selected)</div>
                    <div className="flex flex-wrap gap-2 max-h-36 overflow-y-auto">
                      {Object.values(ABILITIES).map((ab) => {
                        const active = selectedAbilityIds.includes(ab.id);
                        return (
                          <button
                            type="button"
                            key={ab.id}
                            onClick={() => toggleItem(selectedAbilityIds, setSelectedAbilityIds, ab.id)}
                            title={ab.description}
                            className={`text-xs px-2.5 py-1 rounded-full border transition ${
                              active
                                ? "bg-red-800 border-red-400 text-white"
                                : "bg-white/5 border-white/15 text-white/70 hover:bg-white/10"
                            }`}
                          >
                            {ab.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* MovePool Picker */}
                  <div className="border border-white/10 rounded-xl p-3 bg-black/30">
                    <div className="text-sm font-semibold mb-2">movePool ({selectedMoveNames.length} selected)</div>
                    <div className="flex flex-wrap gap-2 max-h-40 overflow-y-auto">
                      {moves.map((m) => {
                        const active = selectedMoveNames.includes(m.name);
                        return (
                          <button
                            type="button"
                            key={m.id}
                            onClick={() => toggleItem(selectedMoveNames, setSelectedMoveNames, m.name)}
                            className={`text-xs px-2.5 py-1 rounded-full border transition ${
                              active
                                ? "bg-emerald-600 border-emerald-400 text-white"
                                : "bg-white/5 border-white/15 text-white/70 hover:bg-white/10"
                            }`}
                          >
                            #{m.id} {m.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <Button type="submit" disabled={saving} className="w-full py-5 bg-red-800 hover:bg-red-700 font-bold">
                    {saving ? "Saving..." : "Save Character to backup-db.json"}
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card className="lg:col-span-4 bg-neutral-900/95 border-white/10 text-white">
              <CardHeader>
                <CardTitle>Existing Characters ({characters.length})</CardTitle>
              </CardHeader>
              <CardContent className="max-h-[640px] overflow-y-auto space-y-2">
                {characters.map((c) => (
                  <div key={c.id} className="p-2.5 rounded-lg bg-black/40 border border-white/10 flex items-center gap-3">
                    <img src={c.image} alt={c.name} className="w-10 h-10 rounded object-cover" />
                    <div className="min-w-0">
                      <div className="font-semibold text-sm truncate">{c.name}</div>
                      {editingPool === c.id ? (
                        <fieldset disabled={saving} className="my-2 space-y-2">
                          <legend className="text-xs text-white/70">The first four moves are equipped by default.</legend>
                          {moves.map(move => (
                            <label key={move.id} className="flex items-center gap-2 text-xs">
                              <input type="checkbox" checked={poolNames.includes(move.name)}
                                onChange={() => toggleItem(poolNames, setPoolNames, move.name)} />
                              {move.name}
                            </label>
                          ))}
                          <Button size="sm" onClick={() => savePool(c.id)}>Save pool</Button>
                          <Button variant="ghost" size="sm" onClick={() => setEditingPool(null)}>Cancel</Button>
                        </fieldset>
                      ) : (
                        <button className="text-xs text-red-200 underline" disabled={editingPool !== null} onClick={() => {
                          setEditingPool(c.id);
                          setPoolNames(c.movePool.map((move: { name: string }) => move.name));
                        }}>Edit move pool ({c.movePool.length})</button>
                      )}
                      <div className="text-xs text-white/50 truncate">
                        {c.universe} • {Array.isArray(c.abilities) ? c.abilities.map((a: any) => a.name).join(", ") : ""}
                      </div>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}

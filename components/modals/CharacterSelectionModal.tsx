"use client";

import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useState, useEffect, useRef } from "react";
import CharacterCard from "@/components/CharacterCard/page";
import CharacterDetailsView from "@/components/modals/CharacterDetailsView";
import { Plus, X } from "lucide-react";

type Move = { name: string; type: string; power?: number; description?: string };

export default function CharacterSelectionModal({ open, onClose, onConfirm, player, initialTeam }: any) {
  const [selected, setSelected] = useState<any[]>([]);
  const [characters, setCharacters] = useState<any[]>([]);
  const [inspectingCharId, setInspectingCharId] = useState<number | null>(null);
  const [customMovesByCharId, setCustomMovesByCharId] = useState<Record<number, Move[]>>({});

  // A rival confirming their squad can also refresh our team object. Keep the in-progress edits.
  const wasOpen = useRef(false);
  useEffect(() => {
    const opening = open && !wasOpen.current;
    wasOpen.current = open;
    if (opening) {
      setInspectingCharId(null);
      setSelected(initialTeam ?? []);
      setCustomMovesByCharId(Object.fromEntries((initialTeam ?? []).map((c: {id:number; moves: Move[]}) => [c.id, c.moves])));
      fetch(process.env.NEXT_PUBLIC_ANDROID === "1" ? "/roster.json" : "/api/characters", { cache: "no-store" })
        .then((res) => res.json())
        .then((data) => setCharacters(data))
        .catch((err) => console.error("Error fetching characters:", err));
    }
  }, [open, initialTeam]);

  const toggleSelect = (id: number) => {
    setSelected((prev) => {
      if (prev.some((c) => c.id === id)) {
        return prev.filter((c) => c.id !== id);
      } else if (prev.length < 4) {
        const char = characters.find((c) => c.id === id);
        if (!char) return prev;
        const moves = customMovesByCharId[id] ?? char.movePool.slice(0, 4);
        return [
          ...prev,
          {
            id: char.id,
            name: char.name,
            image: char.image,
            universe: char.universe,
            moves,
          },
        ];
      }
      return prev;
    });
  };

  const handleSaveLoadout = (id: number, moves: Move[]) => {
    setCustomMovesByCharId((prev) => ({ ...prev, [id]: moves }));
    setSelected((prev) => prev.map((c) => (c.id === id ? { ...c, moves } : c)));
  };

  const inspectingChar =
    inspectingCharId !== null ? characters.find((c) => c.id === inspectingCharId) : null;

  const handleConfirm = () => {
    if (selected.length !== 4) return;
    onConfirm(player, selected);
    onClose();
    setSelected([]);
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent
        className="fighter-picker !w-[95vw] !max-w-[1250px] max-h-[92vh] flex flex-col bg-gradient-to-b from-[#211b1b] via-[#171618] to-black border border-white/10 shadow-2xl rounded-3xl p-3 sm:p-6 overflow-hidden"
      >
        {inspectingChar ? (
          <CharacterDetailsView
            character={inspectingChar}
            initialMoves={
              customMovesByCharId[inspectingChar.id] ??
              inspectingChar.movePool.slice(0, 4)
            }
            onBack={() => setInspectingCharId(null)}
            onSaveLoadout={handleSaveLoadout}
          />
        ) : (
        <>
        <DialogHeader className="shrink-0">
          <DialogTitle className="text-2xl sm:text-3xl font-extrabold text-center text-white tracking-tight">
            Choose <em>fighters</em>
          </DialogTitle>
          <p className="text-center text-white/55 mt-1 text-xs sm:text-sm">
            Pick four in order. Flip a card to change moves.
          </p>
        </DialogHeader>

        {/* Scrollable Compact Card Grid */}
        <div className="fighter-grid">
          {characters.map((char) => {
            const idx = selected.findIndex((c) => c.id === char.id);
            return (
              <CharacterCard
                key={char.id}
                character={char}
                selected={idx !== -1}
                selectionOrder={idx !== -1 ? idx + 1 : undefined}
                equippedMoves={customMovesByCharId[char.id]}
                onSelect={toggleSelect}
                onInspect={(id) => setInspectingCharId(id)}
                onSelectionChange={(id, data) => handleSaveLoadout(id, data.moves)}
              />
            );
          })}
        </div>

        {/* Bottom Dock: Selected Team (X/4) + Confirm Team */}
        <div className="squad-dock shrink-0 flex flex-wrap items-center justify-between gap-4 bg-white/[0.04] border border-white/10 rounded-2xl px-5 py-3">
          <div className="flex items-center gap-4 flex-wrap">
            <span className="text-xs sm:text-sm font-bold tracking-wider uppercase text-white/80">
              Squad {selected.length}/4
            </span>

            <div className="flex items-center gap-2.5">
              {[0, 1, 2, 3].map((slotIdx) => {
                const picked = selected[slotIdx];
                if (!picked) {
                  return (
                    <div
                      key={`slot-${slotIdx}`}
                      className="w-12 h-12 rounded-xl border border-dashed border-white/20 bg-white/[0.02] flex items-center justify-center text-white/30"
                    >
                      <Plus className="w-4 h-4" />
                    </div>
                  );
                }

                return (
                  <button type="button"
                    key={`slot-${slotIdx}`}
                    onClick={() => toggleSelect(picked.id)}
                    title={`Click to remove ${picked.name}`}
                    className="relative group w-12 h-12 rounded-xl overflow-hidden border-2 border-white shadow-[0_0_12px_rgba(255,255,255,0.45)] cursor-pointer"
                  >
                    <img
                      src={picked.image || "/images/landing-bg.png"}
                      alt={picked.name}
                      className="w-full h-full object-cover object-top"
                    />
                    <span className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-white text-black text-[10px] font-extrabold flex items-center justify-center">
                      {slotIdx + 1}
                    </span>
                    <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 flex items-center justify-center transition">
                      <X className="w-4 h-4 text-white" />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <Button
            onClick={handleConfirm}
            disabled={selected.length !== 4}
            className={`px-7 py-5 text-sm sm:text-base font-extrabold tracking-wide uppercase rounded-xl transition-all duration-300 ${
              selected.length === 4
                ? "arena-action shadow-[0_0_24px_rgba(210,72,55,0.65)] hover:scale-105"
                : "bg-white/10 text-white/40 cursor-not-allowed"
            }`}
          >
            Confirm <span className="hidden sm:inline">Team</span>
          </Button>
        </div>
        </>
        )}
      </DialogContent>
    </Dialog>
  );
}

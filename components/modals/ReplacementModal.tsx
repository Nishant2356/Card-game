import { useState } from "react";
import type { Deck } from "@/app/types";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { replacementSlots } from "@/lib/battleEngine/engine";

export default function ReplacementModal({ deck, onChoose }: {
  deck: Deck[];
  onChoose: (ids: string[]) => void;
}) {
  const slots = replacementSlots(deck);
  const [chosen, setChosen] = useState<string[]>([]);
  const outgoing = deck[slots[chosen.length]];
  const reserves = deck.slice(2).filter(card => card.currentStats.hp > 0 && !chosen.includes(card.deckid));

  return (
    <Dialog open>
      <DialogContent showCloseButton={false} className="max-h-[90dvh] overflow-y-auto">
        <DialogTitle>Send in a fighter</DialogTitle>
        <DialogDescription className="text-white/75">
          {outgoing.character.name} fainted. Choose a replacement for slot {slots[chosen.length] + 1}.
          Your new fighter can act this round.
        </DialogDescription>
        {reserves.map(card => (
          <button key={card.deckid} type="button"
            className="flex items-center gap-3 border border-white/20 p-3 text-left hover:border-red-400 focus-visible:border-red-400"
            onClick={() => {
              const ids = [...chosen, card.deckid];
              if (ids.length === slots.length) onChoose(ids);
              else setChosen(ids);
            }}>
            <img src={card.character.image} alt="" className="size-14 object-cover object-top" />
            <span className="flex-1 font-semibold">{card.character.name}
              <span className="block text-sm text-emerald-300">{card.currentStats.hp}/{card.maxHP} HP</span>
            </span>
            <span className="text-sm text-red-300">Send in</span>
          </button>
        ))}
        {chosen.length > 0 && <button onClick={() => setChosen([])}>Change first choice</button>}
      </DialogContent>
    </Dialog>
  );
}

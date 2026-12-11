"use client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import PlayerDeck from "@/components/PlayerDeck/PlayerDeck";

export default function DeckModal({
  open,
  swapMethod,
  onOpenChange,
  title,
  deck,
  showSwap = false,
}: {
  open: boolean;
  swapMethod: (swapIndex: number, swapPlayer: string) => void;
  onOpenChange: (open: boolean) => void;
  title: string;
  deck: any[];
  showSwap?: boolean;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader className="text-left">
          <DialogTitle>Your Deck</DialogTitle>
          <DialogDescription className="text-white/65">Your reserve fighters. {showSwap ? "Choose Swap In to replace an active fighter." : "Swaps unlock next round."}</DialogDescription>
        </DialogHeader>
        {deck.length === 0 && <p>No reserve fighters.</p>}
        <PlayerDeck deck={deck} title={title} swapMethod={swapMethod} showSwap={showSwap} />
      </DialogContent>
    </Dialog>
  );
}

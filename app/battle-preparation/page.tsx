"use client";

import { Plus, Swords } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useEffect, useState } from "react";
import { createBotTeam } from "@/lib/battleEngine/bot";
import { usePathname, useRouter } from "next/navigation";
import CharacterSelectionModal from "../../components/modals/CharacterSelectionModal";
import { useSocketContext } from "@/context/SocketContext";
import { PlayerType } from "@/app/types";

type PlayerMap = {
  [socketId: string]: PlayerType;
};

interface Player {
  id: string;
  name: string;
  player: PlayerType;
}

export default function BattlePreparation() {
  const solo = usePathname() === "/solo";
  const [botError, setBotError] = useState(false);
  const [openModal, setOpenModal] = useState(false);
  const [teams, setTeams] = useState<any[]>([]);
  const router = useRouter();
  const { socket, playerMap, setPlayerMap, myRoomId } = useSocketContext();

  const myRole: PlayerType =
    (socket?.id ? playerMap[socket.id] : undefined) ?? "Player 1";
  const opponentRole: PlayerType =
    myRole === "Player 1" ? "Player 2" : "Player 1";
  const isHost = myRole === "Player 1";

  useEffect(() => {
    if (solo) {
      const controller = new AbortController();
      fetch("/api/characters", { signal: controller.signal })
        .then(res => {
          if (!res.ok) throw new Error("Roster unavailable");
          return res.json();
        })
        .then(roster => {
          const bot = createBotTeam(roster);
          if (!controller.signal.aborted) setTeams(prev => [...prev.filter(t => t.player !== bot.player), bot]);
        })
        .catch(() => { if (!controller.signal.aborted) setBotError(true); });
      return () => controller.abort();
    }
    if (!socket) return;

    const handlePlayerJoined = ({ players }: { players: Player[] }) => {
      const idToPlayerMap = players.reduce((acc: PlayerMap, { id, player }: Player) => {
        acc[id] = player;
        return acc;
      }, {} as PlayerMap);
      setPlayerMap(idToPlayerMap);
    };

    const handleTeamSelected = (incomingTeams: any[]) => {
      setTeams(incomingTeams);
    };

    const handleGoToBattle = (confirmedTeams: any[]) => {
      localStorage.setItem("battleTeams", JSON.stringify(confirmedTeams));
      router.push("/battle-page");
    };

    socket.on("playerJoined", handlePlayerJoined);
    socket.on("teamSelected", handleTeamSelected);
    socket.on("goToBattle", handleGoToBattle);

    socket.emit("getTeams", myRoomId);
    return () => {
      socket.off("playerJoined", handlePlayerJoined);
      socket.off("teamSelected", handleTeamSelected);
      socket.off("goToBattle", handleGoToBattle);
    };
  }, [solo, socket, myRoomId, router, setPlayerMap]);

  const handleOpenModal = () => {
    setOpenModal(true);
  };

  const handleConfirmSelection = (player: string, characters: any[]) => {
    if (solo) setTeams(prev => [...prev.filter(t => t.player !== player), { player, characters }]);
    else socket?.emit("teamSelected", { characters, roomId: myRoomId });
    setOpenModal(false);
  };

  const myTeam = teams.find((t) => t.player === myRole);
  const opponentTeam = teams.find((t) => t.player === opponentRole);
  const myReady = Boolean(myTeam?.characters?.length === 4);
  const opponentReady = Boolean(opponentTeam?.characters?.length === 4);
  const bothReady = myReady && opponentReady;

  const goToBattle = () => {
    if (!isHost || !bothReady) return;
    if (solo) {
      sessionStorage.setItem("soloTeams", JSON.stringify(teams));
      router.push("/solo/battle");
      return;
    }
    localStorage.setItem("battleTeams", JSON.stringify(teams));
    socket?.emit("goToBattle", myRoomId);
    router.push("/battle-page");
  };

  return (
    <div className="arena-stage preparation">
      <header className="w-full max-w-5xl mb-8 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="arena-sign" aria-hidden="true"><Swords size={27}/></div>
          <div>
            <h1 className="text-2xl md:text-3xl text-white font-extrabold">
              {solo ? "Solo battle" : "Squad selection"}
            </h1>
            <p className="text-sm text-white/70 mt-1">
              {solo ? "Choose four fighters to face a randomly selected bot squad." : "Assemble your 4-character squad. Your picks stay hidden until battle!"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-sm text-white/70">Ready</div>
          <div className="px-3 py-1 rounded-md bg-white/5 text-white font-semibold">
            {(myReady ? 1 : 0) + (opponentReady ? 1 : 0)} / 2
          </div>
        </div>
      </header>

      {/* Main Content: Your Team + Opponent Status / Start */}
      <main className="w-full max-w-5xl grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
        {/* Your Team (7 cols) */}
        <section className="arena-panel md:col-span-7 border border-white/10 rounded-2xl p-6 shadow-lg">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs uppercase tracking-wider text-red-300 font-semibold">
                Your Squad ({myRole})
              </div>
              <div className="text-xl text-white font-bold mt-0.5">
                {myReady ? "4 / 4 Fighters Selected" : "Select Your Team"}
              </div>
            </div>

            <Button
              className="arena-action"
              onClick={handleOpenModal}
            >
              {myTeam ? "Re-select Team" : "Select Characters"}
            </Button>
          </div>

          <div className="mt-6">
            {myTeam?.characters?.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {myTeam.characters.map((c: any, i: number) => (
                  <div
                    key={i}
                    className="flex items-center gap-3 bg-black/40 p-3 rounded-xl border border-white/10"
                  >
                    <div className="w-12 h-12 rounded-lg overflow-hidden bg-white/5 flex items-center justify-center shrink-0">
                      <img
                        src={c.image || "/images/landing-bg.png"}
                        alt={c.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-white font-semibold truncate">{c.name}</div>
                      <div className="text-xs text-white/50 truncate">
                        {c.moves?.length ?? 4} moves ready
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="squad-slots" aria-label="Four open squad slots">
                {[1, 2, 3, 4].map(slot => (
                  <button key={slot} type="button" onClick={handleOpenModal} aria-label={"Choose fighters for your squad, slot " + slot}>
                    <Plus size={20}/><span>Slot {slot}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Match Status & Host Start (5 cols) */}
        <section className="arena-panel md:col-span-5 p-6 rounded-2xl border border-white/10 shadow-2xl flex flex-col gap-5">
          <div className="text-center">
            <div className="duel-vs">VS</div>
            <p className="text-xs text-white/50 mt-1">
              Opponent picks are hidden until the battle begins
            </p>
          </div>

          {botError && <p role="alert">Could not build a bot squad. <a className="underline" href="/solo">Try again</a></p>}
          <div className="space-y-3">
            <div
              className={`flex items-center justify-between px-4 py-3 rounded-xl border ${
                myReady
                  ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                  : "bg-white/5 border-white/10 text-white/60"
              }`}
            >
              <span className="text-sm font-medium">You ({myRole})</span>
              <span className="text-xs font-bold uppercase">
                {myReady ? "Ready ✓" : "Selecting..."}
              </span>
            </div>

            <div
              className={`flex items-center justify-between px-4 py-3 rounded-xl border ${
                opponentReady
                  ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                  : "bg-white/5 border-white/10 text-white/60"
              }`}
            >
              <span className="text-sm font-medium">{solo ? "Arena Bot" : "Opponent (" + opponentRole + ")"}</span>
              <span className="text-xs font-bold uppercase">
                {opponentReady ? "Selected ✓" : "Selecting..."}
              </span>
            </div>
          </div>

          {/* Start Battle (Host only) */}
          {isHost ? (
            <Button
              disabled={!bothReady}
              onClick={goToBattle}
              className={`w-full py-5 rounded-xl font-bold text-base transition ${
                bothReady
                  ? "arena-action"
                  : "bg-white/5 text-white/40 cursor-not-allowed"
              }`}
            >
              {bothReady ? "Start Battle" : solo ? "Choose your squad" : "Waiting for both teams..."}
            </Button>
          ) : (
            <div className="text-center py-3 px-4 rounded-xl bg-white/5 border border-white/10 text-sm text-white/70">
              {bothReady
                ? "Waiting for host (Player 1) to start the battle..."
                : "Select your team while waiting for host..."}
            </div>
          )}
        </section>
      </main>

      <CharacterSelectionModal
        open={openModal}
        onClose={() => setOpenModal(false)}
        onConfirm={handleConfirmSelection}
        player={myRole}
      />
    </div>
  );
}

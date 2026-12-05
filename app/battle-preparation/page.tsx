"use client";

import { Button } from "@/components/ui/button";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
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

    const handleGoToBattle = () => {
      localStorage.setItem("battleTeams", JSON.stringify(teams));
      router.push("/battle-page");
    };

    socket.on("playerJoined", handlePlayerJoined);
    socket.on("teamSelected", handleTeamSelected);
    socket.on("goToBattle", handleGoToBattle);

    return () => {
      socket.off("playerJoined", handlePlayerJoined);
      socket.off("teamSelected", handleTeamSelected);
      socket.off("goToBattle", handleGoToBattle);
    };
  }, [socket, teams, router, setPlayerMap]);

  const handleOpenModal = () => {
    setOpenModal(true);
  };

  const handleConfirmSelection = (player: string, characters: any[]) => {
    const updatedTeams = [
      ...teams.filter((t) => t.player !== player),
      { player, characters },
    ];

    setTeams(updatedTeams);
    socket?.emit("teamSelected", { teams: updatedTeams, roomId: myRoomId });
    setOpenModal(false);
  };

  const myTeam = teams.find((t) => t.player === myRole);
  const opponentTeam = teams.find((t) => t.player === opponentRole);
  const myReady = Boolean(myTeam?.characters?.length === 4);
  const opponentReady = Boolean(opponentTeam?.characters?.length === 4);
  const bothReady = myReady && opponentReady;

  const goToBattle = () => {
    if (!isHost || !bothReady) return;
    localStorage.setItem("battleTeams", JSON.stringify(teams));
    socket?.emit("goToBattle", myRoomId);
    router.push("/battle-page");
  };

  return (
    <div className="min-h-screen w-full p-8 bg-gradient-to-br from-[#0f172a] via-[#081029] to-[#120717] flex flex-col items-center">
      {/* Decorative background blobs */}
      <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute -left-32 top-10 w-96 h-96 rounded-full bg-gradient-to-tr from-indigo-700/30 to-transparent blur-3xl opacity-50" />
        <div className="absolute -right-32 bottom-10 w-96 h-96 rounded-full bg-gradient-to-br from-rose-600/25 to-transparent blur-3xl opacity-50" />
      </div>

      {/* Header */}
      <header className="w-full max-w-5xl mb-8 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-yellow-400 to-pink-500 flex items-center justify-center shadow-xl">
            <span className="text-2xl font-extrabold">⚔️</span>
          </div>
          <div>
            <h1 className="text-2xl md:text-3xl text-white font-extrabold">
              Prepare for the Showdown
            </h1>
            <p className="text-sm text-white/70 mt-1">
              Assemble your 4-character squad — your picks stay hidden until battle!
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
        <section className="md:col-span-7 bg-gradient-to-b from-white/5 to-white/[0.02] border border-white/10 rounded-2xl p-6 shadow-lg">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs uppercase tracking-wider text-indigo-300 font-semibold">
                Your Squad ({myRole})
              </div>
              <div className="text-xl text-white font-bold mt-0.5">
                {myReady ? "4 / 4 Fighters Selected" : "Select Your Team"}
              </div>
            </div>

            <Button
              className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold"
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
              <div className="py-10 text-center text-white/50 border border-dashed border-white/10 rounded-xl">
                No characters selected yet. Click{" "}
                <span className="font-semibold text-white">Select Characters</span> to pick your 4 fighters.
              </div>
            )}
          </div>
        </section>

        {/* Match Status & Host Start (5 cols) */}
        <section className="md:col-span-5 bg-gradient-to-br from-black/60 to-white/[0.03] p-6 rounded-2xl border border-white/10 shadow-2xl flex flex-col gap-5">
          <div className="text-center">
            <div className="text-4xl text-white font-black tracking-tight">VS</div>
            <p className="text-xs text-white/50 mt-1">
              Opponent picks are hidden until the battle begins
            </p>
          </div>

          {/* Status indicators */}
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
              <span className="text-sm font-medium">Opponent ({opponentRole})</span>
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
                  ? "bg-gradient-to-r from-emerald-500 to-lime-400 text-black hover:opacity-95 shadow-lg"
                  : "bg-white/5 text-white/40 cursor-not-allowed"
              }`}
            >
              {bothReady ? "Start Battle" : "Waiting for both teams..."}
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

"use client";
import { portrait } from "@/lib/portrait";

import Link from "next/link";
import { Sparks } from "@/components/ArenaFrame";
import { ArrowLeft, Plus, Swords, Bot, UsersRound } from "lucide-react";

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
  const solo = usePathname().replace(/\/$/, "") === "/solo";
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
      fetch(process.env.NEXT_PUBLIC_ANDROID === "1" ? "/roster.json" : "/api/characters", { signal: controller.signal })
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
      setTeams(incomingTeams.map(team => ({
        ...team, characters: team.characters.map((c: any) => portrait(c, "local")),
      })));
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
    else socket?.emit("teamSelected", { characters: characters.map(c => portrait(c, "web")), roomId: myRoomId });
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
    if (socket?.connected) socket.emit("goToBattle", myRoomId);
  };

  return (
    <div className="arena-stage preparation">
      <Sparks/>
      <main className="lineup">
        <div className="lineup-top">
          {solo ? <Link href="/"><ArrowLeft size={18}/> Main menu</Link> : <span>{myRole}</span>}
          <span>{solo ? <Bot/> : <UsersRound/>}{solo ? "Single player" : "Multiplayer"}</span>
        </div>
        <h1>Squad <em>select</em></h1>
        <div className="duel-strip">
          <div>You <small>{myReady ? "Ready" : "Choosing"}</small></div>
          <b>VS</b>
          <div>{solo ? "Arena Bot" : opponentRole} <small>{opponentReady ? "Ready" : "Choosing"}</small></div>
        </div>
        <div className="lineup-cards">
          {[0,1,2,3].map(i => {
            const fighter = myTeam?.characters?.[i];
            return <button key={i} type="button" onClick={handleOpenModal}
              aria-label={"Choose fighters for slot " + (i + 1)}>
              {fighter ? <img src={fighter.image} alt={fighter.name}/> : <Plus/>}
              <span>0{i+1}</span>
              <strong>{fighter?.name ?? (i < 2 ? "Active" : "Reserve")}</strong>
            </button>;
          })}
        </div>
        <p>{myReady ? "First two fighters start on the field." : "Choose four fighters. Your first two lead the battle."}</p>
        {botError && <p role="alert">Could not load bot. <a className="underline" href="/solo">Try again</a></p>}
        <div className="lineup-actions">
          <Button className={myReady ? "adjust-team" : "arena-action"} onClick={handleOpenModal}>
            {myReady ? "Edit squad" : "Select characters"}
          </Button>
          {myReady && (isHost
            ? <Button className="arena-action" disabled={!bothReady} onClick={goToBattle}>
                <Swords/>{bothReady ? "Start battle" : "Waiting for rival"}
              </Button>
            : <span role="status">Waiting for host</span>)}
        </div>
      </main>

      <CharacterSelectionModal
        initialTeam={myTeam?.characters}
        open={openModal}
        onClose={() => setOpenModal(false)}
        onConfirm={handleConfirmSelection}
        player={myRole}
      />
    </div>
  );
}

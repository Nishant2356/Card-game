"use client";

import React, { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { RoomStage } from "@/components/ArenaFrame";
import { useSocketContext } from "@/context/SocketContext";
import { useRouter } from "next/navigation";
import { PlayerType } from "@/app/types";

interface Player {
  id: string;
  name: string;
  player: PlayerType;
}

type PlayerMap = {
  [socketId: string]: PlayerType;
};

export default function WaitingRoomPage() {
  const { socket, myRoomId, playerMap, setPlayerMap } = useSocketContext();
  const [players, setPlayers] = useState<Player[]>([]);
  const [copied, setCopied] = useState(false);
  const router = useRouter();

  const myRole = socket?.id ? playerMap[socket.id] : undefined;
  const isHost = myRole === "Player 1";
  const isRoomFull = players.length === 2;

  useEffect(() => {
    if (!socket || !myRoomId) return;

    const updatePlayers = (list: Player[]) => {
      setPlayers(list);
      const idToPlayerMap = list.reduce((acc: PlayerMap, { id, player }) => {
        acc[id] = player;
        return acc;
      }, {} as PlayerMap);
      setPlayerMap(idToPlayerMap);
    };

    const handlePlayerJoined = ({ players: list }: { players: Player[] }) => {
      updatePlayers(list);
    };

    const handlePlayerLeft = ({ players: list }: { players: Player[] }) => {
      updatePlayers(list);
    };

    const handleGetPlayerData = (list: Player[]) => {
      updatePlayers(list);
    };

    const handleGoToPreparation = () => {
      router.push("/battle-preparation");
    };

    socket.on("playerJoined", handlePlayerJoined);
    socket.on("playerLeft", handlePlayerLeft);
    socket.on("getPlayerData", handleGetPlayerData);
    socket.on("goToPreparation", handleGoToPreparation);

    // Fetch current players in case we navigated after joining/creating
    socket.emit("getPlayerData", myRoomId);

    return () => {
      socket.off("playerJoined", handlePlayerJoined);
      socket.off("playerLeft", handlePlayerLeft);
      socket.off("getPlayerData", handleGetPlayerData);
      socket.off("goToPreparation", handleGoToPreparation);
    };
  }, [socket, myRoomId, router, setPlayerMap]);

  const handleCopyRoomId = async () => {
    if (!myRoomId) return;
    await navigator.clipboard.writeText(myRoomId);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleProceed = () => {
    if (!socket || !myRoomId || !isHost || !isRoomFull) return;
    socket.emit("goToPreparation", myRoomId);
  };

  return (
    <RoomStage>
      <h1>Room lobby</h1>
        <p className="text-white/60 text-sm mt-1">
          {isRoomFull
            ? "Both players are ready!"
            : "Share the Room ID and wait for Player 2 to join"}
        </p>

      <div className="space-y-5 mt-5">
        {/* Room ID Banner */}
        <div className="flex items-center justify-between bg-black/40 border border-white/10 rounded-xl px-4 py-3">
          <div>
            <div className="text-xs text-white/50 uppercase tracking-wider">Room ID</div>
            <div className="text-lg font-mono font-bold text-white">
              {myRoomId || "—"}
            </div>
          </div>
          <Button
            variant="outline"
            onClick={handleCopyRoomId}
            className="border-white/20 text-white bg-white/5 hover:bg-white/15"
          >
            {copied ? "Copied!" : "Copy ID"}
          </Button>
        </div>

        {/* Player Slots */}
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs text-white/60 uppercase tracking-wider">
            <span>Players</span>
            <span>{players.length} / 2</span>
          </div>

          {(["Player 1", "Player 2"] as PlayerType[]).map((slot) => {
            const occupant = players.find((p) => p.player === slot);
            const isMe = occupant && occupant.id === socket?.id;

            return (
              <div
                key={slot}
                className={`flex items-center justify-between p-4 rounded-xl border transition ${
                  occupant
                    ? "bg-emerald-500/10 border-emerald-500/30"
                    : "bg-white/5 border-white/10 border-dashed"
                }`}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`w-3 h-3 rounded-full ${
                      occupant ? "bg-emerald-400 animate-pulse" : "bg-gray-600"
                    }`}
                  />
                  <div>
                    <div className="text-white font-semibold">
                      {occupant ? occupant.name : "Waiting for player..."}
                      {isMe && (
                        <span className="ml-2 text-xs text-red-300">(You)</span>
                      )}
                    </div>
                    <div className="text-xs text-white/50">{slot}</div>
                  </div>
                </div>
                <span
                  className={`text-xs font-medium px-2.5 py-1 rounded-full ${
                    occupant
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "bg-white/10 text-white/40"
                  }`}
                >
                  {occupant ? "Joined" : "Empty"}
                </span>
              </div>
            );
          })}
        </div>

        {/* Action Area */}
        {isHost ? (
          <Button
            onClick={handleProceed}
            disabled={!isRoomFull}
            className={`w-full py-6 text-lg rounded-xl font-semibold transition ${
              isRoomFull
                ? "arena-action"
                : "bg-gray-700 text-white/40 cursor-not-allowed"
            }`}
          >
            {isRoomFull
              ? "Proceed to Character Selection"
              : "Waiting for Player 2 to join..."}
          </Button>
        ) : (
          <div className="text-center py-4 px-4 rounded-xl bg-white/5 border border-white/10 text-sm text-white/70">
            Waiting for host (Player 1) to start character selection...
          </div>
        )}
      </div>
    </RoomStage>
  );
}

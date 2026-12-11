"use client";

import RoomEntry from "@/components/RoomEntry";
import React, { useState } from "react";
import { useSocketContext } from "@/context/SocketContext";
import { useRouter } from "next/navigation";

type PlayerType = "Player 1" | "Player 2";
type PlayerMap = {
  [socketId: string]: PlayerType;
};
interface Player {
  id: string;
  name: string;
  player: PlayerType;
}

export default function JoinRoomPage() {
  const { socket, setMyRoomId, setMyName, setPlayerMap } = useSocketContext();
  const [roomId, setRoomId] = useState("");
  const [playerName, setPlayerName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  const handleJoinRoom = () => {
    const trimmedRoom = roomId.trim();
    const trimmedName = playerName.trim();
    if (!trimmedRoom || !trimmedName || !socket) return;

    setError(null);

    const onPlayerJoined = ({ players }: { players: Player[] }) => {
      socket.off("playerJoined", onPlayerJoined);
      socket.off("error", onError);

      const idToPlayerMap = players.reduce((acc: PlayerMap, { id, player }: Player) => {
        acc[id] = player;
        return acc;
      }, {} as PlayerMap);

      setMyRoomId(trimmedRoom);
      setMyName(trimmedName);
      setPlayerMap(idToPlayerMap);
      router.push("/waiting-room");
    };

    const onError = (msg: string) => {
      socket.off("playerJoined", onPlayerJoined);
      socket.off("error", onError);
      setError(msg);
    };

    socket.on("playerJoined", onPlayerJoined);
    socket.on("error", onError);
    socket.emit("joinRoom", { roomId: trimmedRoom, playerName: trimmedName });
  };

  return (
    <RoomEntry
      host={false}
      playerName={playerName}
      roomId={roomId}
      setPlayerName={setPlayerName}
      setRoomId={setRoomId}
      error={error}
      onSubmit={handleJoinRoom}
    />
  );
}

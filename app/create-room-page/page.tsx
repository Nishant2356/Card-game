"use client";

import RoomEntry from "@/components/RoomEntry";
import React, { useState } from "react";
import { useSocketContext } from "@/context/SocketContext";
import { useRouter } from "next/navigation";

type PlayerType = "Player 1" | "Player 2";

export default function CreateRoomPage() {
  const { socket, setMyRoomId, setMyName, setPlayerMap, playerMap } = useSocketContext();
  const [roomId, setRoomId] = useState("");
  const [playerName, setPlayerName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  const handleCreateRoom = () => {
    const trimmedRoom = roomId.trim();
    const trimmedName = playerName.trim() || "Player 1";
    if (!trimmedRoom || !socket) return;

    setError(null);

    const onRoomCreated = ({ roomId: createdId, player }: { roomId: string; player: PlayerType }) => {
      socket.off("roomCreated", onRoomCreated);
      socket.off("error", onError);

      setMyRoomId(createdId);
      setMyName(trimmedName);
      setPlayerMap({
        ...playerMap,
        [socket.id as string]: player,
      });
      router.push("/waiting-room");
    };

    const onError = (msg: string) => {
      socket.off("roomCreated", onRoomCreated);
      socket.off("error", onError);
      setError(msg);
    };

    socket.on("roomCreated", onRoomCreated);
    socket.on("error", onError);
    socket.emit("createRoom", { roomId: trimmedRoom, playerName: trimmedName });
  };

  return (
    <RoomEntry
      host={true}
      playerName={playerName}
      roomId={roomId}
      setPlayerName={setPlayerName}
      setRoomId={setRoomId}
      error={error}
      onSubmit={handleCreateRoom}
    />
  );
}

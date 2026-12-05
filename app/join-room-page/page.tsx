"use client";

import React, { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { motion } from "framer-motion";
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
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-gray-900 via-gray-800 to-black p-6">
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.4 }}
        className="w-full max-w-md"
      >
        <Card className="rounded-2xl shadow-2xl bg-gray-900/80 backdrop-blur-xl border border-white/10">
          <CardHeader className="text-center">
            <CardTitle className="text-2xl font-bold text-white tracking-wide">
              Join a Room
            </CardTitle>
            <p className="text-white/60 text-sm mt-2">
              Enter the room ID to join your friends
            </p>
          </CardHeader>
          <CardContent className="space-y-5">
            {/* Player Name */}
            <div>
              <label className="block text-sm font-medium text-white/70 mb-1">
                Your Name
              </label>
              <Input
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                placeholder="Enter your name"
                className="bg-gray-800/60 border-white/20 text-white placeholder:text-white/40"
              />
            </div>

            {/* Room ID */}
            <div>
              <label className="block text-sm font-medium text-white/70 mb-1">
                Room ID
              </label>
              <Input
                value={roomId}
                onChange={(e) => setRoomId(e.target.value)}
                placeholder="Enter room ID"
                className="bg-gray-800/60 border-white/20 text-white placeholder:text-white/40"
              />
            </div>

            {error && (
              <p className="text-sm text-rose-400 text-center">{error}</p>
            )}

            {/* Button */}
            <motion.div whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}>
              <Button
                onClick={handleJoinRoom}
                className="w-full py-6 text-lg rounded-xl bg-gradient-to-r from-green-500 to-emerald-600 text-white font-semibold shadow-lg hover:from-green-600 hover:to-emerald-700 transition"
              >
                Join Room
              </Button>
            </motion.div>
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
}

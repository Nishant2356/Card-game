// context/SocketContext.tsx
"use client";

import { useSocket } from "@/hooks/useSocket";
import React, { createContext, useContext, useEffect, useState } from "react";
import type { Socket } from "socket.io-client";

type SocketContextType = {
    socket: Socket | null;
    connected: boolean;
    myRoomId: string | null;
    myName: string | null;
    setMyRoomId: (id: string) => void;
    setMyName: (name: string) => void;
    playerMap: PlayerMap;
    setPlayerMap: (map: PlayerMap) => void;
};

type PlayerType = "Player 1" | "Player 2";
type PlayerMap = {
    [socketId: string]: PlayerType; // No undefined here
};

const SocketContext = createContext<SocketContextType | undefined>(undefined);

export const SocketProvider = ({ children }: { children: React.ReactNode }) => {
    const socket = useSocket();
    const [myRoomId, setMyRoomId] = useState<string | null>(null);
    const [myName, setMyName] = useState<string | null>(null);
    const [playerMap, setPlayerMap] = useState<PlayerMap>({});

    const [connected, setConnected] = useState(false);
    const [retrying, setRetrying] = useState(false);
    useEffect(() => {
        const online = () => { setConnected(true); setRetrying(false); };
        const offline = () => { setConnected(false); setRetrying(true); };
        setConnected(Boolean(socket?.connected));
        setRetrying(false);
        if (!socket) return;
        socket.on("connect", online);
        socket.on("disconnect", offline);
        socket.on("connect_error", offline);
        return () => {
            socket.off("connect", online);
            socket.off("disconnect", offline);
            socket.off("connect_error", offline);
        };
    }, [socket]);

    return (
        <SocketContext.Provider value={{ socket, connected, myRoomId, myName, setMyRoomId, setMyName, playerMap, setPlayerMap }}>
            {children}
            {socket && !connected && <div role="status" className="fixed bottom-4 left-1/2 z-[9999] w-max max-w-[94vw] -translate-x-1/2 rounded-lg border border-orange-400/40 bg-zinc-950 px-4 py-3 text-center text-sm text-orange-100 shadow-xl">
                {retrying ? "Reconnecting… Check your internet." : "Connecting to the arena…"}
                <a href="/" className="ml-3 underline">Main menu</a>
            </div>}
        </SocketContext.Provider>
    );
};

export const useSocketContext = () => {
    const context = useContext(SocketContext);
    if (!context) {
        throw new Error("useSocketContext must be used within a SocketProvider");
    }
    return context;
};


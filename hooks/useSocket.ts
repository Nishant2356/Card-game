import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { io, Socket } from 'socket.io-client';

export const useSocket = () => {
  const path = usePathname();
  const multiplayer = ["/create-room-page", "/join-room-page", "/waiting-room", "/battle-preparation", "/battle-page"]
    .includes(path.replace(/\/$/, ""));
  const [socket, setSocket] = useState<Socket | null>(null);

  useEffect(() => {
    if (!multiplayer) return;
    const socketUrl = process.env.NEXT_PUBLIC_SOCKET_URL || 'http://localhost:3001';
    const socketIo = io(socketUrl, {
      reconnection: true,
      // Native clients connect directly over secure WebSocket without HTTP polling.
      ...(process.env.NEXT_PUBLIC_ANDROID === "1" && { transports: ["websocket"] }),
      reconnectionDelay: 1000,
    });

    socketIo.on('connect', () => {
      console.log('Connected to socket server:', socketIo.id);
    });

    socketIo.on('disconnect', () => {
      console.log('Disconnected from socket server');
    });

    setSocket(socketIo);

    return () => {
      socketIo.disconnect();
    };
  }, [multiplayer]);

  return multiplayer ? socket : null;
};
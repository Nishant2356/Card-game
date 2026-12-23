import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { io, Socket } from 'socket.io-client';

export const useSocket = () => {
  const path = usePathname();
  const solo = process.env.NEXT_PUBLIC_ANDROID === "1" || path.startsWith("/solo");
  const [socket, setSocket] = useState<Socket | null>(null);

  useEffect(() => {
    if (solo) return;
    const socketUrl = process.env.NEXT_PUBLIC_SOCKET_URL || 'http://localhost:3001';
    const socketIo = io(socketUrl, {
      reconnection: true,
      reconnectionAttempts: 5,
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
  }, [solo]);

  return solo ? null : socket;
};
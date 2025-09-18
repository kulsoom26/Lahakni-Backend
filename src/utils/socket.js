import { io } from 'socket.io-client';
import dotenv from 'dotenv';

let socket;
dotenv.config();

export function getSocket() {
  if (!socket) {
    socket = io(process.env.BASE_URL, {
      transports: ['websocket'],
      extraHeaders: {
        "secret": process.env.SOCKET_SERVER_SECRET
      }
    });

    socket.on('connect', () => {
      console.log('[Socket.IO] Connected:', socket.id);
    });

    socket.on('connect_error', (err) => {
      console.error('[Socket.IO] Connection error:', err.message);
    });

    socket.on('disconnect', (reason) => {
      console.warn('[Socket.IO] Disconnected:', reason);
    });
  }

  return socket;
}
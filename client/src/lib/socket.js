import { io } from 'socket.io-client';

export const SERVER_URL = import.meta.env.VITE_SERVER_URL || 'http://localhost:5001';
export const DEMO_CLASS_ID = 'demo_class_live';

// Create a fresh socket — NOT autoConnected, caller decides when to connect
const socket = io(SERVER_URL, {
  autoConnect: false,
  transports: ['websocket', 'polling'], // try websocket first, fallback to polling
});

export default socket;

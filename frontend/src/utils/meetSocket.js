import { io } from 'socket.io-client';
import { MEET_BACKEND_URL } from '@/config/env';

export const createMeetSocket = () => {
  return io(MEET_BACKEND_URL, {
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: 5,
    reconnectionDelay: 1000,
  });
};

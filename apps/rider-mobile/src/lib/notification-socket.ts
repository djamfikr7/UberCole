/**
 * Foreground realtime notification listener (RT-01 client side).
 *
 * The backend emits `notification:new` to room `user:{userId}` on every
 * persisted notification. Listening here keeps the notification badge/list
 * fresh and shows a non-intrusive toast without requiring the user to be on
 * the notifications tab. Push delivery itself uses the Expo Push API (M-05).
 */

import { Platform, ToastAndroid } from 'react-native';
import { io } from 'socket.io-client';
import type { QueryClient } from '@tanstack/react-query';
import { getAccessToken } from './api-client';

const SOCKET_URL =
  process.env.EXPO_PUBLIC_SOCKET_URL ||
  process.env.EXPO_PUBLIC_API_URL ||
  'http://localhost:3002';

export function startNotificationSocket(queryClient: QueryClient): () => void {
  const socket = io(SOCKET_URL, {
    transports: ['websocket', 'polling'],
    auth: (cb: (data: { token: string }) => void) => {
      void getAccessToken().then((token) => cb({ token: token ?? '' }));
    },
    reconnectionDelayMax: 10000,
  });

  socket.on('notification:new', (n: { title?: string; body?: string }) => {
    void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    void queryClient.invalidateQueries({ queryKey: ['unread-count'] });
    void queryClient.invalidateQueries({ queryKey: ['unreadCount'] });
    if (Platform.OS === 'android' && n.title) {
      ToastAndroid.show(`${n.title}${n.body ? `: ${n.body}` : ''}`, ToastAndroid.SHORT);
    }
  });

  return () => {
    socket.removeAllListeners();
    socket.disconnect();
  };
}

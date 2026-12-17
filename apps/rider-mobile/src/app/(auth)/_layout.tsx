/**
 * (auth)/_layout.tsx — Auth group layout (login, register).
 *
 * Provides a shared stack header for auth screens.
 */

import { Stack } from 'expo-router';

export default function AuthLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: '#F7F4F2' },
        animation: 'slide_from_right',
      }}
    />
  );
}
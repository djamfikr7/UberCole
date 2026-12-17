/**
 * (auth)/_layout.tsx — Auth group layout (login, register).
 */

import { Stack } from 'expo-router';
import { useTheme } from '@ubercole/ui';

export default function AuthLayout() {
  const { isDark } = useTheme();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        // Aurora paper / ink (tokens.css) instead of the old sky palette.
        contentStyle: { backgroundColor: isDark ? '#0b0710' : '#faf6f3' },
        animation: 'slide_from_right',
      }}
    />
  );
}

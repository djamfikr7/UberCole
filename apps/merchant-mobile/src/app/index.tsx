/**
 * index.tsx — entry redirect: authenticated → (tabs), else → (auth)/login.
 */

import { Redirect } from 'expo-router';
import { useAuthStore } from '../lib/auth';

export default function Index() {
  const user = useAuthStore((s) => s.user);
  return <Redirect href={user ? '/(tabs)/dashboard' : '/(auth)/login'} />;
}

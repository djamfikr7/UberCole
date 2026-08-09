/**
 * onboarding.ts — First-launch onboarding persistence for UberCole Rider.
 *
 * The onboarding carousel + permissions screen (template R4) are shown once,
 * on first launch. A flag persisted in platform storage gates the flow so
 * subsequent launches skip straight to the auth/home redirect in index.tsx.
 *
 * Storage mirrors the token approach in lib/auth.ts: SecureStore on native,
 * localStorage on web.
 */

import { Platform } from 'react-native';

const ONBOARDED_KEY = 'ubercole_onboarded';

const storageGet = async (key: string): Promise<string | null> => {
  if (Platform.OS === 'web') {
    return typeof window !== 'undefined' ? localStorage.getItem(key) : null;
  }
  const SecureStore = await import('expo-secure-store');
  return SecureStore.getItemAsync(key);
};

const storageSet = async (key: string, value: string): Promise<void> => {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') localStorage.setItem(key, value);
    return;
  }
  const SecureStore = await import('expo-secure-store');
  await SecureStore.setItemAsync(key, value);
};

/** True once the user has completed (or skipped) onboarding. */
export async function hasOnboarded(): Promise<boolean> {
  try {
    return (await storageGet(ONBOARDED_KEY)) === '1';
  } catch {
    // Fail open — don't trap the user in onboarding on a storage error.
    return true;
  }
}

/** Persist that onboarding is complete. */
export async function markOnboarded(): Promise<void> {
  try {
    await storageSet(ONBOARDED_KEY, '1');
  } catch {
    // Non-fatal — worst case the user sees onboarding again next launch.
  }
}

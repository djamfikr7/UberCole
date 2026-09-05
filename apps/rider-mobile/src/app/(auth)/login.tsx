/**
 * (auth)/login.tsx — Login screen for UberCole Rider.
 *
 * R-003 Login: email/phone + password.
 * Calls POST /api/v1/auth/login via auth store.
 * On success the splash redirect handles navigation.
 */

import { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Alert,
} from 'react-native';
import { Link, useRouter } from 'expo-router';
import { useAuthStore } from '../../lib/auth';

export default function LoginScreen() {
  // Inputs are pre-filled with the seeded demo credentials from .env so the
  // user can sign in immediately. Production builds would start empty.
  // See apps/backend/prisma/seed.ts for the canonical demo accounts.
  const [identifier, setIdentifier] = useState(
    process.env.EXPO_PUBLIC_DEMO_IDENTIFIER || 'rider@ubercole.test'
  );
  const [password, setPassword] = useState(
    process.env.EXPO_PUBLIC_DEMO_PASSWORD || 'rider12345'
  );
  const login = useAuthStore((s) => s.login);
  const isAuthenticating = useAuthStore((s) => s.isAuthenticating);
  const error = useAuthStore((s) => s.error);
  const clearError = useAuthStore((s) => s.clearError);
  const router = useRouter();

  // DEV auto-login for on-device testing (remove after demo).
  useEffect(() => {
    if (__DEV__) {
      const t = setTimeout(async () => {
        const identifier = process.env.EXPO_PUBLIC_DEMO_IDENTIFIER || 'rider@ubercole.test';
        const pass = process.env.EXPO_PUBLIC_DEMO_PASSWORD || 'rider12345';
        const isEmail = identifier.includes('@');
        const payload = isEmail ? { email: identifier, password: pass } : { phone: identifier, password: pass };
        const ok = await login(payload);
        if (ok) router.replace('/(tabs)/home');
      }, 1500);
      return () => clearTimeout(t);
    }
  }, []);

  // Detect if identifier looks like email (has @) or phone (digits)
  const isEmail = identifier.includes('@');

  const handleLogin = async () => {
    if (!identifier.trim() || !password.trim()) {
      Alert.alert('Validation', 'Please enter both identifier and password.');
      return;
    }

    clearError();
    const body: { email?: string; phone?: string; password: string } = {
      password,
    };

    if (isEmail) {
      body.email = identifier.trim();
    } else {
      body.phone = identifier.trim();
    }

    const success = await login(body);
    // Navigate on success — the auth group does not watch the store, so the
    // redirect must happen here (mirrors driver/merchant login screens).
    if (success) {
      router.replace('/(tabs)/home');
    } else if (error) {
      Alert.alert('Login Failed', error);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      className="flex-1"
    >
      <ScrollView
        className="flex-1 bg-surface-background"
        contentContainerStyle={{ flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
      >
        <View className="flex-1 px-2xl pt-3xl pb-xl justify-center">
          {/* Logo / Brand */}
          <View className="items-center pb-3xl">
            <Text className="text-display text-brand-primary">UberCole</Text>
            <Text className="text-bodySmall text-text-secondary mt-sm">
              Ride smarter, ride cheaper
            </Text>
          </View>

          {/* Heading */}
          <Text className="text-heading1 text-text-primary mb-lg">Welcome back</Text>
          <Text className="text-bodySmall text-text-secondary mb-xl">
            Sign in to request a ride
          </Text>

          {/* Identifier */}
          <View className="mb-lg">
            <Text className="text-caption text-text-tertiary mb-xs tracking-wide">
              EMAIL OR PHONE
            </Text>
            <TextInput
              className="bg-surface-input rounded-md px-lg py-md text-body text-text-primary border border-border"
              placeholder="you@example.com or +1234567890"
              placeholderTextColor="#94A3B8"
              value={identifier}
              onChangeText={(t) => {
                setIdentifier(t);
                if (error) clearError();
              }}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType={isEmail ? 'email-address' : 'default'}
            />
          </View>

          {/* Password */}
          <View className="mb-xl">
            <Text className="text-caption text-text-tertiary mb-xs tracking-wide">
              PASSWORD
            </Text>
            <TextInput
              className="bg-surface-input rounded-md px-lg py-md text-body text-text-primary border border-border"
              placeholder="Your password"
              placeholderTextColor="#94A3B8"
              value={password}
              onChangeText={(t) => {
                setPassword(t);
                if (error) clearError();
              }}
              secureTextEntry
            />
          </View>

          {/* Forgot password */}
          <View className="items-end mb-lg">
            <Link href="/(auth)/forgot-password" asChild>
              <TouchableOpacity>
                <Text className="text-bodySmall text-brand-primary font-semibold">
                  Forgot password?
                </Text>
              </TouchableOpacity>
            </Link>
          </View>

          {/* Login Button */}
          <TouchableOpacity
            className={`rounded-md py-md items-center ${isAuthenticating ? 'bg-brand-primaryDark' : 'bg-brand-primary'}`}
            onPress={handleLogin}
            disabled={isAuthenticating}
            activeOpacity={0.8}
          >
            <Text className="text-button text-text-inverse">
              {isAuthenticating ? 'Signing in…' : 'Sign In'}
            </Text>
          </TouchableOpacity>

          {/* Register link */}
          <View className="flex-row justify-center mt-xl">
            <Text className="text-bodySmall text-text-secondary">
              Don&apos;t have an account?{' '}
            </Text>
            <Link href="/(auth)/register" asChild>
              <TouchableOpacity>
                <Text className="text-bodySmall text-brand-primary font-semibold">
                  Sign up
                </Text>
              </TouchableOpacity>
            </Link>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
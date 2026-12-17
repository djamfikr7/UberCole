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
import { Ionicons } from '@expo/vector-icons';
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
  const [showPassword, setShowPassword] = useState(false);
  const login = useAuthStore((s) => s.login);
  const isAuthenticating = useAuthStore((s) => s.isAuthenticating);
  const error = useAuthStore((s) => s.error);
  const clearError = useAuthStore((s) => s.clearError);
  const router = useRouter();

  // DEV auto-login for on-device testing (remove after demo).
  useEffect(() => {
    if (!__DEV__) return undefined;
    const timer = setTimeout(async () => {
      const id = process.env.EXPO_PUBLIC_DEMO_IDENTIFIER || 'rider@ubercole.test';
      const pass = process.env.EXPO_PUBLIC_DEMO_PASSWORD || 'rider12345';
      const isEmail = id.includes('@');
      const payload = isEmail ? { email: id, password: pass } : { phone: id, password: pass };
      const ok = await login(payload);
      if (ok) router.replace('/(tabs)/home');
    }, 1500);
    return () => clearTimeout(timer);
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
          {/* Brand hero */}
          <View className="items-center pb-3xl">
            <View className="w-24 h-24 rounded-full bg-brand-primary/10 items-center justify-center mb-md">
              <View className="w-16 h-16 rounded-3xl bg-brand-primary items-center justify-center">
                <Ionicons name="car-sport" size={34} color="#190610" />
              </View>
            </View>
            <Text className="text-heading1 text-text-primary">UberCole</Text>
            <Text className="text-bodySmall text-text-secondary mt-xs">
              Rides, food and more across Algeria
            </Text>
          </View>

          <Text className="text-heading2 text-text-primary mb-xs">Welcome back</Text>
          <Text className="text-bodySmall text-text-secondary mb-xl">
            Sign in to request a ride
          </Text>

          {/* Identifier */}
          <View className="mb-lg">
            <Text className="text-caption text-text-tertiary mb-xs tracking-wide">
              EMAIL OR PHONE
            </Text>
            <View className="bg-surface-input rounded-lg px-lg flex-row items-center border border-border">
              <Ionicons name={isEmail ? 'mail-outline' : 'call-outline'} size={18} color="#8C8294" />
              <TextInput
                className="flex-1 py-md ml-sm text-body text-text-primary"
                placeholder="you@example.com or +213…"
                placeholderTextColor="#8C8294"
                value={identifier}
                onChangeText={(value) => {
                  setIdentifier(value);
                  if (error) clearError();
                }}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType={isEmail ? 'email-address' : 'default'}
              />
            </View>
          </View>

          {/* Password */}
          <View className="mb-xl">
            <Text className="text-caption text-text-tertiary mb-xs tracking-wide">
              PASSWORD
            </Text>
            <View className="bg-surface-input rounded-lg px-lg flex-row items-center border border-border">
              <Ionicons name="lock-closed-outline" size={18} color="#8C8294" />
              <TextInput
                className="flex-1 py-md ml-sm text-body text-text-primary"
                placeholder="Your password"
                placeholderTextColor="#8C8294"
                value={password}
                onChangeText={(value) => {
                  setPassword(value);
                  if (error) clearError();
                }}
                secureTextEntry={!showPassword}
              />
              <TouchableOpacity
                onPress={() => setShowPassword((v) => !v)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
              >
                <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={18} color="#8C8294" />
              </TouchableOpacity>
            </View>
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
            className={`rounded-xl py-lg items-center flex-row justify-center ${isAuthenticating ? 'bg-brand-primaryDark' : 'bg-brand-primary'}`}
            onPress={handleLogin}
            disabled={isAuthenticating}
            activeOpacity={0.85}
          >
            <Text className="text-button text-brand-ink">
              {isAuthenticating ? 'Signing in…' : 'Sign In'}
            </Text>
            {!isAuthenticating && <Ionicons name="arrow-forward" size={18} color="#190610" style={{ marginLeft: 6 }} />}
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

/**
 * (auth)/login.tsx — Driver sign-in.
 *
 * Pre-filled with the seeded demo driver in development builds; production
 * builds start empty. On success the driver lands on the dashboard.
 */

import { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../lib/auth';

export default function LoginScreen() {
  const router = useRouter();
  const { login, isAuthenticating, error } = useAuth();
  // Pre-fill with seeded demo credentials in development builds only
  // (see apps/backend/prisma/seed.ts); production builds start empty.
  const [email, setEmail] = useState(
    __DEV__ ? (process.env.EXPO_PUBLIC_DEMO_IDENTIFIER || '[EMAIL_1]') : ''
  );
  const [password, setPassword] = useState(
    __DEV__ ? (process.env.EXPO_PUBLIC_DEMO_PASSWORD || 'driver12345') : ''
  );

  async function handleSubmit() {
    try {
      await login(email, password);
      router.replace('/(tabs)/dashboard');
    } catch { /* error rendered */ }
  }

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
          {/* Brand */}
          <View className="items-center pb-3xl">
            <View className="w-20 h-20 rounded-3xl bg-brand-primary items-center justify-center mb-lg">
              <Ionicons name="car-sport" size={40} color="#190610" />
            </View>
            <Text className="text-heading1 text-text-primary">UberCole</Text>
            <Text className="text-bodySmall text-text-secondary mt-xs">
              Driver partner
            </Text>
          </View>

          <Text className="text-heading2 text-text-primary mb-xs">Sign in to drive</Text>
          <Text className="text-bodySmall text-text-secondary mb-xl">
            Go online, accept rides and track your earnings.
          </Text>

          <Text className="text-caption text-text-tertiary mb-xs tracking-wide">EMAIL</Text>
          <TextInput
            className="bg-surface-input rounded-lg px-lg py-md text-body text-text-primary border border-border mb-lg"
            placeholder="[EMAIL_2]"
            placeholderTextColor="#8C8294"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
          />

          <Text className="text-caption text-text-tertiary mb-xs tracking-wide">PASSWORD</Text>
          <TextInput
            className="bg-surface-input rounded-lg px-lg py-md text-body text-text-primary border border-border mb-lg"
            placeholder="Your password"
            placeholderTextColor="#8C8294"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
          />

          {error && (
            <View className="bg-brand-danger/10 rounded-lg px-md py-sm mb-md flex-row items-center">
              <Ionicons name="alert-circle" size={16} color="#FF5A6E" />
              <Text className="text-bodySmall text-brand-danger ml-xs flex-1">{error}</Text>
            </View>
          )}

          <TouchableOpacity
            className={`rounded-xl py-lg items-center flex-row justify-center ${isAuthenticating ? 'bg-brand-primaryDark' : 'bg-brand-primary'}`}
            onPress={handleSubmit}
            disabled={isAuthenticating}
            activeOpacity={0.85}
          >
            {isAuthenticating ? (
              <Text className="text-button text-brand-ink">Signing in…</Text>
            ) : (
              <>
                <Text className="text-button text-brand-ink mr-xs">Sign in</Text>
                <Ionicons name="arrow-forward" size={18} color="#190610" />
              </>
            )}
          </TouchableOpacity>

          <View className="flex-row items-center justify-center mt-xl">
            <Ionicons name="shield-checkmark-outline" size={14} color="#8C8294" />
            <Text className="text-caption text-text-tertiary ml-xs">
              Verified driver account required
            </Text>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/**
 * (auth)/login.tsx — Merchant login (email/phone + password).
 * Seeded demo: merchant@ubercole.test (role MERCHANT).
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
  Alert,
} from 'react-native';
import { Link, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useI18n } from '@ubercole/shared';
import { useAuthStore } from '../../lib/auth';

export default function LoginScreen() {
  const { t } = useI18n();
  const router = useRouter();
  // Seeded demo account is merchant@ubercole.test / merchant12345 (see prisma/seed.ts).
  // Values are read from .env so the same login works across local, staging, and prod.
  const [identifier, setIdentifier] = useState(
    process.env.EXPO_PUBLIC_DEMO_IDENTIFIER || 'merchant@ubercole.test'
  );
  const [password, setPassword] = useState(
    process.env.EXPO_PUBLIC_DEMO_PASSWORD || 'merchant12345'
  );
  const login = useAuthStore((s) => s.login);
  const isAuthenticating = useAuthStore((s) => s.isAuthenticating);
  const error = useAuthStore((s) => s.error);
  const clearError = useAuthStore((s) => s.clearError);

  const isEmail = identifier.includes('@');

  const handleLogin = async () => {
    if (!identifier.trim() || !password.trim()) {
      Alert.alert('Validation', 'Enter identifier and password');
      return;
    }
    clearError();
    const body: { email?: string; phone?: string; password: string } = { password };
    if (isEmail) body.email = identifier.trim();
    else body.phone = identifier.trim();
    const ok = await login(body);
    if (ok) router.replace('/(tabs)/dashboard');
  };

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-surface-background"
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24 }}
        keyboardShouldPersistTaps="handled"
      >
        <View className="items-center mb-2xl">
          <View className="w-24 h-24 rounded-full bg-brand-primary/10 items-center justify-center mb-md">
            <View className="w-16 h-16 rounded-3xl bg-brand-primary items-center justify-center">
              <Ionicons name="storefront" size={32} color="#190610" />
            </View>
          </View>
          <Text className="text-heading1 text-text-primary">UberCole</Text>
          <Text className="text-bodySmall text-text-secondary mt-xs">
            {t('merchant.my')} · Merchant console
          </Text>
        </View>

        <Text className="text-heading2 text-text-primary mb-xs">Welcome back</Text>
        <Text className="text-bodySmall text-text-secondary mb-xl">
          Sign in to manage orders, menu and payouts.
        </Text>

        <View className="bg-surface-input rounded-lg px-lg flex-row items-center border border-border mb-md">
          <Ionicons name={isEmail ? 'mail-outline' : 'call-outline'} size={18} color="#8C8294" />
          <TextInput
            className="flex-1 py-md ml-sm text-body text-text-primary"
            placeholder={t('auth.email') + ' / ' + t('auth.phone')}
            placeholderTextColor="#8C8294"
            autoCapitalize="none"
            keyboardType={isEmail ? 'email-address' : 'phone-pad'}
            value={identifier}
            onChangeText={(value) => {
              setIdentifier(value);
              if (error) clearError();
            }}
          />
        </View>

        <View className="bg-surface-input rounded-lg px-lg flex-row items-center border border-border mb-md">
          <Ionicons name="lock-closed-outline" size={18} color="#8C8294" />
          <TextInput
            className="flex-1 py-md ml-sm text-body text-text-primary"
            placeholder={t('auth.password')}
            placeholderTextColor="#8C8294"
            secureTextEntry
            value={password}
            onChangeText={(value) => {
              setPassword(value);
              if (error) clearError();
            }}
          />
        </View>

        {error !== null && (
          <View className="bg-brand-danger/10 rounded-lg px-md py-sm mb-md flex-row items-center">
            <Ionicons name="alert-circle" size={16} color="#FF5A6E" />
            <Text className="text-bodySmall text-brand-danger ml-xs flex-1">{error}</Text>
          </View>
        )}

        <TouchableOpacity
          className={`rounded-xl py-lg items-center mb-md flex-row justify-center ${isAuthenticating ? 'bg-brand-primaryDark' : 'bg-brand-primary'}`}
          disabled={isAuthenticating}
          onPress={() => void handleLogin()}
          activeOpacity={0.85}
        >
          <Text className="text-button text-brand-ink">
            {isAuthenticating ? 'Signing in…' : t('auth.login')}
          </Text>
          {!isAuthenticating && <Ionicons name="arrow-forward" size={18} color="#190610" style={{ marginLeft: 6 }} />}
        </TouchableOpacity>

        <View className="flex-row justify-center">
          <Text className="text-bodySmall text-text-tertiary">{t('auth.register')}? </Text>
          <Link href="/(auth)/register" className="text-bodySmall text-brand-primary font-semibold">
            {t('auth.register')}
          </Link>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/**
 * (auth)/login.tsx — Merchant login (email/phone + password).
 * Seeded demo: merchant@ubercole.test (role MERCHANT).
 */

import { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, KeyboardAvoidingView, Platform, ScrollView, Alert } from 'react-native';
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
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24 }}>
        <View className="items-center mb-xl">
          <View className="w-20 h-20 rounded-full bg-brand-primary items-center justify-center mb-md">
            <Ionicons name="storefront" size={36} color="#FFFFFF" />
          </View>
          <Text className="text-heading1 text-text-primary">UberCole {t('merchant.my')}</Text>
          <Text className="text-bodySmall text-text-tertiary mt-xs">{t('auth.language.hint')}</Text>
        </View>

        <TextInput
          className="bg-surface-card rounded-lg border border-border px-md py-md text-body text-text-primary mb-sm"
          placeholder={t('auth.email') + ' / ' + t('auth.phone')}
          placeholderTextColor="#94A3B8"
          autoCapitalize="none"
          keyboardType={isEmail ? 'email-address' : 'phone-pad'}
          value={identifier}
          onChangeText={setIdentifier}
        />
        <TextInput
          className="bg-surface-card rounded-lg border border-border px-md py-md text-body text-text-primary mb-md"
          placeholder={t('auth.password')}
          placeholderTextColor="#94A3B8"
          secureTextEntry
          value={password}
          onChangeText={setPassword}
        />

        {error !== null && <Text className="text-bodySmall text-brand-danger mb-md">{error}</Text>}

        <TouchableOpacity
          className="bg-brand-primary rounded-lg py-md items-center mb-md"
          disabled={isAuthenticating}
          onPress={() => void handleLogin()}
        >
          <Text className="text-button text-text-inverse">{isAuthenticating ? '...' : t('auth.login')}</Text>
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

/**
 * (auth)/register.tsx — Merchant account registration (role MERCHANT).
 * After signup the user is redirected to (tabs) and sees the onboarding
 * card ("register your store") if no Merchant row exists yet.
 */

import { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, KeyboardAvoidingView, Platform, ScrollView, Alert } from 'react-native';
import { Link, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useI18n } from '@ubercole/shared';
import { useAuthStore } from '../../lib/auth';

export default function RegisterScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const register = useAuthStore((s) => s.register);
  const isAuthenticating = useAuthStore((s) => s.isAuthenticating);
  const error = useAuthStore((s) => s.error);
  const clearError = useAuthStore((s) => s.clearError);

  const handleRegister = async () => {
    if (!fullName.trim() || !password.trim() || (!email.trim() && !phone.trim())) {
      Alert.alert('Validation', 'Fill name, password and email or phone');
      return;
    }
    clearError();
    const ok = await register({
      fullName: fullName.trim(),
      ...(email.trim() ? { email: email.trim() } : {}),
      ...(phone.trim() ? { phone: phone.trim() } : {}),
      password,
      role: 'MERCHANT',
    });
    if (ok) router.replace('/(tabs)/dashboard');
    else Alert.alert('Registration failed', error ?? 'Please try again');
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
          <Text className="text-heading1 text-text-primary">{t('auth.register')}</Text>
          <Text className="text-bodySmall text-text-tertiary mt-xs">UberCole {t('merchant.my')}</Text>
        </View>

        <TextInput className="bg-surface-card rounded-lg border border-border px-md py-md text-body text-text-primary mb-sm"
          placeholder={t('profile.my')} placeholderTextColor="#8C8294" value={fullName} onChangeText={setFullName} />
        <TextInput className="bg-surface-card rounded-lg border border-border px-md py-md text-body text-text-primary mb-sm"
          placeholder={t('auth.email')} placeholderTextColor="#8C8294" autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail} />
        <TextInput className="bg-surface-card rounded-lg border border-border px-md py-md text-body text-text-primary mb-sm"
          placeholder={t('auth.phone')} placeholderTextColor="#8C8294" keyboardType="phone-pad" value={phone} onChangeText={setPhone} />
        <TextInput className="bg-surface-card rounded-lg border border-border px-md py-md text-body text-text-primary mb-md"
          placeholder={t('auth.password')} placeholderTextColor="#8C8294" secureTextEntry value={password} onChangeText={setPassword} />

        {error !== null && <Text className="text-bodySmall text-brand-danger mb-md">{error}</Text>}

        <TouchableOpacity
          className="bg-brand-primary rounded-lg py-md items-center mb-md"
          disabled={isAuthenticating}
          onPress={() => void handleRegister()}
        >
          <Text className="text-button text-text-inverse">{isAuthenticating ? '...' : t('auth.register')}</Text>
        </TouchableOpacity>

        <View className="flex-row justify-center">
          <Text className="text-bodySmall text-text-tertiary">{t('auth.login')}? </Text>
          <Link href="/(auth)/login" className="text-bodySmall text-brand-primary font-semibold">
            {t('auth.login')}
          </Link>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

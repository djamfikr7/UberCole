/**
 * (auth)/forgot-password.tsx — Password recovery for UberCole Rider.
 *
 * R-003 Forgot Password: two-step flow.
 *  Step 1 — enter email/phone → POST /auth/forgot-password (issues a 6-digit code).
 *  Step 2 — enter code + new password → POST /auth/reset-password.
 * On success the rider returns to login.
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
  ActivityIndicator,
} from 'react-native';
import { Link, router } from 'expo-router';
import { useI18n } from '@ubercole/shared';
import { apiRequest } from '../../lib/api-client';

type Step = 'request' | 'reset' | 'done';

export default function ForgotPasswordScreen() {
  const { t } = useI18n();
  const [step, setStep] = useState<Step>('request');
  const [identifier, setIdentifier] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const isEmail = identifier.includes('@');
  const contactBody = isEmail ? { email: identifier.trim() } : { phone: identifier.trim() };

  const requestCode = async () => {
    if (!identifier.trim()) {
      setError('Enter your email or phone number.');
      return;
    }
    setBusy(true);
    setError(null);
    const res = await apiRequest<{ message: string }>('/auth/forgot-password', {
      method: 'POST',
      body: contactBody,
      noAuth: true,
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.error || 'Could not send a reset code.');
      return;
    }
    setNotice('We sent a 6-digit code to your contact. In local dev the code is printed in the backend logs.');
    setStep('reset');
  };

  const resetPassword = async () => {
    if (code.trim().length !== 6) {
      setError('Enter the 6-digit code.');
      return;
    }
    if (password.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    setError(null);
    const res = await apiRequest<{ message: string }>('/auth/reset-password', {
      method: 'POST',
      body: { ...contactBody, code: code.trim(), newPassword: password },
      noAuth: true,
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.error || 'Reset failed. Check your code and try again.');
      return;
    }
    setStep('done');
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} className="flex-1">
      <ScrollView
        className="flex-1 bg-surface-background"
        contentContainerStyle={{ flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
      >
        <View className="flex-1 px-2xl pt-3xl pb-xl justify-center">
          {/* Back to login */}
          <Link href="/(auth)/login" asChild>
            <TouchableOpacity className="self-start mb-xl">
              <Text className="text-bodySmall text-brand-primary font-semibold">← Back to sign in</Text>
            </TouchableOpacity>
          </Link>

          <Text className="text-heading1 text-text-primary mb-sm">
            {step === 'done' ? 'Password updated' : 'Reset password'}
          </Text>
          <Text className="text-bodySmall text-text-secondary mb-xl">
            {step === 'request' && "Enter the email or phone linked to your account and we'll send a reset code."}
            {step === 'reset' && 'Enter the 6-digit code and choose a new password.'}
            {step === 'done' && 'You can now sign in with your new password.'}
          </Text>

          {notice && step === 'reset' && (
            <View className="bg-brand-primary/10 border border-brand-primary/30 rounded-md p-md mb-lg">
              <Text className="text-caption text-brand-primaryDark">{notice}</Text>
            </View>
          )}

          {error && (
            <View className="bg-brand-danger/10 border border-brand-danger/30 rounded-md p-md mb-lg">
              <Text className="text-caption text-brand-danger">{error}</Text>
            </View>
          )}

          {step === 'request' && (
            <>
              <View className="mb-lg">
                <Text className="text-caption text-text-tertiary mb-xs tracking-wide">{t('auth.emailOrPhone')}</Text>
                <TextInput
                  className="bg-surface-input rounded-md px-lg py-md text-body text-text-primary border border-border"
                  placeholder="you@example.com or +1234567890"
                  placeholderTextColor="#94A3B8"
                  value={identifier}
                  onChangeText={(t) => { setIdentifier(t); if (error) setError(null); }}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType={isEmail ? 'email-address' : 'phone-pad'}
                />
              </View>
              <TouchableOpacity
                className={`rounded-md py-md items-center ${busy ? 'bg-brand-primaryDark' : 'bg-brand-primary'}`}
                onPress={requestCode}
                disabled={busy}
                activeOpacity={0.8}
              >
                {busy ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text className="text-button text-text-inverse">{t('auth.sendResetCode')}</Text>
                )}
              </TouchableOpacity>
            </>
          )}

          {step === 'reset' && (
            <>
              <View className="mb-lg">
                <Text className="text-caption text-text-tertiary mb-xs tracking-wide">{t('auth.resetCode')}</Text>
                <TextInput
                  className="bg-surface-input rounded-md px-lg py-md text-body text-text-primary border border-border tracking-widest"
                  placeholder="123456"
                  placeholderTextColor="#94A3B8"
                  value={code}
                  onChangeText={(t) => { setCode(t.replace(/\D/g, '').slice(0, 6)); if (error) setError(null); }}
                  keyboardType="number-pad"
                  maxLength={6}
                />
              </View>
              <View className="mb-lg">
                <Text className="text-caption text-text-tertiary mb-xs tracking-wide">{t('auth.newPassword')}</Text>
                <TextInput
                  className="bg-surface-input rounded-md px-lg py-md text-body text-text-primary border border-border"
                  placeholder="At least 8 characters"
                  placeholderTextColor="#94A3B8"
                  value={password}
                  onChangeText={(t) => { setPassword(t); if (error) setError(null); }}
                  secureTextEntry
                />
              </View>
              <View className="mb-xl">
                <Text className="text-caption text-text-tertiary mb-xs tracking-wide">{t('auth.confirmPassword')}</Text>
                <TextInput
                  className="bg-surface-input rounded-md px-lg py-md text-body text-text-primary border border-border"
                  placeholder="Repeat new password"
                  placeholderTextColor="#94A3B8"
                  value={confirm}
                  onChangeText={(t) => { setConfirm(t); if (error) setError(null); }}
                  secureTextEntry
                />
              </View>
              <TouchableOpacity
                className={`rounded-md py-md items-center ${busy ? 'bg-brand-primaryDark' : 'bg-brand-primary'}`}
                onPress={resetPassword}
                disabled={busy}
                activeOpacity={0.8}
              >
                {busy ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text className="text-button text-text-inverse">{t('auth.resetPassword')}</Text>
                )}
              </TouchableOpacity>
              <TouchableOpacity className="self-center mt-lg" onPress={() => { setStep('request'); setError(null); setCode(''); }}>
                <Text className="text-bodySmall text-brand-primary font-semibold">{t('auth.resendCode')}</Text>
              </TouchableOpacity>
            </>
          )}

          {step === 'done' && (
            <TouchableOpacity
              className="rounded-md py-md items-center bg-brand-primary"
              onPress={() => router.replace('/(auth)/login')}
              activeOpacity={0.8}
            >
              <Text className="text-button text-text-inverse">{t('auth.backToSignIn')}</Text>
            </TouchableOpacity>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

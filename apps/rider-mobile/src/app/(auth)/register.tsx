/**
 * (auth)/register.tsx — Register screen for UberCole Rider.
 *
 * R-004 Register: fullName, email/phone, password.
 * Calls POST /api/v1/auth/register.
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
import { useAuthStore } from '../../lib/auth';

export default function RegisterScreen() {
  const [fullName, setFullName] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const register = useAuthStore((s) => s.register);
  const isAuthenticating = useAuthStore((s) => s.isAuthenticating);
  const error = useAuthStore((s) => s.error);
  const clearError = useAuthStore((s) => s.clearError);
  const router = useRouter();

  const isEmail = identifier.includes('@');

  const handleRegister = async () => {
    // Client-side validation
    if (!fullName.trim()) {
      Alert.alert('Validation', 'Please enter your full name.');
      return;
    }
    if (!identifier.trim()) {
      Alert.alert('Validation', 'Please enter your email or phone.');
      return;
    }
    if (!password.trim()) {
      Alert.alert('Validation', 'Please enter a password.');
      return;
    }
    if (password.length < 8) {
      Alert.alert('Validation', 'Password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      Alert.alert('Validation', 'Passwords do not match.');
      return;
    }

    clearError();
    const body: {
      fullName: string;
      email?: string;
      phone?: string;
      password: string;
      role: 'RIDER';
    } = {
      fullName: fullName.trim(),
      password,
      role: 'RIDER',
    };

    if (isEmail) {
      body.email = identifier.trim();
    } else {
      body.phone = identifier.trim();
    }

    const success = await register(body);
    // Navigate on success — the auth group does not watch the store, so the
    // redirect must happen here (mirrors merchant register screen).
    if (success) {
      router.replace('/(tabs)/home');
    } else if (error) {
      Alert.alert('Registration Failed', error);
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
          {/* Heading */}
          <Text className="text-heading1 text-text-primary mb-xs">Create account</Text>
          <Text className="text-bodySmall text-text-secondary mb-xl">
            Join UberCole and start riding
          </Text>

          {/* Full Name */}
          <View className="mb-lg">
            <Text className="text-caption text-text-tertiary mb-xs tracking-wide">
              FULL NAME
            </Text>
            <TextInput
              className="bg-surface-input rounded-md px-lg py-md text-body text-text-primary border border-border"
              placeholder="John Doe"
              placeholderTextColor="#8C8294"
              value={fullName}
              onChangeText={(t) => {
                setFullName(t);
                if (error) clearError();
              }}
              autoCapitalize="words"
            />
          </View>

          {/* Email / Phone */}
          <View className="mb-lg">
            <Text className="text-caption text-text-tertiary mb-xs tracking-wide">
              EMAIL OR PHONE
            </Text>
            <TextInput
              className="bg-surface-input rounded-md px-lg py-md text-body text-text-primary border border-border"
              placeholder="you@example.com or +1234567890"
              placeholderTextColor="#8C8294"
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
          <View className="mb-lg">
            <Text className="text-caption text-text-tertiary mb-xs tracking-wide">
              PASSWORD
            </Text>
            <TextInput
              className="bg-surface-input rounded-md px-lg py-md text-body text-text-primary border border-border"
              placeholder="Min 8 characters"
              placeholderTextColor="#8C8294"
              value={password}
              onChangeText={(t) => {
                setPassword(t);
                if (error) clearError();
              }}
              secureTextEntry
            />
          </View>

          {/* Confirm Password */}
          <View className="mb-xl">
            <Text className="text-caption text-text-tertiary mb-xs tracking-wide">
              CONFIRM PASSWORD
            </Text>
            <TextInput
              className="bg-surface-input rounded-md px-lg py-md text-body text-text-primary border border-border"
              placeholder="Re-enter password"
              placeholderTextColor="#8C8294"
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              secureTextEntry
            />
          </View>

          {/* Register Button */}
          <TouchableOpacity
            className={`rounded-md py-md items-center ${isAuthenticating ? 'bg-brand-primaryDark' : 'bg-brand-primary'}`}
            onPress={handleRegister}
            disabled={isAuthenticating}
            activeOpacity={0.8}
          >
            <Text className="text-button text-text-inverse">
              {isAuthenticating ? 'Creating account…' : 'Sign Up'}
            </Text>
          </TouchableOpacity>

          {/* Login link */}
          <View className="flex-row justify-center mt-xl">
            <Text className="text-bodySmall text-text-secondary">
              Already have an account?{' '}
            </Text>
            <Link href="/(auth)/login" asChild>
              <TouchableOpacity>
                <Text className="text-bodySmall text-brand-primary font-semibold">
                  Sign in
                </Text>
              </TouchableOpacity>
            </Link>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
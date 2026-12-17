/**
 * (tabs)/edit-profile.tsx — Edit profile & change password.
 *
 * Replaces the "coming soon" rows in Settings. Reached from Settings →
 * Edit profile (registered as a hidden tab).
 *
 * Endpoints (relative to /api/v1):
 *   PATCH /users/me                 — { fullName, avatarUrl? }
 *   POST  /users/me/change-password — { currentPassword, newPassword }
 *
 * The backend revokes every refresh token after a password change, so the
 * success state offers an explicit "Sign in again" action.
 */

import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useMutation } from '@tanstack/react-query';
import { useI18n } from '@ubercole/shared';
import { apiRequest } from '../../lib/api-client';
import { useAuthStore } from '../../lib/auth';

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

interface PasswordFieldProps {
  label: string;
  placeholder: string;
  value: string;
  visible: boolean;
  onChangeText: (value: string) => void;
  onToggleVisible: () => void;
}

function PasswordField({
  label,
  placeholder,
  value,
  visible,
  onChangeText,
  onToggleVisible,
}: PasswordFieldProps) {
  return (
    <View className="mb-md">
      <Text className="text-caption text-text-tertiary mb-xs">{label}</Text>
      <View className="flex-row items-center bg-surface-input rounded-md border border-border px-lg">
        <TextInput
          className="flex-1 py-md text-body text-text-primary"
          placeholder={placeholder}
          placeholderTextColor="#8C8294"
          value={value}
          onChangeText={onChangeText}
          secureTextEntry={!visible}
          accessibilityLabel={label}
        />
        <TouchableOpacity
          onPress={onToggleVisible}
          className="p-xs"
          accessibilityRole="button"
          accessibilityLabel={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
        >
          <Ionicons name={visible ? 'eye-off-outline' : 'eye-outline'} size={18} color="#8C8294" />
        </TouchableOpacity>
      </View>
    </View>
  );
}

interface Note {
  kind: 'success' | 'error';
  text: string;
}

export default function EditProfileScreen() {
  const router = useRouter();
  const { t } = useI18n();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);

  // ── Profile form ───────────────────────────────────────────────────
  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [profileNote, setProfileNote] = useState<Note | null>(null);

  // ── Password form ──────────────────────────────────────────────────
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [passwordNote, setPasswordNote] = useState<Note | null>(null);
  const [passwordChanged, setPasswordChanged] = useState(false);

  const saveProfile = useMutation({
    mutationFn: async (name: string) => {
      const res = await apiRequest<{ user: { id: string; fullName: string } }>('/users/me', {
        method: 'PATCH',
        body: { fullName: name },
      });
      if (!res.ok) throw new Error(res.error ?? 'Could not update your profile');
      return res.data.user;
    },
    onSuccess: (updated) => {
      const current = useAuthStore.getState().user;
      if (current) {
        useAuthStore.setState({ user: { ...current, fullName: updated.fullName } });
      }
      setProfileNote({ kind: 'success', text: 'Profile updated.' });
    },
    onError: (error: Error) => setProfileNote({ kind: 'error', text: error.message }),
  });

  const changePassword = useMutation({
    mutationFn: async () => {
      const res = await apiRequest<{ message: string }>('/users/me/change-password', {
        method: 'POST',
        body: { currentPassword, newPassword },
      });
      if (!res.ok) throw new Error(res.error ?? 'Could not change your password');
      return res.data;
    },
    onSuccess: () => {
      setPasswordChanged(true);
      setPasswordNote(null);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    },
    onError: (error: Error) => setPasswordNote({ kind: 'error', text: error.message }),
  });

  const onSaveProfile = () => {
    setProfileNote(null);
    const name = fullName.trim();
    if (name.length < 2) {
      setProfileNote({ kind: 'error', text: 'Your name must be at least 2 characters.' });
      return;
    }
    if (name.length > 100) {
      setProfileNote({ kind: 'error', text: 'Your name must be 100 characters or fewer.' });
      return;
    }
    saveProfile.mutate(name);
  };

  const onChangePassword = () => {
    setPasswordNote(null);
    if (!currentPassword) {
      setPasswordNote({ kind: 'error', text: 'Enter your current password.' });
      return;
    }
    if (newPassword.length < 8) {
      setPasswordNote({ kind: 'error', text: 'The new password must be at least 8 characters.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordNote({ kind: 'error', text: 'The new passwords do not match.' });
      return;
    }
    changePassword.mutate();
  };

  const onSignInAgain = async () => {
    await logout();
    router.replace('/(auth)/login');
  };

  const name = user?.fullName ?? 'Rider';
  const contact = user?.email ?? user?.phone ?? 'Not set';

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-surface-background"
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      {/* Header */}
      <View className="flex-row items-center px-lg pt-14 pb-md bg-surface-card border-b border-border">
        <TouchableOpacity
          onPress={() => router.back()}
          className="mr-md p-xs"
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Ionicons name="arrow-back" size={24} color="#17121C" />
        </TouchableOpacity>
        <Text className="text-heading2 text-text-primary">{t('settings.editProfile')}</Text>
      </View>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ padding: 16, paddingBottom: 120 }}
        keyboardShouldPersistTaps="handled"
      >
        {/* ── Profile ─────────────────────────────────────────────── */}
        <View className="bg-surface-card rounded-xl border border-border p-lg mb-lg">
          <View className="flex-row items-center mb-lg">
            <View className="w-14 h-14 rounded-full items-center justify-center bg-brand-primary mr-md">
              <Text className="text-heading2 text-text-inverse font-bold">
                {initials(fullName.trim() || name)}
              </Text>
            </View>
            <View className="flex-1">
              <Text className="text-heading3 text-text-primary">{fullName.trim() || name}</Text>
              <Text className="text-bodySmall text-text-tertiary mt-xs">{contact}</Text>
            </View>
          </View>

          <Text className="text-caption text-text-tertiary mb-xs">FULL NAME</Text>
          <TextInput
            className="bg-surface-input rounded-md px-lg py-md text-body text-text-primary border border-border mb-md"
            placeholder="Your full name"
            placeholderTextColor="#8C8294"
            value={fullName}
            onChangeText={(value) => {
              setFullName(value);
              if (profileNote !== null) setProfileNote(null);
            }}
            maxLength={100}
            accessibilityLabel="Full name"
          />

          <View className="bg-surface-input rounded-md border border-border overflow-hidden mb-md">
            <View className="flex-row items-center px-md py-md border-b border-border">
              <Ionicons name="mail-outline" size={16} color="#675D6D" />
              <Text className="flex-1 ml-sm text-bodySmall text-text-secondary">
                {user?.email ?? 'No email on file'}
              </Text>
            </View>
            <View className="flex-row items-center px-md py-md">
              <Ionicons name="call-outline" size={16} color="#675D6D" />
              <Text className="flex-1 ml-sm text-bodySmall text-text-secondary">
                {user?.phone ?? 'No phone on file'}
              </Text>
            </View>
          </View>
          <Text className="text-caption text-text-tertiary mb-md">
            Email and phone are used to sign in and cannot be changed here. Contact support if
            they need to be updated.
          </Text>

          {profileNote !== null && (
            <Text
              className={`text-bodySmall mb-md ${
                profileNote.kind === 'success' ? 'text-status-success' : 'text-brand-danger'
              }`}
              accessibilityLiveRegion="polite"
            >
              {profileNote.text}
            </Text>
          )}

          <TouchableOpacity
            className={`rounded-md py-md items-center ${
              saveProfile.isPending ? 'bg-brand-primaryDark' : 'bg-brand-primary'
            }`}
            onPress={onSaveProfile}
            disabled={saveProfile.isPending}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Save profile changes"
            accessibilityState={{ disabled: saveProfile.isPending, busy: saveProfile.isPending }}
          >
            {saveProfile.isPending ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text className="text-button text-text-inverse">Save changes</Text>
            )}
          </TouchableOpacity>
        </View>

        {/* ── Change password ─────────────────────────────────────── */}
        <View className="bg-surface-card rounded-xl border border-border p-lg">
          <Text className="text-heading3 text-text-primary mb-md">
            {t('auth.password')}
          </Text>

          {passwordChanged ? (
            <View className="items-center py-md">
              <Ionicons name="checkmark-circle" size={40} color="#0E9F7B" />
              <Text className="text-body text-text-primary mt-sm text-center">
                Password updated
              </Text>
              <Text className="text-bodySmall text-text-tertiary mt-xs text-center">
                For your security every session was signed out. Sign in again with your new
                password.
              </Text>
              <TouchableOpacity
                className="mt-md rounded-md px-lg py-md bg-brand-primary"
                onPress={() => void onSignInAgain()}
                accessibilityRole="button"
                accessibilityLabel="Sign in again"
              >
                <Text className="text-button text-text-inverse">Sign in again</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              <PasswordField
                label="CURRENT PASSWORD"
                placeholder="Your current password"
                value={currentPassword}
                visible={showCurrent}
                onChangeText={(value) => {
                  setCurrentPassword(value);
                  if (passwordNote !== null) setPasswordNote(null);
                }}
                onToggleVisible={() => setShowCurrent((value) => !value)}
              />
              <PasswordField
                label={t('auth.newPassword')}
                placeholder="At least 8 characters"
                value={newPassword}
                visible={showNew}
                onChangeText={(value) => {
                  setNewPassword(value);
                  if (passwordNote !== null) setPasswordNote(null);
                }}
                onToggleVisible={() => setShowNew((value) => !value)}
              />
              <PasswordField
                label={t('auth.confirmPassword')}
                placeholder="Repeat the new password"
                value={confirmPassword}
                visible={showConfirm}
                onChangeText={(value) => {
                  setConfirmPassword(value);
                  if (passwordNote !== null) setPasswordNote(null);
                }}
                onToggleVisible={() => setShowConfirm((value) => !value)}
              />

              {passwordNote !== null && (
                <Text
                  className="text-bodySmall text-brand-danger mb-md"
                  accessibilityLiveRegion="polite"
                >
                  {passwordNote.text}
                </Text>
              )}

              <TouchableOpacity
                className={`rounded-md py-md items-center ${
                  changePassword.isPending ? 'bg-brand-primaryDark' : 'bg-brand-primary'
                }`}
                onPress={onChangePassword}
                disabled={changePassword.isPending}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel="Update password"
                accessibilityState={{
                  disabled: changePassword.isPending,
                  busy: changePassword.isPending,
                }}
              >
                {changePassword.isPending ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text className="text-button text-text-inverse">Update password</Text>
                )}
              </TouchableOpacity>
            </>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

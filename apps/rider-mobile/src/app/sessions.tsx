/**
 * sessions.tsx — Active sessions (devices signed in to this account).
 *
 * Reached from Settings → Active sessions. Lists the account's unrevoked,
 * unexpired refresh-token sessions and lets the rider revoke them.
 *
 * Endpoints (relative to /api/v1):
 *   GET    /auth/sessions                 — { sessions: [{ id, createdAt, expiresAt }] }
 *   DELETE /auth/sessions/:id             — revoke one session
 *   POST   /auth/sessions/revoke-others   — { refreshToken } keep this device
 *   POST   /auth/sessions/revoke-all      — emergency sign-out everywhere
 *
 * Revoking every session also revokes this device's refresh token, so after
 * "Sign out everywhere" the app clears local tokens and returns to login.
 */

import { useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest, getRefreshToken } from '../lib/api-client';
import { useAuthStore } from '../lib/auth';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';

interface Session {
  id: string;
  createdAt: string;
  expiresAt: string;
}

type RevokeAction =
  | { kind: 'one'; id: string }
  | { kind: 'others' }
  | { kind: 'all' };

function fmtDate(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function dialogCopy(action: RevokeAction | null): { title: string; message: string; confirm: string } {
  switch (action?.kind) {
    case 'one':
      return {
        title: 'Revoke this session?',
        message: 'The device using this session will be signed out and must sign in again.',
        confirm: 'Revoke',
      };
    case 'others':
      return {
        title: 'Sign out other devices?',
        message: 'Every other signed-in device will be signed out. This device stays signed in.',
        confirm: 'Sign out others',
      };
    case 'all':
      return {
        title: 'Sign out everywhere?',
        message:
          'Every device, including this one, will be signed out. You will need to sign in again.',
        confirm: 'Sign out everywhere',
      };
    default:
      return { title: '', message: '', confirm: 'Confirm' };
  }
}

export default function SessionsScreen() {
  const router = useRouter();
  const qc = useQueryClient();
  const [action, setAction] = useState<RevokeAction | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // /sessions lives outside the tab group; fall back to Settings when the
  // navigator has no history entry to pop.
  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)/settings');
  };

  const sessionsQuery = useQuery({
    queryKey: ['auth-sessions'],
    queryFn: async (): Promise<Session[]> => {
      const res = await apiRequest<{ sessions: Session[] }>('/auth/sessions');
      if (!res.ok) throw new Error(res.error ?? 'Could not load your sessions');
      return res.data.sessions ?? [];
    },
  });

  const revoke = useMutation({
    mutationFn: async (target: RevokeAction) => {
      if (target.kind === 'one') {
        const res = await apiRequest(`/auth/sessions/${target.id}`, {
          method: 'DELETE',
          body: {},
        });
        if (!res.ok) throw new Error(res.error ?? 'Could not revoke this session');
        return;
      }

      if (target.kind === 'others') {
        const refreshToken = await getRefreshToken();
        if (!refreshToken) {
          throw new Error('No stored session for this device. Please sign in again.');
        }
        const res = await apiRequest('/auth/sessions/revoke-others', {
          method: 'POST',
          body: { refreshToken },
        });
        if (!res.ok) throw new Error(res.error ?? 'Could not sign out other devices');
        return;
      }

      const res = await apiRequest('/auth/sessions/revoke-all', { method: 'POST', body: {} });
      if (!res.ok) throw new Error(res.error ?? 'Could not sign out everywhere');
    },
    onSuccess: async (_data, target) => {
      setAction(null);
      setActionError(null);
      if (target.kind === 'all') {
        // This device's refresh token was revoked too — clear local auth state.
        await useAuthStore.getState().logout();
        router.replace('/(auth)/login');
        return;
      }
      await qc.invalidateQueries({ queryKey: ['auth-sessions'] });
    },
    onError: (error: Error) => {
      setAction(null);
      setActionError(error.message);
    },
  });

  const sessions = sessionsQuery.data ?? [];
  const copy = dialogCopy(action);

  return (
    <View className="flex-1 bg-surface-background">
      {/* Header */}
      <View className="flex-row items-center px-lg pt-14 pb-md bg-surface-card border-b border-border">
        <TouchableOpacity
          onPress={goBack}
          className="mr-md p-xs"
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Ionicons name="arrow-back" size={24} color="#17121C" />
        </TouchableOpacity>
        <Text className="text-heading2 text-text-primary">Active sessions</Text>
      </View>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ padding: 16, paddingBottom: 120 }}
        refreshControl={
          <RefreshControl
            refreshing={sessionsQuery.isRefetching}
            onRefresh={() => void sessionsQuery.refetch()}
            tintColor="#FB2576"
          />
        }
      >
        <View className="bg-surface-card rounded-xl border border-border p-md mb-lg flex-row">
          <Ionicons name="shield-checkmark-outline" size={20} color="#FB2576" />
          <Text className="flex-1 ml-sm text-bodySmall text-text-secondary">
            Devices signed in with your account. Revoke anything you do not recognize.
          </Text>
        </View>

        {actionError !== null && (
          <Text className="text-bodySmall text-brand-danger mb-md" accessibilityLiveRegion="polite">
            {actionError}
          </Text>
        )}

        {sessionsQuery.isLoading ? (
          <View className="items-center py-2xl">
            <ActivityIndicator size="large" color="#FB2576" />
            <Text className="text-bodySmall text-text-tertiary mt-md">Loading sessions…</Text>
          </View>
        ) : sessionsQuery.isError ? (
          <View className="items-center bg-surface-card rounded-xl border border-border p-lg">
            <Ionicons name="cloud-offline-outline" size={36} color="#FF5A6E" />
            <Text className="text-body text-text-primary mt-sm text-center">
              Could not load your sessions
            </Text>
            <Text className="text-bodySmall text-text-tertiary mt-xs text-center">
              {sessionsQuery.error instanceof Error
                ? sessionsQuery.error.message
                : 'Check your connection and try again.'}
            </Text>
            <TouchableOpacity
              className="mt-md rounded-md px-lg py-sm bg-brand-primary"
              onPress={() => void sessionsQuery.refetch()}
              accessibilityRole="button"
              accessibilityLabel="Retry loading sessions"
            >
              <Text className="text-button text-text-inverse">Retry</Text>
            </TouchableOpacity>
          </View>
        ) : sessions.length === 0 ? (
          <View className="items-center bg-surface-card rounded-xl border border-border p-lg">
            <Ionicons name="phone-portrait-outline" size={40} color="#8C8294" />
            <Text className="text-body text-text-secondary mt-sm text-center">
              No active sessions
            </Text>
            <Text className="text-bodySmall text-text-tertiary mt-xs text-center">
              Sign in on a device to see it here.
            </Text>
          </View>
        ) : (
          sessions.map((session: Session) => (
            <View
              key={session.id}
              className="flex-row items-center bg-surface-card rounded-xl border border-border p-md mb-sm"
            >
              <View className="w-10 h-10 rounded-full items-center justify-center bg-surface-input mr-md">
                <Ionicons name="phone-portrait-outline" size={18} color="#FB2576" />
              </View>
              <View className="flex-1 pr-sm">
                <Text className="text-body text-text-primary font-semibold">Signed-in device</Text>
                <Text className="text-caption text-text-tertiary mt-xs">
                  Signed in {fmtDate(session.createdAt)}
                </Text>
                <Text className="text-caption text-text-tertiary">
                  Expires {fmtDate(session.expiresAt)}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => {
                  setActionError(null);
                  setAction({ kind: 'one', id: session.id });
                }}
                className="p-sm"
                accessibilityRole="button"
                accessibilityLabel={`Revoke session signed in ${fmtDate(session.createdAt)}`}
              >
                <Ionicons name="log-out-outline" size={20} color="#FF5A6E" />
              </TouchableOpacity>
            </View>
          ))
        )}

        {sessions.length > 0 && (
          <View className="mt-md">
            <TouchableOpacity
              className={`rounded-md py-md items-center border border-border mb-sm ${
                sessions.length < 2 ? 'opacity-50' : ''
              }`}
              onPress={() => {
                setActionError(null);
                setAction({ kind: 'others' });
              }}
              disabled={sessions.length < 2}
              accessibilityRole="button"
              accessibilityLabel="Sign out other devices"
              accessibilityState={{ disabled: sessions.length < 2 }}
            >
              <Text className="text-button text-text-primary">Sign out other devices</Text>
            </TouchableOpacity>

            <TouchableOpacity
              className="rounded-md py-md items-center border border-brand-danger"
              onPress={() => {
                setActionError(null);
                setAction({ kind: 'all' });
              }}
              accessibilityRole="button"
              accessibilityLabel="Sign out everywhere"
            >
              <Text className="text-button text-brand-danger">Sign out everywhere</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>

      <ConfirmDialog
        visible={action !== null}
        title={copy.title}
        message={copy.message}
        confirmLabel={copy.confirm}
        destructive
        pending={revoke.isPending}
        onCancel={() => setAction(null)}
        onConfirm={() => {
          if (action !== null) revoke.mutate(action);
        }}
      />
    </View>
  );
}

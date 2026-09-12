/**
 * (tabs)/demo-control.tsx — On-press button control panel.
 *
 * Each button is a real-world use case the rider can trigger with one tap.
 * Buttons call the platform-orchestrator's HTTP API (default http://localhost:8787)
 * which in turn orchestrates the driver, merchant, dispatcher, and admin
 * personas. The same actions are also exposed via curl for CLI use.
 *
 * Set EXPO_PUBLIC_ORCHESTRATOR_URL in .env to point at the orchestrator.
 */
import { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../../lib/auth';

const ORCH = process.env.EXPO_PUBLIC_ORCHESTRATOR_URL || 'http://localhost:8787';

type Action = {
  key: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  description: string;
};

const ACTIONS: Action[] = [
  { key: 'trigger-ride', label: 'Request ride (ECONOMY)', icon: 'car', color: '#0EA5E9',
    description: 'Asks for an economy ride — driver auto-accepts and walks through all phases.' },
  { key: 'trigger-ride-premium', label: 'Request ride (PREMIUM)', icon: 'car-sport', color: '#8B5CF6',
    description: 'Premium ride with wallet payment.' },
  { key: 'trigger-ride-cancel', label: 'Cancel active ride', icon: 'close-circle', color: '#EF4444',
    description: 'Cancels the current active trip (rider-side).' },
  { key: 'trigger-order', label: 'Create delivery order', icon: 'cube', color: '#10B981',
    description: 'Rider requests a delivery; merchant auto-fulfills it.' },
  { key: 'trigger-admin-stats', label: 'Admin: platform stats', icon: 'stats-chart', color: '#F59E0B',
    description: 'Admin fetches live platform stats — users, drivers, trips, payments.' },
  { key: 'trigger-dispatch', label: 'Dispatcher: list drivers', icon: 'git-network', color: '#06B6D4',
    description: 'Dispatcher queries nearby available drivers for the zone.' },
  { key: 'run-all', label: 'Run ALL use cases', icon: 'flash', color: '#DC2626',
    description: 'Triggers every action in sequence for a full platform demo.' },
  { key: 'reset', label: 'Reset platform', icon: 'refresh', color: '#64748B',
    description: 'Cancels all active trips and orders to start fresh.' },
];

export default function DemoControlScreen() {
  const user = useAuthStore((s) => s.user);
  const [busy, setBusy] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<{ action: string; result: unknown } | null>(null);

  async function call(action: string) {
    setBusy(action);
    try {
      const r = await fetch(`${ORCH}/control`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const data = await r.json();
      setLastResult({ action, result: data.result ?? data });
      if (data.result?.ok) {
        Alert.alert('OK', `${action}\n\n${JSON.stringify(data.result, null, 2).slice(0, 400)}`);
      } else {
        Alert.alert('Error', `${action}\n\n${JSON.stringify(data, null, 2).slice(0, 400)}`);
      }
    } catch (e: unknown) {
      Alert.alert('Network error', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <ScrollView style={s.container} contentContainerStyle={{ padding: 16 }}>
      <Text style={s.title}>Demo Control Panel</Text>
      <Text style={s.subtitle}>
        One-tap buttons to trigger real platform actions across all 4 personas.
        {'\n'}Signed in as <Text style={{ fontWeight: '600' }}>{user?.email ?? 'anonymous'}</Text>
        {'  '}· orchestrator: {ORCH}
      </Text>

      <View style={{ marginTop: 16 }}>
        {ACTIONS.map((a) => {
          const isBusy = busy === a.key;
          return (
            <TouchableOpacity
              key={a.key}
              style={[s.btn, { backgroundColor: a.color, opacity: isBusy ? 0.6 : 1 }]}
              disabled={isBusy}
              onPress={() => call(a.key)}
              activeOpacity={0.85}
            >
              <Ionicons name={a.icon} size={22} color="#fff" />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={s.btnLabel}>{a.label}</Text>
                <Text style={s.btnDescription}>{a.description}</Text>
              </View>
              {isBusy && <ActivityIndicator color="#fff" />}
            </TouchableOpacity>
          );
        })}
      </View>

      {lastResult && (
        <View style={s.lastBox}>
          <Text style={s.lastTitle}>Last result: {lastResult.action}</Text>
          <Text style={s.lastJson}>{JSON.stringify(lastResult.result, null, 2)}</Text>
        </View>
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0F172A' },
  title: { color: '#F8FAFC', fontSize: 24, fontWeight: '700' },
  subtitle: { color: '#94A3B8', fontSize: 13, marginTop: 6, lineHeight: 18 },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 12,
    marginBottom: 10,
  },
  btnLabel: { color: '#fff', fontSize: 15, fontWeight: '600' },
  btnDescription: { color: '#E2E8F0', fontSize: 12, marginTop: 2, opacity: 0.85 },
  lastBox: { marginTop: 20, backgroundColor: '#1E293B', padding: 12, borderRadius: 8 },
  lastTitle: { color: '#F8FAFC', fontWeight: '600', marginBottom: 6 },
  lastJson: { color: '#A5F3FC', fontFamily: 'monospace', fontSize: 11 },
});

import { useEffect, useState } from 'react';
import { View, Text, Switch, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { useDriverStore } from '../../store/driver-store';
import { io } from 'socket.io-client';

export default function DriverDashboard() {
  const { status, setStatus, currentOffer, acceptOffer, declineOffer } = useDriverStore();
  const [earnings] = useState({ today: 0, week: 0, trips: 0 });

  useEffect(() => {
    // Listen for incoming offers
    const socketUrl: string =
      (process.env.EXPO_PUBLIC_SOCKET_URL as string | undefined) || 'http://localhost:3002';
    const socket = io(socketUrl, { transports: ['websocket'] });
    socket.on('trip:offer', (data: unknown) => {
      useDriverStore.setState({ currentOffer: data as never });
    });
    return () => { socket.disconnect(); };
  }, []);

  return (
    <ScrollView style={s.container}>
      <Text style={s.title}>Driver Dashboard</Text>

      <View style={s.statusCard}>
        <Text style={s.label}>You are</Text>
        <Text style={[s.statusText, status === 'ONLINE' ? s.online : s.offline]}>{status}</Text>
        <View style={s.toggleRow}>
          <Text>Go {status === 'ONLINE' ? 'offline' : 'online'}</Text>
          <Switch
            value={status === 'ONLINE'}
            onValueChange={(v) => setStatus(v ? 'ONLINE' : 'OFFLINE')}
            disabled={status === 'BUSY'}
          />
        </View>
      </View>

      {currentOffer && (
        <View style={s.offerCard}>
          <Text style={s.offerTitle}>New Ride Request</Text>
          <Text>{currentOffer?.pickupAddress ?? 'pickup location'}</Text>
          <Text>{currentOffer?.destinationAddress ?? 'destination'}</Text>
          <View style={s.offerActions}>
            <TouchableOpacity style={[s.actionBtn, s.acceptBtn]} onPress={acceptOffer}>
              <Text style={s.actionText}>Accept</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[s.actionBtn, s.declineBtn]} onPress={declineOffer}>
              <Text style={s.actionText}>Decline</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      <View style={s.statsRow}>
        <View style={s.statCard}><Text style={s.statValue}>{earnings.today}</Text><Text style={s.statLabel}>Today</Text></View>
        <View style={s.statCard}><Text style={s.statValue}>{earnings.week}</Text><Text style={s.statLabel}>This week</Text></View>
        <View style={s.statCard}><Text style={s.statValue}>{earnings.trips}</Text><Text style={s.statLabel}>Trips</Text></View>
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, padding: 16, backgroundColor: '#f7fafc' },
  title: { fontSize: 24, fontWeight: '700', marginBottom: 16 },
  statusCard: { backgroundColor: '#fff', padding: 16, borderRadius: 12, marginBottom: 16 },
  label: { fontSize: 14, color: '#475569' },
  statusText: { fontSize: 24, fontWeight: '700', marginVertical: 8 },
  online: { color: '#10b981' },
  offline: { color: '#94a3b8' },
  toggleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 },
  offerCard: { backgroundColor: '#fef3c7', padding: 16, borderRadius: 12, marginBottom: 16, borderWidth: 2, borderColor: '#f59e0b' },
  offerTitle: { fontWeight: '700', fontSize: 16, marginBottom: 8 },
  offerActions: { flexDirection: 'row', gap: 12, marginTop: 12 },
  actionBtn: { flex: 1, height: 44, justifyContent: 'center', alignItems: 'center', borderRadius: 8 },
  acceptBtn: { backgroundColor: '#10b981' },
  declineBtn: { backgroundColor: '#ef4444' },
  actionText: { color: '#fff', fontWeight: '600' },
  statsRow: { flexDirection: 'row', gap: 8 },
  statCard: { flex: 1, backgroundColor: '#fff', padding: 12, borderRadius: 12, alignItems: 'center' },
  statValue: { fontSize: 20, fontWeight: '700' },
  statLabel: { fontSize: 12, color: '#64748b', marginTop: 4 },
});

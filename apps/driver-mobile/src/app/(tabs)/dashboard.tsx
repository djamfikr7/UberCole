/**
 * (tabs)/dashboard.tsx — Driver Dashboard
 *
 * Online/offline toggle + active trip info + complete-trip button.
 * Calls POST /api/v1/trips/:id/complete when driver completes a trip.
 */

import { useEffect, useState } from 'react';
import { View, Text, Switch, StyleSheet, TouchableOpacity, ScrollView, ActivityIndicator } from 'react-native';
import { useDriverStore } from '../../store/driver-store';
import { api } from '../../lib/api-client';

interface ActiveTrip {
  id: string;
  status: string;
  pickupAddress: string;
  destinationAddress: string;
  fareEstimate: number;
  vehicleType: string;
  paymentMethod: string;
}

interface CompleteResult {
  trip: { id: string; status: string };
  payment: {
    status: string;
    driverEarning?: number;
    note?: string;
  };
}

export default function DashboardScreen() {
  const { status, setStatus, currentOffer, acceptOffer, declineOffer } = useDriverStore();
  const isOnline = status === 'ONLINE';
  const [activeTrip, setActiveTrip] = useState<ActiveTrip | null>(null);
  const [completing, setCompleting] = useState(false);
  const [earnings, setEarnings] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  function toggleOnline() {
    void setStatus(isOnline ? 'OFFLINE' : 'ONLINE');
  }

  // Fetch active trip when online
  useEffect(() => {
    if (!isOnline) {
      setActiveTrip(null);
      return;
    }

    async function fetchActiveTrip() {
      try {
        const res = await api.get<{ trips: ActiveTrip[] }>('/api/v1/trips?status=IN_PROGRESS');
        if (res.trips.length > 0) {
          setActiveTrip(res.trips[0] ?? null);
        }
      } catch {
        // No active trip — fine
      }
    }
    fetchActiveTrip();
  }, [isOnline]);

  async function completeTrip() {
    if (activeTrip === null) return;
    setCompleting(true);
    setError(null);
    try {
      const res = await api.post<CompleteResult>(`/api/v1/trips/${activeTrip.id}/complete`);
      setEarnings(res.payment.driverEarning ?? null);
      setActiveTrip(null);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to complete trip');
    } finally {
      setCompleting(false);
    }
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Online toggle */}
      <View style={styles.onlineCard}>
        <Text style={styles.onlineLabel}>Driver Status</Text>
        <View style={styles.onlineRow}>
          <Text style={styles.onlineStatus}>{isOnline ? 'ONLINE' : 'OFFLINE'}</Text>
          <Switch value={isOnline} onValueChange={toggleOnline} />
        </View>
      </View>

      {/* Earnings banner */}
      {earnings !== null && (
        <View style={styles.earningsCard}>
          <Text style={styles.earningsTitle}>Latest Earning</Text>
          <Text style={styles.earningsAmount}>${earnings.toFixed(2)}</Text>
        </View>
      )}

      {/* Active trip */}
      {activeTrip !== null && (
        <View style={styles.tripCard}>
          <Text style={styles.tripTitle}>Active Trip</Text>
          <Text style={styles.tripStatus}>{activeTrip.status.replace(/_/g, ' ')}</Text>
          <Text style={styles.tripRow}>Pickup: {activeTrip.pickupAddress}</Text>
          <Text style={styles.tripRow}>Destination: {activeTrip.destinationAddress}</Text>
          <Text style={styles.tripRow}>Fare: ${activeTrip.fareEstimate.toFixed(2)}</Text>
          <Text style={styles.tripRow}>Vehicle: {activeTrip.vehicleType}</Text>
          <Text style={styles.tripRow}>Payment: {activeTrip.paymentMethod}</Text>

          {activeTrip.status === 'IN_PROGRESS' && (
            <TouchableOpacity style={styles.completeBtn} onPress={completeTrip} disabled={completing}>
              {completing ? <ActivityIndicator color="#fff" /> : <Text style={styles.completeBtnText}>Complete Trip</Text>}
            </TouchableOpacity>
          )}
        </View>
      )}

      {/* Ride offer (from socket) */}
      {currentOffer !== null && activeTrip === null && (
        <View style={styles.offerCard}>
          <Text style={styles.offerTitle}>New Ride Offer!</Text>
          <Text style={styles.offerRow}>Fare: ${Number(currentOffer.fare ?? 0).toFixed(2)}</Text>
          <Text style={styles.offerRow}>Distance: {(Number(currentOffer.distanceMeters ?? 0) / 1000).toFixed(1)} km</Text>
          <Text style={styles.offerRow}>Pickup: {currentOffer.pickupAddress ?? 'Nearby'}</Text>

          <View style={styles.offerButtons}>
            <TouchableOpacity style={styles.declineBtn} onPress={declineOffer}>
              <Text style={styles.declineBtnText}>Decline</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.acceptBtn} onPress={acceptOffer}>
              <Text style={styles.acceptBtnText}>Accept</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Idle state */}
      {activeTrip === null && currentOffer === null && isOnline && (
        <View style={styles.idleCard}>
          <Text style={styles.idleText}>Looking for rides…</Text>
        </View>
      )}

      {!isOnline && (
        <View style={styles.idleCard}>
          <Text style={styles.idleText}>Go online to start receiving ride offers</Text>
        </View>
      )}

      {error !== null && <Text style={styles.error}>{error}</Text>}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a' },
  content: { padding: 16 },
  onlineCard: { backgroundColor: '#1e293b', borderRadius: 12, padding: 16, marginBottom: 12 },
  onlineLabel: { color: '#94a3b8', fontSize: 12 },
  onlineRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
  onlineStatus: { color: '#f1f5f9', fontSize: 18, fontWeight: '700' },
  earningsCard: { backgroundColor: '#064e3b', borderRadius: 12, padding: 16, marginBottom: 12 },
  earningsTitle: { color: '#34d399', fontSize: 12 },
  earningsAmount: { color: '#10b981', fontSize: 28, fontWeight: 'bold', marginTop: 4 },
  tripCard: { backgroundColor: '#1e293b', borderRadius: 12, padding: 16, marginBottom: 12 },
  tripTitle: { color: '#f1f5f9', fontSize: 18, fontWeight: 'bold', marginBottom: 8 },
  tripStatus: { color: '#3b82f6', fontSize: 14, fontWeight: '600', marginBottom: 8 },
  tripRow: { color: '#cbd5e1', fontSize: 14, marginTop: 4 },
  completeBtn: { backgroundColor: '#10b981', borderRadius: 8, padding: 14, alignItems: 'center', marginTop: 16 },
  completeBtnText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  offerCard: { backgroundColor: '#1e293b', borderRadius: 12, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: '#3b82f6' },
  offerTitle: { color: '#3b82f6', fontSize: 18, fontWeight: 'bold', marginBottom: 8 },
  offerRow: { color: '#cbd5e1', fontSize: 14, marginTop: 4 },
  offerButtons: { flexDirection: 'row', gap: 12, marginTop: 16 },
  declineBtn: { flex: 1, backgroundColor: '#374151', borderRadius: 8, padding: 14, alignItems: 'center' },
  declineBtnText: { color: '#f1f5f9', fontSize: 14, fontWeight: '600' },
  acceptBtn: { flex: 1, backgroundColor: '#3b82f6', borderRadius: 8, padding: 14, alignItems: 'center' },
  acceptBtnText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  idleCard: { backgroundColor: '#1e293b', borderRadius: 12, padding: 24, alignItems: 'center' },
  idleText: { color: '#64748b', fontSize: 14 },
  error: { color: '#ef4444', fontSize: 14, marginTop: 12, textAlign: 'center' },
});

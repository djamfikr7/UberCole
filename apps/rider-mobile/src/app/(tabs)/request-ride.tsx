/**
 * (tabs)/request-ride.tsx — Request a ride.
 *
 * Calls POST /api/v1/trips to create a trip. On success, shows trip ID + fare breakdown.
 */

import { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, ActivityIndicator, StyleSheet } from 'react-native';
import { apiRequest } from '../../lib/api-client';

const VEHICLE_TYPES = ['ECONOMY', 'COMFORT', 'PREMIUM', 'XL', 'LUX', 'BIKE'] as const;
const PAYMENT_METHODS = ['CASH', 'CARD', 'WALLET'] as const;
type VehicleType = typeof VEHICLE_TYPES[number];
type PaymentMethod = typeof PAYMENT_METHODS[number];

interface FareLineItem { label: string; amount: number }

interface TripResponse {
  trip: {
    id: string;
    status: string;
    pickupAddress: string;
    destinationAddress: string;
    fareEstimate: number;
  };
  fare: {
    estimate: number;
    breakdown: FareLineItem[];
    surge: number;
    promoDiscount: number;
  };
  message: string;
}

export default function RequestRideScreen() {
  const [pickupAddress, setPickupAddress] = useState('');
  const [pickupLat, setPickupLat] = useState('40.7128');
  const [pickupLng, setPickupLng] = useState('-74.0060');
  const [destAddress, setDestAddress] = useState('');
  const [destLat, setDestLat] = useState('40.7500');
  const [destLng, setDestLng] = useState('-73.9700');
  const [vehicleType, setVehicleType] = useState<VehicleType>('ECONOMY');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('CASH');
  const [promoCode, setPromoCode] = useState('');
  const [result, setResult] = useState<TripResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function requestRide() {
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const body: Record<string, unknown> = {
        pickupLat: parseFloat(pickupLat),
        pickupLng: parseFloat(pickupLng),
        pickupAddress: pickupAddress || 'Current Location',
        destinationLat: parseFloat(destLat),
        destinationLng: parseFloat(destLng),
        destinationAddress: destAddress || 'Destination',
        vehicleType,
        paymentMethod,
      };
      if (promoCode.trim().length > 0) {
        body.promoCode = promoCode.trim();
      }

      const res = await apiRequest<TripResponse>('/api/v1/trips', {
        method: 'POST',
        body,
      });
      setResult(res.data);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to request ride');
    } finally {
      setLoading(false);
    }
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Request a Ride</Text>

      <Text style={styles.label}>Pickup Address</Text>
      <TextInput style={styles.input} value={pickupAddress} onChangeText={setPickupAddress} placeholder="Current Location" placeholderTextColor="#64748b" />

      <View style={styles.row}>
        <View style={{ flex: 1, marginRight: 4 }}>
          <Text style={styles.label}>Pickup Lat</Text>
          <TextInput style={styles.input} value={pickupLat} onChangeText={setPickupLat} keyboardType="numeric" />
        </View>
        <View style={{ flex: 1, marginLeft: 4 }}>
          <Text style={styles.label}>Pickup Lng</Text>
          <TextInput style={styles.input} value={pickupLng} onChangeText={setPickupLng} keyboardType="numeric" />
        </View>
      </View>

      <Text style={styles.label}>Destination Address</Text>
      <TextInput style={styles.input} value={destAddress} onChangeText={setDestAddress} placeholder="Where to?" placeholderTextColor="#64748b" />

      <View style={styles.row}>
        <View style={{ flex: 1, marginRight: 4 }}>
          <Text style={styles.label}>Dest Lat</Text>
          <TextInput style={styles.input} value={destLat} onChangeText={setDestLat} keyboardType="numeric" />
        </View>
        <View style={{ flex: 1, marginLeft: 4 }}>
          <Text style={styles.label}>Dest Lng</Text>
          <TextInput style={styles.input} value={destLng} onChangeText={setDestLng} keyboardType="numeric" />
        </View>
      </View>

      <Text style={styles.label}>Vehicle Type</Text>
      <View style={styles.pickerRow}>
        {VEHICLE_TYPES.map((vt) => (
          <TouchableOpacity key={vt} style={[styles.pickerBtn, vehicleType === vt && styles.pickerBtnActive]} onPress={() => setVehicleType(vt)}>
            <Text style={[styles.pickerText, vehicleType === vt && styles.pickerTextActive]}>{vt}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <Text style={styles.label}>Payment Method</Text>
      <View style={styles.pickerRow}>
        {PAYMENT_METHODS.map((pm) => (
          <TouchableOpacity key={pm} style={[styles.pickerBtn, paymentMethod === pm && styles.pickerBtnActive]} onPress={() => setPaymentMethod(pm)}>
            <Text style={[styles.pickerText, paymentMethod === pm && styles.pickerTextActive]}>{pm}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <Text style={styles.label}>Promo Code (optional)</Text>
      <TextInput style={styles.input} value={promoCode} onChangeText={setPromoCode} placeholder="SAVE10" placeholderTextColor="#64748b" autoCapitalize="characters" />

      <TouchableOpacity style={styles.button} onPress={requestRide} disabled={loading}>
        {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Request Ride</Text>}
      </TouchableOpacity>

      {error !== null && <Text style={styles.error}>{error}</Text>}

      {result !== null && (
        <View style={styles.resultCard}>
          <Text style={styles.successTitle}>Ride Requested!</Text>
          <Text style={styles.tripId}>Trip ID: {result.trip.id}</Text>
          <Text style={styles.statusText}>Status: {result.trip.status}</Text>
          <Text style={styles.fareTotal}>${result.fare.estimate.toFixed(2)}</Text>
          {result.fare.surge > 1.0 && <Text style={styles.surgeBadge}>Surge {result.fare.surge.toFixed(1)}x</Text>}
          {result.fare.promoDiscount > 0 && <Text style={styles.promoBadge}>Promo saved ${result.fare.promoDiscount.toFixed(2)}</Text>}

          <Text style={styles.breakdownTitle}>Fare Breakdown</Text>
          {result.fare.breakdown.map((item, i) => (
            <View key={i} style={styles.breakdownRow}>
              <Text style={styles.breakdownLabel}>{item.label}</Text>
              <Text style={styles.breakdownAmount}>${item.amount.toFixed(2)}</Text>
            </View>
          ))}
          <Text style={styles.hint}>{result.message}</Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a' },
  content: { padding: 16 },
  title: { fontSize: 24, fontWeight: 'bold', color: '#f1f5f9', marginBottom: 16 },
  label: { fontSize: 12, color: '#94a3b8', marginBottom: 4, marginTop: 8 },
  row: { flexDirection: 'row' },
  input: { backgroundColor: '#1e293b', color: '#f1f5f9', borderRadius: 8, padding: 12, fontSize: 14, marginBottom: 4 },
  pickerRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  pickerBtn: { backgroundColor: '#1e293b', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8 },
  pickerBtnActive: { backgroundColor: '#3b82f6' },
  pickerText: { color: '#94a3b8', fontSize: 12, fontWeight: '600' },
  pickerTextActive: { color: '#fff' },
  button: { backgroundColor: '#3b82f6', borderRadius: 12, padding: 16, alignItems: 'center', marginTop: 8 },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  error: { color: '#ef4444', fontSize: 14, marginTop: 12, textAlign: 'center' },
  resultCard: { backgroundColor: '#1e293b', borderRadius: 12, padding: 16, marginTop: 16 },
  successTitle: { fontSize: 20, fontWeight: 'bold', color: '#10b981', marginBottom: 8 },
  tripId: { color: '#94a3b8', fontSize: 13, fontFamily: 'monospace' },
  statusText: { color: '#cbd5e1', fontSize: 14, marginTop: 4 },
  fareTotal: { fontSize: 28, fontWeight: 'bold', color: '#10b981', marginTop: 8 },
  surgeBadge: { color: '#f59e0b', fontSize: 14, fontWeight: '600' },
  promoBadge: { color: '#8b5cf6', fontSize: 14, fontWeight: '600' },
  breakdownTitle: { color: '#cbd5e1', fontSize: 14, fontWeight: '600', marginTop: 16, marginBottom: 8 },
  breakdownRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  breakdownLabel: { color: '#94a3b8', fontSize: 13 },
  breakdownAmount: { color: '#e2e8f0', fontSize: 13, fontWeight: '500' },
  hint: { color: '#64748b', fontSize: 12, marginTop: 12 },
});

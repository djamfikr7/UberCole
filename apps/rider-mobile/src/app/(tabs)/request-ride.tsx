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

interface GeocodeHit {
  geometry: { type: string; coordinates: [number, number] };
  properties: { name: string; city?: string; country?: string };
}

interface GeocodeResponse {
  query: string;
  hits: GeocodeHit[];
}

export default function RequestRideScreen() {
  const [pickupAddress, setPickupAddress] = useState('');
  const [destAddress, setDestAddress] = useState('');
  const [vehicleType, setVehicleType] = useState<VehicleType>('ECONOMY');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('CASH');
  const [promoCode, setPromoCode] = useState('');
  const [result, setResult] = useState<TripResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [geocoding, setGeocoding] = useState(false);

  /**
   * Geocode an address string to lat/lng via Photon.
   * Returns the first hit's coordinates, or null if no hits.
   */
  async function geocodeAddress(address: string): Promise<{ lat: number; lng: number; displayName: string } | null> {
    const res = await apiRequest<GeocodeResponse>(
      `/api/v1/maps/geocode?q=${encodeURIComponent(address)}&limit=1`,
      { method: 'GET' },
    );
    const hits = res.data.hits;
    if (hits === undefined || hits.length === 0) return null;
    const hit = hits[0];
    if (hit === undefined) return null;
    const [lng, lat] = hit.geometry.coordinates;
    const parts = [hit.properties.name, hit.properties.city, hit.properties.country].filter(Boolean);
    return { lat, lng, displayName: parts.join(', ') };
  }

  async function requestRide() {
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      let pickupLat = 40.7128;
      let pickupLng = -74.0060;
      let destLat = 40.7500;
      let destLng = -73.9700;
      let pickupName = pickupAddress.trim() || 'Current Location';
      let destName = destAddress.trim() || 'Destination';

      // Geocode both addresses if provided (non-numeric)
      if (pickupAddress.trim().length > 0 && isNaN(parseFloat(pickupAddress))) {
        setGeocoding(true);
        const pickup = await geocodeAddress(pickupAddress.trim());
        setGeocoding(false);
        if (pickup === null) {
          setError('Could not find pickup address. Try a more specific address.');
          return;
        }
        pickupLat = pickup.lat;
        pickupLng = pickup.lng;
        pickupName = pickup.displayName;
      }

      if (destAddress.trim().length > 0 && isNaN(parseFloat(destAddress))) {
        setGeocoding(true);
        const dest = await geocodeAddress(destAddress.trim());
        setGeocoding(false);
        if (dest === null) {
          setError('Could not find destination address. Try a more specific address.');
          return;
        }
        destLat = dest.lat;
        destLng = dest.lng;
        destName = dest.displayName;
      }

      const body: Record<string, unknown> = {
        pickupLat,
        pickupLng,
        pickupAddress: pickupName,
        destinationLat: destLat,
        destinationLng: destLng,
        destinationAddress: destName,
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
      setGeocoding(false);
    }
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Request a Ride</Text>

      <Text style={styles.label}>Pickup Address</Text>
      <TextInput style={styles.input} value={pickupAddress} onChangeText={setPickupAddress} placeholder="Enter pickup address (e.g. 123 Main St, Algiers)" placeholderTextColor="#64748b" />

      <Text style={styles.label}>Destination Address</Text>
      <TextInput style={styles.input} value={destAddress} onChangeText={setDestAddress} placeholder="Where to? (e.g. Algiers Airport)" placeholderTextColor="#64748b" />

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
        {loading ? (
          <ActivityIndicator color="#fff" />
        ) : geocoding ? (
          <Text style={styles.buttonText}>Finding addresses…</Text>
        ) : (
          <Text style={styles.buttonText}>Request Ride</Text>
        )}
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

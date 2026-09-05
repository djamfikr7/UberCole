/**
 * (tabs)/fare-estimate.tsx — Get a fare estimate before requesting a ride.
 *
 * Calls POST /api/v1/pricing/estimate with pickup + destination coords + vehicle type.
 * Displays the full fare breakdown (base, distance, time, booking fee, surge).
 */

import { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, ActivityIndicator, StyleSheet } from 'react-native';
import { formatCurrency, useI18n } from '@ubercole/shared';
import { apiRequest } from '../../lib/api-client';

interface FareLineItem {
  label: string;
  amount: number;
}

interface FareEstimateResult {
  fareEstimate: number;
  breakdown: FareLineItem[];
  surgeMultiplier: number;
  distanceMeters: number;
  estimatedDurationSec: number;
  baseFare: number;
  bookingFee: number;
  minFare: number;
  currency: string;
}

const VEHICLE_TYPES = ['ECONOMY', 'COMFORT', 'PREMIUM', 'XL', 'LUX', 'BIKE'] as const;
type VehicleType = typeof VEHICLE_TYPES[number];

export default function FareEstimateScreen() {
  const { t, locale } = useI18n();
  const [pickupLat, setPickupLat] = useState('36.7538');
  const [pickupLng, setPickupLng] = useState('3.0588');
  const [destLat, setDestLat] = useState('36.7739');
  const [destLng, setDestLng] = useState('3.0886');
  const [vehicleType, setVehicleType] = useState<VehicleType>('ECONOMY');
  const [result, setResult] = useState<FareEstimateResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function getEstimate() {
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await apiRequest<FareEstimateResult>('/pricing/estimate', {
        method: 'POST',
        body: {
          pickupLat: parseFloat(pickupLat),
          pickupLng: parseFloat(pickupLng),
          destinationLat: parseFloat(destLat),
          destinationLng: parseFloat(destLng),
          vehicleType,
        },
      });
      setResult(res.data);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to get estimate');
    } finally {
      setLoading(false);
    }
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>{t('ride.breakdown')}</Text>

      <Text style={styles.label}>{t('ride.pickupLat')}</Text>
      <TextInput style={styles.input} value={pickupLat} onChangeText={setPickupLat} keyboardType="numeric" />

      <Text style={styles.label}>{t('ride.pickupLng')}</Text>
      <TextInput style={styles.input} value={pickupLng} onChangeText={setPickupLng} keyboardType="numeric" />

      <Text style={styles.label}>{t('ride.destLat')}</Text>
      <TextInput style={styles.input} value={destLat} onChangeText={setDestLat} keyboardType="numeric" />

      <Text style={styles.label}>{t('ride.destLng')}</Text>
      <TextInput style={styles.input} value={destLng} onChangeText={setDestLng} keyboardType="numeric" />

      <Text style={styles.label}>{t('ride.vehicleType')}</Text>
      <View style={styles.pickerRow}>
        {VEHICLE_TYPES.map((vt) => (
          <TouchableOpacity
            key={vt}
            style={[styles.pickerBtn, vehicleType === vt && styles.pickerBtnActive]}
            onPress={() => setVehicleType(vt)}
          >
            <Text style={[styles.pickerText, vehicleType === vt && styles.pickerTextActive]}>{vt}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <TouchableOpacity style={styles.button} onPress={getEstimate} disabled={loading}>
        {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>{t('ride.getEstimate')}</Text>}
      </TouchableOpacity>

      {error !== null && <Text style={styles.error}>{error}</Text>}

      {result !== null && (
        <View style={styles.resultCard}>
          <Text style={styles.fareTotal}>
            ${result.fareEstimate.toFixed(2)} {result.currency}
          </Text>
          {result.surgeMultiplier > 1.0 && (
            <Text style={styles.surgeBadge}>Surge {result.surgeMultiplier.toFixed(1)}x</Text>
          )}
          <Text style={styles.meta}>
            {(result.distanceMeters / 1000).toFixed(2)} km · ~{Math.round(result.estimatedDurationSec / 60)} min
          </Text>

          <Text style={styles.breakdownTitle}>{t('ride.breakdown')}</Text>
          {result.breakdown.map((item, i) => (
            <View key={i} style={styles.breakdownRow}>
              <Text style={styles.breakdownLabel}>{item.label}</Text>
              <Text style={styles.breakdownAmount}>{formatCurrency(item.amount, locale)}</Text>
            </View>
          ))}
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
  pickerRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  pickerBtn: { backgroundColor: '#1e293b', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8 },
  pickerBtnActive: { backgroundColor: '#3b82f6' },
  pickerText: { color: '#94a3b8', fontSize: 12, fontWeight: '600' },
  pickerTextActive: { color: '#fff' },
  button: { backgroundColor: '#3b82f6', borderRadius: 12, padding: 16, alignItems: 'center', marginTop: 8 },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  error: { color: '#ef4444', fontSize: 14, marginTop: 12, textAlign: 'center' },
  resultCard: { backgroundColor: '#1e293b', borderRadius: 12, padding: 16, marginTop: 16 },
  fareTotal: { fontSize: 32, fontWeight: 'bold', color: '#10b981' },
  surgeBadge: { color: '#f59e0b', fontSize: 14, fontWeight: '600', marginTop: 4 },
  meta: { color: '#94a3b8', fontSize: 14, marginTop: 4 },
  breakdownTitle: { color: '#cbd5e1', fontSize: 14, fontWeight: '600', marginTop: 16, marginBottom: 8 },
  breakdownRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  breakdownLabel: { color: '#94a3b8', fontSize: 13 },
  breakdownAmount: { color: '#e2e8f0', fontSize: 13, fontWeight: '500' },
});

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
import { locationUnavailableMessage, useCurrentLocation } from '../../lib/use-current-location';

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
  const { coords: riderCoords, status: locationStatus } = useCurrentLocation();
  const locMessage = locationUnavailableMessage(locationStatus);
  const [pickupLat, setPickupLat] = useState('');
  const [pickupLng, setPickupLng] = useState('');
  const [destLat, setDestLat] = useState('');
  const [destLng, setDestLng] = useState('');
  const [vehicleType, setVehicleType] = useState<VehicleType>('ECONOMY');
  const [result, setResult] = useState<FareEstimateResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function getEstimate() {
    if (!riderCoords) {
      setError(locMessage ?? 'Position introuvable — vérifiez votre GPS.');
      return;
    }
    const fromLat = pickupLat.trim() ? parseFloat(pickupLat) : riderCoords.latitude;
    const fromLng = pickupLng.trim() ? parseFloat(pickupLng) : riderCoords.longitude;
    const toLat = parseFloat(destLat);
    const toLng = parseFloat(destLng);
    if (![fromLat, fromLng, toLat, toLng].every((n) => Number.isFinite(n))) {
      setError('Enter valid pickup and destination coordinates.');
      return;
    }
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await apiRequest<FareEstimateResult>('/pricing/estimate', {
        method: 'POST',
        body: {
          pickupLat: fromLat,
          pickupLng: fromLng,
          destinationLat: toLat,
          destinationLng: toLng,
          vehicleType,
        },
      });
      if (!res.ok) {
        setError(res.error ?? 'Failed to get estimate');
        return;
      }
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

      {locMessage ? <Text style={styles.error}>{locMessage}</Text> : null}

      <Text style={styles.label}>{t('ride.pickupLat')}</Text>
      <TextInput
        style={styles.input}
        value={pickupLat}
        onChangeText={setPickupLat}
        keyboardType="numeric"
        placeholder={riderCoords ? String(riderCoords.latitude) : 'GPS unavailable'}
        placeholderTextColor="#8C8294"
      />

      <Text style={styles.label}>{t('ride.pickupLng')}</Text>
      <TextInput
        style={styles.input}
        value={pickupLng}
        onChangeText={setPickupLng}
        keyboardType="numeric"
        placeholder={riderCoords ? String(riderCoords.longitude) : 'GPS unavailable'}
        placeholderTextColor="#8C8294"
      />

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

      <TouchableOpacity style={styles.button} onPress={getEstimate} disabled={loading || !riderCoords}>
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
  container: { flex: 1, backgroundColor: '#17121C' },
  content: { padding: 16 },
  title: { fontSize: 24, fontWeight: 'bold', color: '#F1EBE7', marginBottom: 16 },
  label: { fontSize: 12, color: '#8C8294', marginBottom: 4, marginTop: 8 },
  input: { backgroundColor: '#15101D', color: '#F1EBE7', borderRadius: 8, padding: 12, fontSize: 14, marginBottom: 4 },
  pickerRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  pickerBtn: { backgroundColor: '#15101D', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8 },
  pickerBtnActive: { backgroundColor: '#3b82f6' },
  pickerText: { color: '#8C8294', fontSize: 12, fontWeight: '600' },
  pickerTextActive: { color: '#fff' },
  button: { backgroundColor: '#3b82f6', borderRadius: 12, padding: 16, alignItems: 'center', marginTop: 8 },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  error: { color: '#FF5A6E', fontSize: 14, marginTop: 12, textAlign: 'center' },
  resultCard: { backgroundColor: '#15101D', borderRadius: 12, padding: 16, marginTop: 16 },
  fareTotal: { fontSize: 32, fontWeight: 'bold', color: '#0E9F7B' },
  surgeBadge: { color: '#FFB020', fontSize: 14, fontWeight: '600', marginTop: 4 },
  meta: { color: '#8C8294', fontSize: 14, marginTop: 4 },
  breakdownTitle: { color: '#C9BFC9', fontSize: 14, fontWeight: '600', marginTop: 16, marginBottom: 8 },
  breakdownRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  breakdownLabel: { color: '#8C8294', fontSize: 13 },
  breakdownAmount: { color: '#E2D8DD', fontSize: 13, fontWeight: '500' },
});

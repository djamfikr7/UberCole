/**
 * (tabs)/vehicle.tsx — D-021 Vehicle Management (D3 Panel 4)
 *
 * Current vehicle details with verification badges, document statuses
 * (verified / pending / expired), and an add-vehicle form.
 *
 * Endpoints:
 *   GET  /api/v1/drivers/me          — { driver: { activeVehicle, documents } }
 *   POST /api/v1/drivers/me/vehicles — register a vehicle
 */

import { useCallback, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, ActivityIndicator } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useI18n } from '@ubercole/shared';
import { api } from '../../lib/api-client';

interface Vehicle {
  id: string;
  make: string;
  model: string;
  year: number;
  color: string;
  plateNumber: string;
  type: string;
  status?: string;
}

interface DriverDoc {
  id: string;
  type: string;
  status: string;
  expiryDate: string | null;
}

interface DriverMe {
  driver: {
    activeVehicle?: Vehicle | null;
    vehicles?: Vehicle[];
    documents?: DriverDoc[];
  };
}

const DOC_LABEL: Record<string, string> = {
  DRIVERS_LICENSE: "Driver's license",
  VEHICLE_INSURANCE: 'Insurance',
  VEHICLE_REGISTRATION: 'Registration',
  PROFILE_PHOTO: 'Profile photo',
  VEHICLE_PHOTO: 'Vehicle photo',
};

const VEHICLE_TYPES = ['ECONOMY', 'COMFORT', 'PREMIUM', 'XL', 'LUX', 'BIKE'];

function docTone(status: string): { label: string; cls: string; bg: string } {
  if (status === 'APPROVED') return { label: 'Verified', cls: 'text-status-success', bg: 'bg-status-success/15' };
  if (status === 'PENDING') return { label: 'Pending review', cls: 'text-status-warning', bg: 'bg-status-warning/15' };
  return { label: status === 'EXPIRED' ? 'Expired' : 'Rejected', cls: 'text-status-error', bg: 'bg-status-error/15' };
}

export default function VehicleScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const [vehicle, setVehicle] = useState<Vehicle | null>(null);
  const [documents, setDocuments] = useState<DriverDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Form state
  const [make, setMake] = useState('');
  const [model, setModel] = useState('');
  const [year, setYear] = useState('');
  const [plate, setPlate] = useState('');
  const [color, setColor] = useState('');
  const [type, setType] = useState('ECONOMY');

  const fetchData = useCallback(async () => {
    try {
      const res = await api.get<DriverMe>('/api/v1/drivers/me');
      const driver = res.driver;
      setVehicle(driver.activeVehicle ?? driver.vehicles?.[0] ?? null);
      setDocuments(driver.documents ?? []);
    } catch {
      /* empty */
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { void fetchData(); }, [fetchData]));

  async function saveVehicle() {
    const yearNum = parseInt(year, 10);
    if (make.trim().length < 2 || model.trim().length < 1 || plate.trim().length < 3 || color.trim().length < 2) {
      setError('Please fill in make, model, plate and color');
      return;
    }
    if (isNaN(yearNum) || yearNum < 1990) {
      setError('Enter a valid year (1990 or newer)');
      return;
    }
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await api.post('/api/v1/drivers/me/vehicles', {
        make: make.trim(),
        model: model.trim(),
        year: yearNum,
        plateNumber: plate.trim(),
        color: color.trim(),
        type,
      });
      setNotice('Vehicle registered successfully');
      setShowForm(false);
      setMake(''); setModel(''); setYear(''); setPlate(''); setColor('');
      await fetchData();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save vehicle');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-surface-background">
        <ActivityIndicator size="large" color="#0E9F7B" />
      </View>
    );
  }

  return (
    <ScrollView className="flex-1 bg-surface-background" contentContainerStyle={{ padding: 16, paddingTop: 56, paddingBottom: 40 }}>
      <Text className="text-heading1 text-text-primary mb-xs">Vehicle</Text>
      <Text className="text-bodySmall text-text-tertiary mb-lg">Current vehicle details &amp; registration</Text>

      {/* Current vehicle */}
      {vehicle !== null ? (
        <View className="bg-surface-card rounded-xl p-lg mb-lg border border-border">
          <View className="flex-row items-center justify-between mb-md">
            <View className="flex-row items-center">
              <View className="w-11 h-11 rounded-lg bg-brand-secondary/15 items-center justify-center mr-md">
                <Ionicons name="car" size={22} color="#0E9F7B" />
              </View>
              <View>
                <Text className="text-heading3 text-text-primary">
                  {vehicle.make} {vehicle.model}
                </Text>
                <Text className="text-caption text-text-tertiary">
                  {vehicle.year} · {vehicle.color} · {vehicle.type}
                </Text>
              </View>
            </View>
            <View className="bg-status-success/15 rounded-full px-md py-xs">
              <Text className="text-caption text-status-success">{vehicle.status ?? 'ACTIVE'}</Text>
            </View>
          </View>
          <View className="bg-surface-input rounded-lg px-md py-sm">
            <Text className="text-caption text-text-tertiary">{t('driver.plate')}</Text>
            <Text className="text-body text-text-primary">{vehicle.plateNumber}</Text>
          </View>
        </View>
      ) : (
        <View className="bg-surface-card rounded-xl p-xl mb-lg border border-border items-center">
          <Ionicons name="car-outline" size={36} color="#C9BFC9" />
          <Text className="text-body text-text-tertiary mt-sm mb-md">{t('driver.noVehicle')}</Text>
          <TouchableOpacity className="bg-brand-secondary rounded-lg px-lg py-sm" onPress={() => setShowForm(true)}>
            <Text className="text-button text-text-inverse">{t('driver.addVehicle')}</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* {t('driver.verification')} documents */}
      <View className="flex-row items-center justify-between mb-md">
        <Text className="text-heading3 text-text-primary">{t('driver.verification')}</Text>
        <TouchableOpacity
          onPress={() => router.push('/(tabs)/documents')}
          accessibilityRole="button"
          accessibilityLabel="Manage verification documents"
          hitSlop={8}
        >
          <Text className="text-button text-brand-secondary">Manage</Text>
        </TouchableOpacity>
      </View>
      {documents.length === 0 ? (
        <Text className="text-bodySmall text-text-tertiary mb-lg">{t('driver.noDocs')}</Text>
      ) : (
        <View className="mb-lg">
          {documents.map((doc) => {
            const tone = docTone(doc.status);
            return (
              <View key={doc.id} className="bg-surface-card rounded-lg p-md mb-sm border border-border flex-row items-center justify-between">
                <View className="flex-row items-center flex-1">
                  <Ionicons name="document-text-outline" size={18} color="#8C8294" />
                  <View className="ml-md">
                    <Text className="text-bodySmall text-text-primary">{DOC_LABEL[doc.type] ?? doc.type}</Text>
                    {doc.expiryDate != null && (
                      <Text className="text-caption text-text-tertiary">Expires {new Date(doc.expiryDate).toLocaleDateString()}</Text>
                    )}
                  </View>
                </View>
                <View className={`${tone.bg} rounded-full px-md py-xs`}>
                  <Text className={`text-caption ${tone.cls}`}>{tone.label}</Text>
                </View>
              </View>
            );
          })}
        </View>
      )}

      {/* Add / edit form */}
      {vehicle !== null && !showForm && (
        <TouchableOpacity className="bg-surface-card rounded-lg py-md items-center border border-border mb-lg" onPress={() => setShowForm(true)}>
          <Text className="text-button text-brand-secondary">Add another vehicle</Text>
        </TouchableOpacity>
      )}

      {showForm && (
        <View className="bg-surface-card rounded-xl p-lg border border-border mb-lg">
          <Text className="text-heading3 text-text-primary mb-md">Add vehicle</Text>
          <Field label="Make" value={make} onChange={setMake} placeholder="Toyota" />
          <Field label="Model" value={model} onChange={setModel} placeholder="Corolla" />
          <Field label="Year" value={year} onChange={setYear} placeholder="2020" numeric />
          <Field label="Plate" value={plate} onChange={setPlate} placeholder="ABC-1234" />
          <Field label="Color" value={color} onChange={setColor} placeholder="White" />

          <Text className="text-caption text-text-secondary mb-xs mt-sm">{t('driver.category')}</Text>
          <View className="flex-row flex-wrap mb-md">
            {VEHICLE_TYPES.map((t) => (
              <TouchableOpacity
                key={t}
                className={`px-md py-sm rounded-full mr-sm mb-sm border ${type === t ? 'bg-brand-secondary border-brand-secondary' : 'bg-surface-input border-border'}`}
                onPress={() => setType(t)}
              >
                <Text className={`text-caption ${type === t ? 'text-text-inverse' : 'text-text-secondary'}`}>{t}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {error !== null && <Text className="text-bodySmall text-status-error mb-md">{error}</Text>}

          <TouchableOpacity className="bg-brand-secondary rounded-lg py-md items-center" onPress={saveVehicle} disabled={saving}>
            {saving ? <ActivityIndicator color="#fff" /> : <Text className="text-button text-text-inverse">{t('driver.updateVehicle')}</Text>}
          </TouchableOpacity>
        </View>
      )}

      {notice !== null && <Text className="text-bodySmall text-status-success text-center">{notice}</Text>}
    </ScrollView>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  numeric,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  numeric?: boolean;
}) {
  return (
    <View className="mb-md">
      <Text className="text-caption text-text-secondary mb-xs">{label}</Text>
      <TextInput
        className="bg-surface-input rounded-lg px-md py-md text-body text-text-primary"
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor="#8C8294"
        keyboardType={numeric ? 'numeric' : 'default'}
      />
    </View>
  );
}

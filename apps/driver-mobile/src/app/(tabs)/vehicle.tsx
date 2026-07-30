/**
 * (tabs)/vehicle.tsx — D-021 Vehicle Management
 * 
 * Current vehicle card, document status badges, add/edit form.
 * States: no-vehicle, expiring-docs-alert.
 */

import { useEffect, useState, useCallback } from 'react';
import { View, Text, TouchableOpacity, ScrollView, ActivityIndicator, Alert } from 'react-native';
import { api } from '../../lib/api-client';

interface Vehicle {
  id: string;
  make: string;
  model: string;
  year: number;
  color: string;
  plateNumber: string;
  type: string;
  status: string;
}

interface Document {
  id: string;
  type: string;
  status: string;
  expiryDate: string | null;
}

export default function VehicleScreen() {
  const [vehicle, setVehicle] = useState<Vehicle | null>(null);
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    try {
      const [vRes, dRes] = await Promise.all([
        api.get('/drivers/me/vehicle'),
        api.get('/verification/my-documents'),
      ]);
      setVehicle(vRes.vehicle || null);
      setDocuments(dRes.documents || []);
    } catch { /* empty */ } finally { setLoading(false); }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const docStatusColor: Record<string, string> = {
    APPROVED: 'text-status-success', PENDING: 'text-status-warning',
    REJECTED: 'text-status-error', EXPIRED: 'text-status-error',
  };

  if (loading) {
    return <View className="flex-1 items-center justify-center bg-surface-background"><ActivityIndicator size="large" color="#0EA5E9" /></View>;
  }

  return (
    <ScrollView className="flex-1 bg-surface-background px-lg pt-14">
      <Text className="text-heading2 text-text-primary mb-lg">Vehicle & Documents</Text>

      {/* Vehicle card */}
      {vehicle ? (
        <View className="bg-surface-card rounded-xl p-lg border border-border mb-lg">
          <View className="flex-row justify-between items-center mb-md">
            <Text className="text-heading3 text-text-primary">
              {vehicle.make} {vehicle.model} ({vehicle.year})
            </Text>
            <View className={`px-sm py-xs rounded-full ${vehicle.status === 'ACTIVE' ? 'bg-status-success/20' : 'bg-border'}`}>
              <Text className={`text-caption ${vehicle.status === 'ACTIVE' ? 'text-status-success' : 'text-text-tertiary'}`}>
                {vehicle.status}
              </Text>
            </View>
          </View>
          <Text className="text-body text-text-secondary">Color: {vehicle.color}</Text>
          <Text className="text-body text-text-secondary">Plate: {vehicle.plateNumber}</Text>
          <Text className="text-body text-text-secondary">Type: {vehicle.type}</Text>
        </View>
      ) : (
        <View className="bg-surface-card rounded-xl p-lg border border-border mb-lg items-center">
          <Text className="text-body text-text-tertiary mb-md">No vehicle registered</Text>
          <TouchableOpacity className="bg-brand-primary rounded-md px-lg py-sm">
            <Text className="text-button text-text-inverse">Add Vehicle</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Documents */}
      <Text className="text-heading3 text-text-primary mb-sm">Verification Documents</Text>
      {documents.length === 0 ? (
        <Text className="text-body text-text-tertiary mb-lg">No documents uploaded yet</Text>
      ) : (
        documents.map(doc => (
          <View key={doc.id} className="bg-surface-card rounded-lg p-md mb-xs border border-border flex-row justify-between items-center">
            <View>
              <Text className="text-body text-text-primary">{doc.type.replace(/_/g, ' ')}</Text>
              {doc.expiryDate && (
                <Text className="text-caption text-text-tertiary">Expires: {new Date(doc.expiryDate).toLocaleDateString()}</Text>
              )}
            </View>
            <Text className={`text-bodySmall font-semibold ${docStatusColor[doc.status] || 'text-text-secondary'}`}>
              {doc.status}
            </Text>
          </View>
        ))
      )}

      {/* Upload CTA */}
      <TouchableOpacity
        className="bg-surface-elevated rounded-lg py-md items-center border border-border mt-md mb-20"
        onPress={() => Alert.alert('Upload', 'Document upload via camera/gallery coming soon')}
      >
        <Text className="text-button text-brand-primary">Upload Document</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

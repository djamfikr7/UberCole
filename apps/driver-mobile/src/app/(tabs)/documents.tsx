/**
 * (tabs)/documents.tsx — Driver documents & verification.
 *
 * Shows the driver's KYC documents with review status, the overall
 * verification state and account standing, and lets the driver (re)submit a
 * document image with an optional expiry date.
 *
 * Endpoints:
 *   GET  /api/v1/verification/my-documents → { documents, verificationComplete }
 *   GET  /api/v1/drivers/me/performance    → { performance }
 *   POST /api/v1/verification/upload       → multipart (file, type, expiryDate?)
 *
 * F-04: the picked image bytes are uploaded as multipart/form-data and stored
 * on the server; admins review them via authenticated /verification/files/:key.
 */

import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useTheme } from '@ubercole/ui';
import { api } from '../../lib/api-client';
import { aurora, type AuroraPalette } from '../../lib/aurora';

interface DriverDocument {
  id: string;
  type: string;
  status: string;
  fileUrl: string;
  expiryDate: string | null;
  rejectionReason?: string | null;
  reviewedAt?: string | null;
  createdAt?: string;
}

interface MyDocumentsResponse {
  documents: DriverDocument[];
  verificationComplete: boolean;
}

interface DriverPerformance {
  ratingAvg: number;
  totalTrips: number;
  completedTrips30d: number;
  cancelledTrips30d: number;
  cancellationRate: number;
  acceptanceRate: number;
  complaintCount: number;
  activeSuspension: { type: string; reason: string } | null;
}

const DOC_LABEL: Record<string, string> = {
  DRIVERS_LICENSE: "Driver's licence",
  VEHICLE_INSURANCE: 'Insurance',
  VEHICLE_REGISTRATION: 'Registration',
  PROFILE_PHOTO: 'Profile photo',
  VEHICLE_PHOTO: 'Vehicle photo',
  INTERCITY_PERMIT: 'Intercity permit',
};

const UPLOAD_TYPES = [
  'DRIVERS_LICENSE',
  'VEHICLE_INSURANCE',
  'VEHICLE_REGISTRATION',
  'PROFILE_PHOTO',
  'VEHICLE_PHOTO',
  'INTERCITY_PERMIT',
] as const;

type UploadType = (typeof UPLOAD_TYPES)[number];

const UPLOAD_LABEL: Record<UploadType, string> = {
  DRIVERS_LICENSE: 'Licence',
  VEHICLE_INSURANCE: 'Insurance',
  VEHICLE_REGISTRATION: 'Registration',
  PROFILE_PHOTO: 'Profile photo',
  VEHICLE_PHOTO: 'Vehicle photo',
  INTERCITY_PERMIT: 'Intercity permit',
};

type ToneColorKey = keyof AuroraPalette;

interface Tone {
  label: string;
  text: string;
  bg: string;
  icon: keyof typeof Ionicons.glyphMap;
  colorKey: ToneColorKey;
}

function statusTone(status: string): Tone {
  switch (status) {
    case 'APPROVED':
      return { label: 'Approved', text: 'text-status-success', bg: 'bg-status-success/15', icon: 'checkmark-circle', colorKey: 'mint' };
    case 'PENDING':
      return { label: 'Pending review', text: 'text-status-warning', bg: 'bg-status-warning/15', icon: 'time', colorKey: 'warning' };
    case 'UNDER_REVIEW':
      return { label: 'Under review', text: 'text-status-info', bg: 'bg-status-info/15', icon: 'eye', colorKey: 'info' };
    case 'EXPIRED':
      return { label: 'Expired', text: 'text-status-error', bg: 'bg-status-error/15', icon: 'alert-circle', colorKey: 'danger' };
    case 'REJECTED':
      return { label: 'Rejected', text: 'text-status-error', bg: 'bg-status-error/15', icon: 'close-circle', colorKey: 'danger' };
    default:
      return { label: status, text: 'text-text-secondary', bg: 'bg-surface-input', icon: 'document-text-outline', colorKey: 'muted' };
  }
}

function formatDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : date.toLocaleDateString();
}

export default function DocumentsScreen() {
  const { isDark } = useTheme();
  const c = aurora(isDark);

  const [documents, setDocuments] = useState<DriverDocument[]>([]);
  const [verificationComplete, setVerificationComplete] = useState(false);
  const [performance, setPerformance] = useState<DriverPerformance | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [uploadType, setUploadType] = useState<UploadType>('DRIVERS_LICENSE');
  const [asset, setAsset] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [expiry, setExpiry] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const [docsRes, perfRes] = await Promise.allSettled([
        api.get<MyDocumentsResponse>('/api/v1/verification/my-documents'),
        api.get<{ performance: DriverPerformance }>('/api/v1/drivers/me/performance'),
      ]);
      if (docsRes.status === 'fulfilled') {
        setDocuments(docsRes.value.documents ?? []);
        setVerificationComplete(docsRes.value.verificationComplete === true);
      } else {
        const reason: unknown = docsRes.reason;
        setLoadError(reason instanceof Error ? reason.message : 'Could not load your documents.');
      }
      if (perfRes.status === 'fulfilled') {
        setPerformance(perfRes.value.performance);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  async function pickImage() {
    setUploadError(null);
    setUploadNotice(null);
    try {
      if (Platform.OS !== 'web') {
        const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted) {
          setUploadError('Photo library access is needed to attach a document.');
          return;
        }
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.6,
      });
      if (!result.canceled) {
        setAsset(result.assets[0] ?? null);
      }
    } catch (e) {
      setUploadError(e instanceof Error ? e.message : 'Could not open the image picker.');
    }
  }

  async function submitDocument() {
    if (asset === null) {
      setUploadError('Choose an image first.');
      return;
    }
    let expiryIso: string | undefined;
    const trimmedExpiry = expiry.trim();
    if (trimmedExpiry.length > 0) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmedExpiry)) {
        setUploadError('Expiry date must be in YYYY-MM-DD format.');
        return;
      }
      const parsed = new Date(`${trimmedExpiry}T00:00:00.000Z`);
      if (Number.isNaN(parsed.getTime())) {
        setUploadError('That expiry date is not valid.');
        return;
      }
      expiryIso = parsed.toISOString();
    }

    const filename = asset.fileName || `document.${asset.mimeType?.includes('png') ? 'png' : 'jpg'}`;
    const form = new FormData();
    form.append('type', uploadType);
    form.append('file', { uri: asset.uri, name: filename, type: asset.mimeType || 'image/jpeg' } as unknown as Blob);
    if (expiryIso !== undefined) form.append('expiryDate', expiryIso);

    setUploading(true);
    setUploadError(null);
    setUploadNotice(null);
    try {
      await api.post('/api/v1/verification/upload', form);
      setUploadNotice(`${UPLOAD_LABEL[uploadType]} submitted for review.`);
      setAsset(null);
      setExpiry('');
      await load();
    } catch (e) {
      setUploadError(e instanceof Error ? e.message : 'Upload failed. Please try again.');
    } finally {
      setUploading(false);
    }
  }

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-surface-background">
        <ActivityIndicator size="large" color={c.signal} accessibilityLabel="Loading documents" />
      </View>
    );
  }

  const fileName = asset?.fileName ?? asset?.uri.split('/').pop() ?? 'Selected image';

  return (
    <ScrollView
      className="flex-1 bg-surface-background"
      contentContainerStyle={{ padding: 16, paddingTop: 56, paddingBottom: 40 }}
    >
      <Text className="text-heading1 text-text-primary mb-xs">Documents</Text>
      <Text className="text-bodySmall text-text-tertiary mb-lg">Licence, insurance and vehicle papers</Text>

      {/* Overall verification state */}
      <View
        className={`rounded-xl p-lg mb-lg border ${
          verificationComplete ? 'bg-status-success/10 border-status-success/30' : 'bg-status-warning/10 border-status-warning/30'
        }`}
      >
        <View className="flex-row items-center">
          <Ionicons
            name={verificationComplete ? 'shield-checkmark' : 'shield-half-outline'}
            size={22}
            color={verificationComplete ? c.mint : c.warning}
          />
          <Text className="text-heading3 text-text-primary ml-md">
            {verificationComplete ? 'Verified' : 'Verification incomplete'}
          </Text>
        </View>
        <Text className="text-bodySmall text-text-secondary mt-xs">
          {verificationComplete
            ? 'All required documents are approved.'
            : 'Upload your licence, insurance and registration, then wait for review.'}
        </Text>
      </View>

      {/* Account standing (performance metrics relevant to verification/suspension) */}
      {performance !== null && (
        <View className="bg-surface-card rounded-xl p-lg mb-lg border border-border">
          <Text className="text-heading3 text-text-primary mb-md">Account standing</Text>
          <View className="flex-row flex-wrap">
            <Metric label="Rating" value={Number(performance.ratingAvg).toFixed(1)} />
            <Metric label="Trips (30d)" value={String(performance.completedTrips30d)} />
            <Metric label="Acceptance" value={`${Math.round(Number(performance.acceptanceRate) * 100)}%`} />
            <Metric label="Cancellation" value={`${Math.round(Number(performance.cancellationRate) * 100)}%`} />
            <Metric label="Complaints" value={String(performance.complaintCount)} />
            <Metric label="Total trips" value={String(performance.totalTrips)} />
          </View>
          {performance.activeSuspension !== null && (
            <View className="bg-status-error/10 border border-status-error/30 rounded-lg px-md py-sm mt-sm">
              <Text className="text-bodySmall text-status-error">
                Suspended ({performance.activeSuspension.type.toLowerCase()}): {performance.activeSuspension.reason}
              </Text>
            </View>
          )}
        </View>
      )}

      {/* Document list */}
      <View className="flex-row items-center justify-between mb-md">
        <Text className="text-heading3 text-text-primary">Your documents</Text>
        <TouchableOpacity
          onPress={() => void load()}
          accessibilityRole="button"
          accessibilityLabel="Refresh documents"
          hitSlop={8}
        >
          <Ionicons name="refresh" size={18} color={c.muted} />
        </TouchableOpacity>
      </View>

      {loadError !== null && (
        <View className="bg-status-error/10 border border-status-error/30 rounded-xl p-lg mb-lg" accessibilityRole="alert">
          <Text className="text-bodySmall text-status-error">{loadError}</Text>
          <TouchableOpacity
            className="mt-md self-start"
            onPress={() => void load()}
            accessibilityRole="button"
            accessibilityLabel="Retry loading documents"
          >
            <Text className="text-button text-brand-primary">Retry</Text>
          </TouchableOpacity>
        </View>
      )}

      {loadError === null && documents.length === 0 && (
        <View className="bg-surface-card rounded-xl p-xl mb-lg border border-border items-center">
          <Ionicons name="document-text-outline" size={36} color={c.muted} />
          <Text className="text-body text-text-tertiary mt-sm text-center">No documents uploaded yet.</Text>
        </View>
      )}

      {documents.map((doc) => {
        const tone = statusTone(doc.status);
        return (
          <View key={doc.id} className="bg-surface-card rounded-xl p-md mb-sm border border-border">
            <View className="flex-row items-center justify-between">
              <View className="flex-row items-center flex-1 pr-sm">
                <View className={`w-9 h-9 rounded-lg ${tone.bg} items-center justify-center mr-md`}>
                  <Ionicons name={tone.icon} size={18} color={c[tone.colorKey]} />
                </View>
                <View className="flex-1">
                  <Text className="text-bodySmall text-text-primary">{DOC_LABEL[doc.type] ?? doc.type}</Text>
                  <Text className="text-caption text-text-tertiary">
                    {doc.expiryDate !== null ? `Expires ${formatDate(doc.expiryDate)}` : 'No expiry date'}
                    {doc.reviewedAt !== null && doc.reviewedAt !== undefined ? ` · Reviewed ${formatDate(doc.reviewedAt)}` : ''}
                  </Text>
                </View>
              </View>
              <View className={`${tone.bg} rounded-full px-md py-xs`}>
                <Text className={`text-caption ${tone.text}`}>{tone.label}</Text>
              </View>
            </View>
            {doc.rejectionReason !== null && doc.rejectionReason !== undefined && doc.rejectionReason.length > 0 && (
              <View className="bg-status-error/10 rounded-lg px-md py-sm mt-sm">
                <Text className="text-caption text-status-error">Reason: {doc.rejectionReason}</Text>
              </View>
            )}
          </View>
        );
      })}

      {/* Upload form */}
      <View className="bg-surface-card rounded-xl p-lg border border-border mt-lg">
        <Text className="text-heading3 text-text-primary mb-xs">Upload a document</Text>
        <Text className="text-caption text-text-tertiary mb-md">
          Choose a clear photo. A rejected document can be re-submitted with the same form.
        </Text>

        <Text className="text-caption text-text-secondary mb-xs">Document type</Text>
        <View className="flex-row flex-wrap mb-md">
          {UPLOAD_TYPES.map((type) => {
            const selected = uploadType === type;
            return (
              <TouchableOpacity
                key={type}
                className={`px-md py-sm rounded-full mr-sm mb-sm border ${
                  selected ? 'bg-brand-secondary border-brand-secondary' : 'bg-surface-input border-border'
                }`}
                onPress={() => setUploadType(type)}
                accessibilityRole="button"
                accessibilityLabel={`Document type ${DOC_LABEL[type] ?? type}`}
                accessibilityState={{ selected }}
              >
                <Text className={`text-caption ${selected ? 'text-text-inverse' : 'text-text-secondary'}`}>
                  {UPLOAD_LABEL[type]}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <TouchableOpacity
          className="bg-surface-input rounded-lg p-md flex-row items-center border border-border"
          onPress={() => void pickImage()}
          accessibilityRole="button"
          accessibilityLabel="Choose a document image"
        >
          <Ionicons name="image-outline" size={20} color={c.signal} />
          <Text className="flex-1 text-bodySmall text-text-secondary ml-md" numberOfLines={1}>
            {asset !== null ? fileName : 'Choose an image'}
          </Text>
          <Ionicons name="cloud-upload-outline" size={18} color={c.muted} />
        </TouchableOpacity>

        {asset !== null && (
          <View className="flex-row items-center mt-sm">
            <Image
              source={{ uri: asset.uri }}
              style={{ width: 56, height: 56, borderRadius: 8 }}
              accessibilityLabel="Selected document preview"
            />
            <Text className="flex-1 text-caption text-text-tertiary ml-md" numberOfLines={1}>
              {fileName}
            </Text>
            <TouchableOpacity
              onPress={() => setAsset(null)}
              accessibilityRole="button"
              accessibilityLabel="Remove selected image"
              hitSlop={8}
            >
              <Ionicons name="close-circle" size={20} color={c.danger} />
            </TouchableOpacity>
          </View>
        )}

        <Text className="text-caption text-text-secondary mb-xs mt-md">Expiry date (optional)</Text>
        <TextInput
          className="bg-surface-input rounded-lg px-md py-md text-body text-text-primary"
          value={expiry}
          onChangeText={setExpiry}
          placeholder="YYYY-MM-DD"
          placeholderTextColor={c.muted}
          autoCapitalize="none"
          accessibilityLabel="Document expiry date"
        />

        {uploadError !== null && <Text className="text-bodySmall text-status-error mt-md">{uploadError}</Text>}
        {uploadNotice !== null && <Text className="text-bodySmall text-status-success mt-md">{uploadNotice}</Text>}

        <TouchableOpacity
          className="bg-brand-secondary rounded-lg py-md items-center mt-md"
          onPress={() => void submitDocument()}
          disabled={uploading}
          accessibilityRole="button"
          accessibilityLabel="Submit document for review"
          accessibilityState={{ disabled: uploading, busy: uploading }}
        >
          {uploading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text className="text-button text-text-inverse">Submit for review</Text>
          )}
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <View className="w-1/3 mb-sm">
      <Text className="text-heading3 text-text-primary">{value}</Text>
      <Text className="text-caption text-text-tertiary">{label}</Text>
    </View>
  );
}

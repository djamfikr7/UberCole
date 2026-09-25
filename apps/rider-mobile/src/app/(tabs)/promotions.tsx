/**
 * (tabs)/promotions.tsx — R-020 Promotions.
 *
 * Promo code entry + Apply. Codes are checked against the public lookup
 * endpoint and shown as Active / Expired cards. There is no per-user promo
 * list on the backend — a promo is applied to a trip at booking time via
 * POST /promotions/validate, so here we only validate + display codes.
 *
 * Endpoints (relative to /api/v1):
 *   GET /promotions/lookup/:code — public code lookup (404 → not found)
 */

import { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  TextInput,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatCurrency, useI18n } from '@ubercole/shared';
import type { Locale } from '@ubercole/shared';
import { apiRequest } from '../../lib/api-client';

// ---------------------------------------------------------------------------
// Backend shape (GET /promotions/lookup/:code)
// ---------------------------------------------------------------------------

interface PromoLookup {
  found: boolean;
  code: string;
  type: 'PERCENTAGE' | 'FIXED' | 'FREE_RIDE';
  value: number;
  maxDiscount: number | null;
  minTripFare: number | null;
  applicableVehicleTypes: string[] | null;
  expiresAt: string;
}

interface PromoCard {
  code: string;
  type: PromoLookup['type'];
  value: number;
  maxDiscount: number | null;
  minTripFare: number | null;
  expiresAt: string;
  active: boolean;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function discountLabel(p: PromoCard, locale: Locale): string {
  switch (p.type) {
    case 'PERCENTAGE':
      return `${p.value}% OFF`;
    case 'FIXED':
      return `${formatCurrency(p.value, locale)} OFF`;
    case 'FREE_RIDE':
      return 'FREE RIDE';
    default:
      return 'DISCOUNT';
  }
}

function fmtExpiry(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

// ---------------------------------------------------------------------------
// Screen
// ---------------------------------------------------------------------------

export default function PromotionsScreen() {
  const { t, locale } = useI18n();
  const [code, setCode] = useState('');
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [promos, setPromos] = useState<PromoCard[]>([]);

  async function applyCode() {
    const normalized = code.trim().toUpperCase();
    if (normalized.length === 0) return;
    setChecking(true);
    setError(null);
    try {
      const res = await apiRequest<PromoLookup>(`/promotions/lookup/${encodeURIComponent(normalized)}`);
      if (res.ok && res.data.found) {
        const d = res.data;
        const card: PromoCard = {
          code: d.code,
          type: d.type,
          value: d.value,
          maxDiscount: d.maxDiscount,
          minTripFare: d.minTripFare,
          expiresAt: d.expiresAt,
          active: new Date(d.expiresAt).getTime() > Date.now(),
        };
        // De-dupe by code (replace any earlier entry).
        setPromos((prev) => [card, ...prev.filter((p) => p.code !== card.code)]);
        setCode('');
      } else {
        setError(`"${normalized}" is not a valid or active code`);
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Could not check code');
    } finally {
      setChecking(false);
    }
  }

  const active = promos.filter((p) => p.active);
  const expired = promos.filter((p) => !p.active);

  const renderCard = (p: PromoCard) => (
    <View
      key={p.code}
      className={`flex-row items-center rounded-lg p-md mb-sm border ${
        p.active ? 'border-brand-secondary bg-surface-card' : 'border-border bg-surface-card opacity-70'
      }`}
    >
      <View
        className="w-10 h-10 rounded-full items-center justify-center mr-md"
        style={{ backgroundColor: p.active ? '#D1FAE5' : '#E2E8F0' }}
      >
        <Ionicons
          name={p.active ? 'checkmark-circle' : 'time-outline'}
          size={20}
          color={p.active ? '#10B981' : '#94A3B8'}
        />
      </View>
      <View className="flex-1 pr-sm">
        <View className="flex-row items-center">
          <Text className="text-heading3 text-text-primary">{p.code}</Text>
          <View
            className="rounded-full px-sm py-xs ml-sm"
            style={{ backgroundColor: p.active ? '#10B9811A' : '#94A3B81A' }}
          >
            <Text
              className="text-caption font-bold"
              style={{ color: p.active ? '#10B981' : '#94A3B8' }}
            >
              {discountLabel(p, locale)}
            </Text>
          </View>
        </View>
        <Text className="text-caption text-text-tertiary mt-xs">
          {p.active ? 'Active' : 'Expired'} · Expires {fmtExpiry(p.expiresAt)}
        </Text>
        {p.minTripFare !== null && p.minTripFare > 0 && (
          <Text className="text-caption text-text-tertiary mt-xs">
            Min trip fare {formatCurrency(p.minTripFare, locale)}
          </Text>
        )}
      </View>
    </View>
  );

  return (
    <ScrollView
      className="flex-1 bg-surface-background"
      contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 56, paddingBottom: 120 }}
    >
      <Text className="text-heading2 text-text-primary mb-md">{t('nav.promotions')}</Text>

      {/* Code entry */}
      <View className="flex-row mb-sm">
        <TextInput
          className="flex-1 bg-surface-card rounded-md px-md py-sm text-body text-text-primary border border-border mr-sm"
          placeholder="Enter promo code"
          placeholderTextColor="#94A3B8"
          value={code}
          onChangeText={setCode}
          autoCapitalize="characters"
          autoCorrect={false}
        />
        <TouchableOpacity
          className={`px-lg rounded-md items-center justify-center ${
            checking ? 'bg-border' : 'bg-brand-primary'
          }`}
          onPress={() => void applyCode()}
          disabled={checking}
        >
          {checking ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text className="text-button text-text-inverse">{t('promo.apply')}</Text>
          )}
        </TouchableOpacity>
      </View>

      <Text className="text-caption text-text-tertiary mb-md">
        Promo codes are applied to a trip when you book. Check a code here before your ride.
      </Text>

      {error !== null && (
        <View className="flex-row items-center bg-surface-card rounded-lg p-md mb-md border border-brand-danger">
          <Ionicons name="alert-circle-outline" size={18} color="#EF4444" style={{ marginRight: 8 }} />
          <Text className="text-bodySmall text-brand-danger flex-1">{error}</Text>
        </View>
      )}

      {/* Active */}
      {active.length > 0 && (
        <View className="mb-md">
          <Text className="text-heading3 text-text-primary mb-sm">{t('promo.active')}</Text>
          {active.map(renderCard)}
        </View>
      )}

      {/* Expired */}
      {expired.length > 0 && (
        <View className="mb-md">
          <Text className="text-heading3 text-text-primary mb-sm">{t('promo.expired')}</Text>
          {expired.map(renderCard)}
        </View>
      )}

      {/* Empty state */}
      {promos.length === 0 && (
        <View className="items-center py-2xl">
          <Ionicons name="ticket-outline" size={48} color="#94A3B8" />
          <Text className="text-body text-text-tertiary mt-md text-center">
            No promotions yet{'\n'}Enter a code above to check it
          </Text>
        </View>
      )}
    </ScrollView>
  );
}

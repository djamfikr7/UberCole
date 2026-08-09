/**
 * (tabs)/loyalty.tsx — Loyalty tiers & privileges (P04/P07).
 *
 * Shows the rider's computed tier, stats (rating / trips / spend over 30d)
 * and the benefits attached to it: booking-fee reduction, max trip distance,
 * heatmap access and wallet reward %. Localized (AR/EN/FR) with DZD amounts.
 */

import { useQuery } from '@tanstack/react-query';
import { View, Text, TouchableOpacity, ScrollView, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useI18n } from '@ubercole/shared';
import { apiRequest } from '../../lib/api-client';

interface LoyaltyMe {
  role: string;
  tier: string;
  benefits: { feeReductionPct: number; maxTripDistanceKm: number; heatmapAccess: boolean; rewardPct: number };
  stats: { ratingAvg: number; trips30d: number; spend30d: number };
}

const TIER_ORDER = ['BRONZE', 'SILVER', 'GOLD', 'PLATINUM'];
const TIER_COLORS: Record<string, string> = {
  BRONZE: '#B45309',
  SILVER: '#64748B',
  GOLD: '#F59E0B',
  PLATINUM: '#8B5CF6',
};

export default function LoyaltyScreen() {
  const { t, formatCurrency, formatNumber } = useI18n();

  const query = useQuery({
    queryKey: ['loyalty', 'me'],
    queryFn: async () => {
      const res = await apiRequest<LoyaltyMe>('/loyalty/me');
      return res.ok ? res.data : null;
    },
    refetchInterval: 20000,
  });

  const me = query.data;
  const tierColor = TIER_COLORS[me?.tier ?? 'BRONZE'] ?? '#B45309';
  const currentIdx = TIER_ORDER.indexOf(me?.tier ?? 'BRONZE');
  const nextTier = currentIdx >= 0 && currentIdx < TIER_ORDER.length - 1 ? TIER_ORDER[currentIdx + 1] : null;

  const benefits = me
    ? [
        { icon: 'pricetag-outline' as const, label: t('loyalty.feeReduction'), value: `${formatNumber(me.benefits.feeReductionPct, 0)}%` },
        { icon: 'navigate-outline' as const, label: t('loyalty.maxDistance'), value: `${formatNumber(me.benefits.maxTripDistanceKm, 0)} km` },
        { icon: 'flame-outline' as const, label: t('loyalty.heatmap'), value: me.benefits.heatmapAccess ? t('common.online') : '—' },
        { icon: 'wallet-outline' as const, label: t('loyalty.rewardPct'), value: `${formatNumber(me.benefits.rewardPct, 0)}%` },
      ]
    : [];

  return (
    <ScrollView className="flex-1 bg-surface-background" contentContainerStyle={{ padding: 16, paddingTop: 56, paddingBottom: 40 }}>
      <Text className="text-heading2 text-text-primary mb-md">{t('loyalty.title')}</Text>

      {query.isLoading ? (
        <ActivityIndicator className="mt-xl" color="#0EA5E9" />
      ) : !me ? (
        <Text className="text-bodySmall text-text-tertiary text-center mt-xl">{t('common.error')}</Text>
      ) : (
        <>
          {/* Tier hero card */}
          <View className="rounded-xl p-lg mb-lg border" style={{ backgroundColor: `${tierColor}18`, borderColor: `${tierColor}55` }}>
            <View className="flex-row items-center">
              <View className="w-16 h-16 rounded-full items-center justify-center mr-md" style={{ backgroundColor: tierColor }}>
                <Ionicons name="trophy" size={28} color="#FFFFFF" />
              </View>
              <View className="flex-1">
                <Text className="text-heading2" style={{ color: tierColor }}>{t(`loyalty.tier.${me.tier}`)}</Text>
                <Text className="text-caption text-text-tertiary">{t('loyalty.benefits')}</Text>
              </View>
            </View>

            {/* Tier ladder */}
            <View className="flex-row justify-between mt-lg">
              {TIER_ORDER.map((tierName, i) => (
                <View key={tierName} className="items-center flex-1">
                  <View
                    className="w-2.5 h-2.5 rounded-full mb-xs"
                    style={{ backgroundColor: i <= currentIdx ? TIER_COLORS[tierName] : '#CBD5E1' }}
                  />
                  <Text className={`text-overline ${i === currentIdx ? 'text-text-primary font-bold' : 'text-text-tertiary'}`}>
                    {t(`loyalty.tier.${tierName}`)}
                  </Text>
                </View>
              ))}
            </View>
            {nextTier !== null && (
              <Text className="text-caption text-text-tertiary mt-md">
                {t('loyalty.next')}: {t(`loyalty.tier.${nextTier}`)}
              </Text>
            )}
          </View>

          {/* Stats */}
          <Text className="text-heading3 text-text-primary mb-sm">{t('loyalty.stats.rating')}</Text>
          <View className="bg-surface-card rounded-xl border border-border p-md mb-lg flex-row justify-between">
            <View className="flex-1 items-center">
              <Text className="text-heading2 text-text-primary">{formatNumber(me.stats.ratingAvg, 1)}</Text>
              <Text className="text-caption text-text-tertiary mt-xs">{t('loyalty.stats.rating')}</Text>
            </View>
            <View className="flex-1 items-center border-l border-border">
              <Text className="text-heading2 text-text-primary">{me.stats.trips30d}</Text>
              <Text className="text-caption text-text-tertiary mt-xs">{t('loyalty.stats.trips30d')}</Text>
            </View>
            <View className="flex-1 items-center border-l border-border">
              <Text className="text-heading2 text-text-primary">{formatCurrency(me.stats.spend30d)}</Text>
              <Text className="text-caption text-text-tertiary mt-xs">{t('loyalty.stats.spend30d')}</Text>
            </View>
          </View>

          {/* Benefits */}
          <Text className="text-heading3 text-text-primary mb-sm">{t('loyalty.benefits')}</Text>
          <View className="bg-surface-card rounded-xl border border-border overflow-hidden mb-lg">
            {benefits.map((b, i) => (
              <View key={b.label} className={`flex-row items-center px-md py-md ${i > 0 ? 'border-t border-border' : ''}`}>
                <View className="w-8 h-8 rounded-full items-center justify-center bg-surface-input mr-md">
                  <Ionicons name={b.icon} size={16} color="#475569" />
                </View>
                <Text className="flex-1 text-body text-text-primary">{b.label}</Text>
                <Text className="text-bodySmall text-brand-primary">{b.value}</Text>
              </View>
            ))}
          </View>

          {/* Heatmap */}
          <TouchableOpacity
            className={`rounded-xl p-md mb-md flex-row items-center border ${me.benefits.heatmapAccess ? 'bg-surface-card border-border' : 'bg-surface-input border-border opacity-60'}`}
            disabled={!me.benefits.heatmapAccess}
            onPress={() => void undefined}
          >
            <Ionicons name="flame" size={20} color={me.benefits.heatmapAccess ? '#F59E0B' : '#94A3B8'} />
            <View className="flex-1 ml-md">
              <Text className="text-body text-text-primary">{t('loyalty.heatmap.title')}</Text>
              <Text className="text-caption text-text-tertiary">
                {me.benefits.heatmapAccess ? t('common.online') : t('loyalty.heatmap.gated')}
              </Text>
            </View>
            {me.benefits.heatmapAccess && <Ionicons name="chevron-forward" size={16} color="#94A3B8" />}
          </TouchableOpacity>
        </>
      )}
    </ScrollView>
  );
}

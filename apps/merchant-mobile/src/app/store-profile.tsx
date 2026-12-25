/**
 * store-profile.tsx — Read-only store profile.
 *
 * GET /merchants/me already returns the store's status, commission rate and
 * rating. The backend has no merchant-facing PATCH for name/kind (admin-only
 * commission/suspend endpoints live in settlement.routes.ts), so this screen
 * is deliberately read-only and says how to change the details.
 */

import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { useI18n } from '@ubercole/shared';
import { fetchMerchantMe } from '../lib/merchant-api';
import {
  EmptyState,
  ErrorState,
  InfoNote,
  LoadingState,
  ScreenHeader,
  StatusPill,
  useAuroraColors,
} from '../components/ui';

function InfoRow({
  icon,
  label,
  value,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
}) {
  const colors = useAuroraColors();
  return (
    <View className="flex-row items-center justify-between border-b border-border py-sm">
      <View className="flex-row items-center">
        <Ionicons name={icon} size={18} color={colors.muted} />
        <Text className="ml-sm text-bodySmall text-text-secondary">{label}</Text>
      </View>
      <Text className="text-bodySmall font-semibold text-text-primary">{value}</Text>
    </View>
  );
}

function MiniStat({ label, value }: { label: string; value: number }) {
  return (
    <View className="flex-1 rounded-xl border border-border bg-surface-card p-md">
      <Text className="text-heading3 text-text-primary">{value}</Text>
      <Text className="mt-xs text-caption text-text-tertiary">{label}</Text>
    </View>
  );
}

export default function StoreProfileScreen() {
  const router = useRouter();
  const { t, formatDate, formatNumber } = useI18n();
  const colors = useAuroraColors();

  const storeQuery = useQuery({
    queryKey: ['merchant', 'store'],
    queryFn: fetchMerchantMe,
    refetchInterval: 30_000,
  });

  const merchant = storeQuery.data;

  return (
    <ScrollView
      className="flex-1 bg-surface-background"
      contentContainerStyle={{ padding: 16, paddingTop: 56, paddingBottom: 40 }}
      refreshControl={
        <RefreshControl
          refreshing={storeQuery.isFetching}
          onRefresh={() => void storeQuery.refetch()}
          tintColor={colors.signal}
        />
      }
    >
      <ScreenHeader
        title={t('merchant.storeProfile', 'Store profile')}
        onBack={() => router.back()}
      />

      {storeQuery.isLoading ? (
        <LoadingState />
      ) : storeQuery.isError ? (
        <ErrorState
          message={
            storeQuery.error instanceof Error ? storeQuery.error.message : t('common.error')
          }
          onRetry={() => void storeQuery.refetch()}
        />
      ) : !merchant ? (
        <EmptyState
          icon="storefront-outline"
          title={t('merchant.noStore', 'No store registered yet')}
          hint={t(
            'merchant.noStoreHint',
            'Register your store from the Orders tab to see its profile here.',
          )}
        />
      ) : (
        <>
          {/* Store identity */}
          <View className="mb-md items-center rounded-xl border border-border bg-surface-card p-lg">
            <View className="mb-sm h-16 w-16 items-center justify-center rounded-full bg-brand-primary">
              <Ionicons name="storefront" size={30} color="#ffffff" />
            </View>
            <Text className="text-heading3 text-text-primary">{merchant.name}</Text>
            <Text className="mt-xs text-bodySmall text-text-tertiary">
              {t(`merchant.kind.${merchant.kind}`, merchant.kind)}
            </Text>
            <View className="mt-sm">
              <StatusPill
                status={merchant.status}
                label={t(`merchant.status.${merchant.status}`, merchant.status)}
              />
            </View>
          </View>

          {/* Status / commission */}
          <View className="mb-md rounded-xl border border-border bg-surface-card p-md">
            <InfoRow
              icon="shield-checkmark-outline"
              label={t('merchant.status', 'Status')}
              value={t(`merchant.status.${merchant.status}`, merchant.status)}
            />
            <InfoRow
              icon="pricetag-outline"
              label={t('merchant.commission', 'Commission')}
              value={`${formatNumber(Number(merchant.commissionRate) * 100, 1)} %`}
            />
            <InfoRow
              icon="star-outline"
              label={t('merchant.rating', 'Rating')}
              value={Number(merchant.ratingAvg).toFixed(1)}
            />
            <InfoRow
              icon="calendar-outline"
              label={t('merchant.memberSince', 'Member since')}
              value={formatDate(merchant.createdAt)}
            />
          </View>

          {/* Catalogue counts */}
          <View className="mb-md flex-row gap-md">
            <MiniStat label={t('merchant.itemsCount', 'Items')} value={merchant.items.length} />
            <MiniStat label={t('merchant.slotsCount', 'Slots')} value={merchant.slots.length} />
            <MiniStat
              label={t('merchant.recentOrders', 'Recent orders')}
              value={merchant.orders.length}
            />
          </View>

          <InfoNote
            text={t(
              'merchant.readOnlyNote',
              'Store name and kind are set at registration. The backend has no merchant-facing edit endpoint yet, so contact support to change them.',
            )}
          />
        </>
      )}
    </ScrollView>
  );
}

/**
 * ui.tsx — Small merchant-app UI primitives (Aurora tokens, a11y, states).
 *
 * Everything here uses the CSS-variable design tokens from global.css so
 * light/dark mode flips automatically. Icons take explicit colors, so
 * useAuroraColors() exposes the matching token values.
 */

import type { ReactNode } from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useI18n } from '@ubercole/shared';
import { useTheme } from '@ubercole/ui';

type IoniconName = keyof typeof Ionicons.glyphMap;

/** Token-matched colors for icon props (which cannot take className). */
export function useAuroraColors() {
  const { isDark } = useTheme();
  return {
    ink: isDark ? '#f7f2f5' : '#1a1224',
    muted: isDark ? '#8c7f98' : '#8a7c95',
    signal: '#fb2576',
    success: isDark ? '#37e0ae' : '#0e9f7b',
    warning: '#ffb020',
    danger: '#ff5a6e',
    info: '#6bb8ff',
  };
}

// ---------------------------------------------------------------------------
// Status pill
// ---------------------------------------------------------------------------

interface StatusTone {
  container: string;
  text: string;
  dot: string;
}

const STATUS_TONES: Record<string, StatusTone> = {
  CREATED: { container: 'border-brand-accent/40 bg-brand-accent/10', text: 'text-brand-accent', dot: 'bg-brand-accent' },
  CONFIRMED: { container: 'border-brand-primary/40 bg-brand-primary/10', text: 'text-brand-primary', dot: 'bg-brand-primary' },
  READY: { container: 'border-brand-purple/40 bg-brand-purple/10', text: 'text-brand-purple', dot: 'bg-brand-purple' },
  DELIVERED: { container: 'border-status-success/40 bg-status-success/10', text: 'text-status-success', dot: 'bg-status-success' },
  CANCELLED: { container: 'border-brand-danger/40 bg-brand-danger/10', text: 'text-brand-danger', dot: 'bg-brand-danger' },
  ACTIVE: { container: 'border-status-success/40 bg-status-success/10', text: 'text-status-success', dot: 'bg-status-success' },
  PENDING: { container: 'border-brand-accent/40 bg-brand-accent/10', text: 'text-brand-accent', dot: 'bg-brand-accent' },
  SUSPENDED: { container: 'border-brand-danger/40 bg-brand-danger/10', text: 'text-brand-danger', dot: 'bg-brand-danger' },
};

const DEFAULT_TONE: StatusTone = {
  container: 'border-border',
  text: 'text-text-secondary',
  dot: 'bg-text-tertiary',
};

export function StatusPill({
  status,
  label,
}: {
  status: string;
  label?: string | undefined;
}) {
  const { t } = useI18n();
  const tone = STATUS_TONES[status] ?? DEFAULT_TONE;
  return (
    <View
      accessible
      accessibilityLabel={label ?? t(`order.status.${status}`, status)}
      className={`flex-row items-center rounded-full border px-sm py-xs ${tone.container}`}
    >
      <View className={`mr-xs h-1.5 w-1.5 rounded-full ${tone.dot}`} />
      <Text className={`text-caption font-semibold ${tone.text}`}>
        {label ?? t(`order.status.${status}`, status)}
      </Text>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Header + icon button
// ---------------------------------------------------------------------------

export function IconButton({
  icon,
  label,
  onPress,
  color,
}: {
  icon: IoniconName;
  label: string;
  onPress: () => void;
  color?: string | undefined;
}) {
  const colors = useAuroraColors();
  return (
    <TouchableOpacity
      className="h-10 w-10 items-center justify-center rounded-full border border-border bg-surface-card"
      style={{ minHeight: 44, minWidth: 44 }}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
    >
      <Ionicons name={icon} size={20} color={color ?? colors.ink} />
    </TouchableOpacity>
  );
}

export function ScreenHeader({
  title,
  subtitle,
  onBack,
  right,
}: {
  title: string;
  subtitle?: string | undefined;
  onBack?: (() => void) | undefined;
  right?: ReactNode;
}) {
  const { t } = useI18n();
  const colors = useAuroraColors();
  return (
    <View className="mb-md flex-row items-center">
      {onBack ? (
        <View className="mr-sm">
          <IconButton icon="chevron-back" label={t('common.back')} onPress={onBack} color={colors.ink} />
        </View>
      ) : null}
      <View className="flex-1">
        <Text accessibilityRole="header" className="text-heading2 text-text-primary">
          {title}
        </Text>
        {subtitle ? <Text className="mt-xs text-caption text-text-tertiary">{subtitle}</Text> : null}
      </View>
      {right ? <View className="ml-sm">{right}</View> : null}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Buttons
// ---------------------------------------------------------------------------

type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'dangerGhost' | 'ghost';

const BUTTON_CONTAINERS: Record<ButtonVariant, string> = {
  primary: 'bg-brand-primary border-brand-primary',
  secondary: 'bg-brand-secondary border-brand-secondary',
  danger: 'bg-brand-danger border-brand-danger',
  dangerGhost: 'bg-surface-card border-brand-danger',
  ghost: 'bg-surface-card border-border',
};

const BUTTON_LABELS: Record<ButtonVariant, string> = {
  primary: 'text-text-inverse',
  secondary: 'text-text-inverse',
  danger: 'text-text-inverse',
  dangerGhost: 'text-brand-danger',
  ghost: 'text-text-primary',
};

export function PrimaryButton({
  label,
  onPress,
  loading = false,
  disabled = false,
  variant = 'primary',
  accessibilityLabel,
  accessibilityHint,
}: {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: ButtonVariant;
  accessibilityLabel?: string | undefined;
  accessibilityHint?: string | undefined;
}) {
  const inactive = disabled || loading;
  return (
    <TouchableOpacity
      className={`items-center justify-center rounded-lg border py-md ${BUTTON_CONTAINERS[variant]} ${inactive ? 'opacity-50' : ''}`}
      style={{ minHeight: 44 }}
      activeOpacity={0.85}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy: loading }}
      onPress={onPress}
    >
      {loading ? (
        <ActivityIndicator color={variant === 'dangerGhost' || variant === 'ghost' ? '#fb2576' : '#ffffff'} />
      ) : (
        <Text className={`text-button ${BUTTON_LABELS[variant]}`}>{label}</Text>
      )}
    </TouchableOpacity>
  );
}

// ---------------------------------------------------------------------------
// States: loading / error / empty + info note
// ---------------------------------------------------------------------------

export function LoadingState({ label }: { label?: string | undefined }) {
  const { t } = useI18n();
  return (
    <View
      className="items-center justify-center py-3xl"
      accessibilityRole="progressbar"
      accessibilityLabel={label ?? t('common.loading')}
    >
      <ActivityIndicator size="large" color="#fb2576" />
      <Text className="mt-sm text-bodySmall text-text-tertiary">{label ?? t('common.loading')}</Text>
    </View>
  );
}

export function ErrorState({
  message,
  onRetry,
  retryLabel,
}: {
  message: string;
  onRetry?: (() => void) | undefined;
  retryLabel?: string | undefined;
}) {
  const { t } = useI18n();
  const colors = useAuroraColors();
  return (
    <View className="items-center px-lg py-3xl">
      <Ionicons name="alert-circle-outline" size={32} color={colors.danger} />
      <Text className="mt-sm text-center text-body text-text-primary">{t('common.error')}</Text>
      <Text className="mt-xs text-center text-bodySmall text-text-tertiary">{message}</Text>
      {onRetry ? (
        <TouchableOpacity
          className="mt-md rounded-lg border border-border bg-surface-card px-lg py-sm"
          style={{ minHeight: 44, justifyContent: 'center' }}
          accessibilityRole="button"
          accessibilityLabel={retryLabel ?? t('common.retry')}
          onPress={onRetry}
        >
          <Text className="text-button text-text-primary">{retryLabel ?? t('common.retry')}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

export function EmptyState({
  icon,
  title,
  hint,
}: {
  icon: IoniconName;
  title: string;
  hint?: string | undefined;
}) {
  const colors = useAuroraColors();
  return (
    <View className="items-center px-lg py-3xl">
      <View className="mb-sm h-14 w-14 items-center justify-center rounded-full bg-surface-input">
        <Ionicons name={icon} size={26} color={colors.muted} />
      </View>
      <Text className="text-center text-body text-text-primary">{title}</Text>
      {hint ? <Text className="mt-xs text-center text-bodySmall text-text-tertiary">{hint}</Text> : null}
    </View>
  );
}

export function InfoNote({ text, tone = 'info' }: { text: string; tone?: 'info' | 'warning' }) {
  const colors = useAuroraColors();
  return (
    <View className="flex-row items-start rounded-lg border border-border bg-surface-input p-md">
      <Ionicons
        name={tone === 'warning' ? 'alert-circle-outline' : 'information-circle-outline'}
        size={18}
        color={tone === 'warning' ? colors.warning : colors.info}
      />
      <Text className="ml-sm flex-1 text-bodySmall text-text-secondary">{text}</Text>
    </View>
  );
}

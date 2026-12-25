/**
 * maps/controls.tsx — Floating map tools shared by every mobile app.
 *
 *  - MapControls: recenter-on-me and zoom buttons that drive the MapView ref
 *    (the web stub and the native WebView bridge both expose the same camera
 *    API), with optional callbacks when a screen owns the camera itself.
 *  - MapEtaPill: compact on-map ETA / distance readout used by booking, trip
 *    tracking and driver navigation.
 *
 * Styled with the Aurora tokens through ThemeProvider so light and dark maps
 * both keep readable contrast.
 */

import type { ReactNode } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { useTheme } from '../theme/theme-provider';
import type { MapRef } from './types';

export interface MapControlsProps {
  /** MapView ref exposing animateCamera/getCamera. */
  mapRef?: MapRef;
  /** Recenter action. Screens decide which point is "mine" (GPS, driver…). */
  onLocate?: () => void;
  /** Show + / − buttons (default true). */
  showZoom?: boolean;
  onZoomIn?: () => void;
  onZoomOut?: () => void;
  /** Distance from the top edge when `bottom` is not set (default 160). */
  top?: number;
  /** Anchor to the bottom edge instead (useful above a bottom sheet). */
  bottom?: number;
  /** Extra offset from the screen edge, in points. */
  inset?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function MapControls({
  mapRef,
  onLocate,
  showZoom = true,
  onZoomIn,
  onZoomOut,
  top,
  bottom,
  inset = 16,
  style,
  testID,
}: MapControlsProps) {
  const { isDark } = useTheme();
  const fg = isDark ? '#F7F2F5' : '#17121C';
  const bg = isDark ? '#15101D' : '#FFFFFF';
  const border = isDark ? 'rgba(255,255,255,0.10)' : 'rgba(23,18,28,0.12)';

  const zoomBy = (delta: number) => {
    const handle = mapRef?.current;
    const camera = (handle?.getCamera?.() ?? null) as { zoom?: number } | null;
    if (handle?.animateCamera && camera && typeof camera.zoom === 'number') {
      handle.animateCamera({ zoom: camera.zoom + delta }, { duration: 220 });
      return;
    }
    if (delta > 0) onZoomIn?.();
    else onZoomOut?.();
  };

  const button = (
    label: string,
    glyph: string,
    onPress: (() => void) | undefined,
    fontSize: number,
    accessibilityLabel: string,
  ) =>
    onPress ? (
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        activeOpacity={0.75}
        onPress={onPress}
        style={[
          styles.button,
          { backgroundColor: bg, borderColor: border },
        ]}
      >
        <Text style={[styles.glyph, { color: fg, fontSize }]}>{glyph || label}</Text>
      </TouchableOpacity>
    ) : null;

  return (
    <View
      style={[
        styles.stack,
        { right: inset },
        bottom !== undefined ? { top: undefined, bottom } : { top: top ?? 160 },
        style,
      ]}
      testID={testID}
    >
      {showZoom && (
        <>
          {button('+', '+', () => zoomBy(1), 22, 'Zoom in')}
          <View style={styles.gap} />
          {button('−', '−', () => zoomBy(-1), 22, 'Zoom out')}
          <View style={styles.gap} />
        </>
      )}
      {button('◎', '◎', onLocate, 20, 'Recenter map')}
    </View>
  );
}

export interface MapEtaPillProps {
  /** Primary readout, e.g. "~4 min" or "12 min". */
  label: string;
  /** Secondary readout, e.g. "3.2 km" or "to pickup". */
  detail?: string;
  /** Small leading icon (an app Ionicons element, for instance). */
  icon?: ReactNode;
  tone?: 'default' | 'success' | 'warning';
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function MapEtaPill({
  label,
  detail,
  icon,
  tone = 'default',
  style,
  testID,
}: MapEtaPillProps) {
  const { isDark } = useTheme();
  const ink = isDark ? '#F7F2F5' : '#17121C';
  const muted = isDark ? '#B9AEC2' : '#675D6D';
  const bg = isDark ? 'rgba(21,16,29,0.94)' : 'rgba(255,255,255,0.96)';
  const border = isDark ? 'rgba(255,255,255,0.10)' : 'rgba(23,18,28,0.12)';
  const accent =
    tone === 'success' ? (isDark ? '#37E0AE' : '#0E9F7B') : tone === 'warning' ? '#FFB020' : '#FB2576';

  return (
    <View
      testID={testID}
      style={[
        styles.pill,
        { backgroundColor: bg, borderColor: border },
        style,
      ]}
    >
      <View style={[styles.dot, { backgroundColor: accent }]} />
      {icon ? <View style={styles.pillIcon}>{icon}</View> : null}
      <Text style={[styles.label, { color: ink }]} numberOfLines={1}>
        {label}
      </Text>
      {detail ? (
        <Text style={[styles.detail, { color: muted }]} numberOfLines={1}>
          {detail}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: {
    position: 'absolute',
    alignItems: 'center',
  },
  button: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  glyph: {
    fontWeight: '700',
    lineHeight: 26,
  },
  gap: {
    height: 8,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    shadowColor: '#000',
    shadowOpacity: 0.16,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 8,
  },
  pillIcon: {
    marginRight: 6,
  },
  label: {
    fontSize: 14,
    fontWeight: '700',
  },
  detail: {
    marginLeft: 8,
    fontSize: 12,
    fontWeight: '500',
  },
});

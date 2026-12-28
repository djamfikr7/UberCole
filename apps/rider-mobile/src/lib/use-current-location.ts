import { useEffect, useState } from 'react';
import * as Location from 'expo-location';

export type RiderCoords = { latitude: number; longitude: number };

export type RiderLocationState = {
  /** Real device position, or null while it is unknown. Never a made-up point. */
  coords: RiderCoords | null;
  status: 'loading' | 'ready' | 'denied' | 'error';
};

/**
 * Single source of truth for the rider's live position (audit 2026-12-23).
 *
 * Rule: never invent a coordinate. The old per-screen `36.7538, 3.0588`
 * Algiers demo fallbacks silently sent riders, orders and SOS alerts to the
 * wrong place whenever GPS was slow or denied. Screens must instead show an
 * explicit "location unavailable" state and disable location-dependent
 * actions until `coords` is non-null.
 */
export function useCurrentLocation(): RiderLocationState {
  const [coords, setCoords] = useState<RiderCoords | null>(null);
  const [status, setStatus] = useState<RiderLocationState['status']>('loading');

  useEffect(() => {
    let cancelled = false;
    let sub: { remove: () => void } | null = null;
    void (async () => {
      try {
        const perm = await Location.getForegroundPermissionsAsync();
        const granted =
          perm.status === 'granted' ||
          (await Location.requestForegroundPermissionsAsync()).status === 'granted';
        if (!granted) {
          if (!cancelled) setStatus('denied');
          return;
        }
        // Instant last fix first so the screen is usable immediately…
        const last = await Location.getLastKnownPositionAsync();
        if (!cancelled && last) {
          setCoords({ latitude: last.coords.latitude, longitude: last.coords.longitude });
          setStatus('ready');
        }
        // …then keep it fresh while the screen is open.
        sub = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.Balanced, timeInterval: 5000, distanceInterval: 10 },
          (pos) => {
            if (cancelled) return;
            setCoords({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
            setStatus('ready');
          },
        );
        if (cancelled) sub.remove();
      } catch {
        if (!cancelled) setStatus('error');
      }
    })();
    return () => {
      cancelled = true;
      sub?.remove();
    };
  }, []);

  return { coords, status };
}

/** Human message for screens to show when the position is not available yet. */
export function locationUnavailableMessage(status: RiderLocationState['status']): string | null {
  if (status === 'ready') return null;
  if (status === 'denied') return 'Localisation refusée — activez le GPS pour continuer.';
  if (status === 'error') return 'Position introuvable — vérifiez votre GPS.';
  return 'Localisation en cours…';
}

/**
 * One-shot live GPS fix for actions that must report the rider's *current*
 * position (SOS), rather than a cached pickup or last-known pin.
 * Returns null when permission is denied or no fix can be obtained.
 */
export async function getCurrentPositionAsync(): Promise<RiderCoords | null> {
  try {
    const perm = await Location.getForegroundPermissionsAsync();
    const granted =
      perm.status === 'granted' ||
      (await Location.requestForegroundPermissionsAsync()).status === 'granted';
    if (!granted) return null;
    const pos = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });
    const lat = pos?.coords?.latitude;
    const lng = pos?.coords?.longitude;
    if (typeof lat !== 'number' || typeof lng !== 'number') return null;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    return { latitude: lat, longitude: lng };
  } catch {
    return null;
  }
}

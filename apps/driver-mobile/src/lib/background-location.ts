/**
 * background-location.ts — keeps the driver reachable while the app is
 * backgrounded.
 *
 * Android freezes background apps (Honor/Huawei especially), which drops the
 * driver's socket and removes it from matching. Starting a location update
 * task with a foreground-service notification keeps the process alive and
 * streams positions to the backend through the same socket singleton.
 */
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { initHeadlessDriverSocket, reportDriverLocation } from '../store/driver-store';

export const DRIVER_LOCATION_TASK = 'ubercole-driver-location';

// F12: guard against re-initializing the socket on every GPS fix (the socket
// singleton is already listener-guarded; only startup in a dead runtime needs
// this).
let _headlessInitStarted = false;

function ensureHeadlessSocket(): void {
  if (_headlessInitStarted) return;
  _headlessInitStarted = true;
  void initHeadlessDriverSocket().catch(() => {
    _headlessInitStarted = false;
  });
}

TaskManager.defineTask(DRIVER_LOCATION_TASK, ({ data, error }) => {
  if (error) return;
  const locations = (data as { locations?: Location.LocationObject[] } | undefined)?.locations;
  const loc = locations?.[0];
  if (loc) {
    // After process death the headless task runs in a fresh JS runtime where
    // the root layout never ran; ensure the socket connects with a valid JWT
    // once, then stream each fix.
    ensureHeadlessSocket();
    reportDriverLocation(loc.coords.latitude, loc.coords.longitude);
  }
});

/** Start the foreground-service location stream (driver went online).
 *  Foreground permission is sufficient — asking for background permission too
 *  blocked drivers on devices that grant only foreground location (F12). */
export async function startDriverTracking(): Promise<boolean> {
  const fg = await Location.requestForegroundPermissionsAsync();
  if (fg.status !== 'granted') return false;
  const already = await Location.hasStartedLocationUpdatesAsync(DRIVER_LOCATION_TASK).catch(() => false);
  if (already) return true;
  await Location.startLocationUpdatesAsync(DRIVER_LOCATION_TASK, {
    accuracy: Location.Accuracy.Balanced,
    timeInterval: 5000,
    distanceInterval: 10,
    pausesUpdatesAutomatically: false,
    foregroundService: {
      notificationTitle: 'UberCole Driver',
      notificationBody: 'You are online and receiving ride requests',
      notificationColor: '#FB2576',
    },
  });
  return true;
}

/** Stop the stream (driver went offline / signed out). */
export async function stopDriverTracking(): Promise<void> {
  const started = await Location.hasStartedLocationUpdatesAsync(DRIVER_LOCATION_TASK).catch(() => false);
  if (started) await Location.stopLocationUpdatesAsync(DRIVER_LOCATION_TASK);
}

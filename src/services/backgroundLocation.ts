import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';

/**
 * Background GPS for recording rides. The task is defined when this module is
 * loaded (it is imported from index.ts), as TaskManager requires: when iOS wakes
 * the app in the background no component is mounted yet.
 */
export const RIDE_LOCATION_TASK = 'moto-routes-ride-location';

type RideLocationListener = (locations: Location.LocationObject[]) => void;

const listeners = new Set<RideLocationListener>();
let updatesQueue: Promise<void> = Promise.resolve();

function isLocationObject(value: unknown): value is Location.LocationObject {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const location = value as Record<string, unknown>;
  if (typeof location.timestamp !== 'number' || !Number.isFinite(location.timestamp)) {
    return false;
  }
  const coords = location.coords;
  if (typeof coords !== 'object' || coords === null) {
    return false;
  }
  const { latitude, longitude } = coords as Record<string, unknown>;
  return (
    typeof latitude === 'number' && Number.isFinite(latitude) &&
    latitude >= -90 && latitude <= 90 &&
    typeof longitude === 'number' && Number.isFinite(longitude) &&
    longitude >= -180 && longitude <= 180
  );
}

/** Keeps the valid locations of a task payload, oldest first. */
export function extractRideLocations(data: unknown): Location.LocationObject[] {
  if (typeof data !== 'object' || data === null) {
    return [];
  }
  const { locations } = data as Record<string, unknown>;
  if (!Array.isArray(locations)) {
    return [];
  }
  return locations
    .filter(isLocationObject)
    .sort((first, second) => first.timestamp - second.timestamp);
}

TaskManager.defineTask<unknown>(RIDE_LOCATION_TASK, async ({ data, error }) => {
  // Errors here are transient GPS failures; the next update will retry.
  if (error) {
    return;
  }
  const locations = extractRideLocations(data);
  if (locations.length === 0) {
    return;
  }
  for (const listener of listeners) {
    listener(locations);
  }
});

/** Receives every batch of background locations until the returned function is called. */
export function subscribeToRideLocations(listener: RideLocationListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Asks for "Always" location access: in the welcome and when the rider taps Iniciar.
 * Returns false if foreground access is missing or the rider does not allow it.
 * Android needs no "Always": the ride runs as a foreground service with its
 * notification, which keeps the location with "While using the app".
 */
export async function requestRideBackgroundPermission(): Promise<boolean> {
  const foreground = await Location.getForegroundPermissionsAsync();
  if (!foreground.granted) {
    return false;
  }
  if (Platform.OS === 'android') {
    return true;
  }
  const background = await Location.requestBackgroundPermissionsAsync();
  return background.granted;
}

/**
 * Welcome screen "PERMITIR UBICACIÓN": first "While Using the App", then
 * "Always", as iOS expects. Never throws; a denial just means the rider is
 * asked again (and warned) when tapping Iniciar.
 */
export async function requestWelcomeLocationPermissions(): Promise<void> {
  try {
    const foreground = await Location.requestForegroundPermissionsAsync();
    if (foreground.granted) {
      await requestRideBackgroundPermission();
    }
  } catch {
    // The app works without it until Iniciar, which explains what is missing.
  }
}

/** Start and stop calls run one after another so a late stop never cancels a new start. */
function enqueue(operation: () => Promise<void>): Promise<void> {
  const queued = updatesQueue.then(operation);
  updatesQueue = queued.then(() => undefined, () => undefined);
  return queued;
}

let continuousUpdates = false;

/**
 * A group ride needs a position even when the bike stands still (a sign of
 * life for the group every minute); with the usual 5 m filter iOS sends none.
 * Takes effect the next time updates start.
 */
export function setContinuousRideUpdates(enabled: boolean): void {
  continuousUpdates = enabled;
}

/** Starts background location updates for a ride; does nothing if already running. */
export function startRideLocationUpdates(): Promise<void> {
  return enqueue(async () => {
    if (await Location.hasStartedLocationUpdatesAsync(RIDE_LOCATION_TASK)) {
      return;
    }
    await Location.startLocationUpdatesAsync(RIDE_LOCATION_TASK, {
      accuracy: Location.Accuracy.BestForNavigation,
      activityType: Location.ActivityType.AutomotiveNavigation,
      distanceInterval: continuousUpdates ? 0 : 5,
      timeInterval: 3000,
      pausesUpdatesAutomatically: false,
      showsBackgroundLocationIndicator: true,
      // Android only: the foreground service's notification says what the location is for.
      foregroundService: {
        notificationTitle: 'MotoRoutes está grabando tu salida',
        notificationBody: continuousUpdates
          ? 'La ubicación se usa para grabar la ruta y compartir tu posición con tu grupo.'
          : 'La ubicación se usa para seguir grabando la ruta.',
      },
    });
  });
}

/** Stops background location updates if they are running. */
export function stopRideLocationUpdates(): Promise<void> {
  return enqueue(async () => {
    if (await Location.hasStartedLocationUpdatesAsync(RIDE_LOCATION_TASK)) {
      await Location.stopLocationUpdatesAsync(RIDE_LOCATION_TASK);
    }
  });
}

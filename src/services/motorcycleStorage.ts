import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Motorcycle } from '../types/motorcycle';
import { partitionAndQuarantine } from './quarantineStorage';
import { requestNotificationSync } from './notifications/notificationSync';

const MOTORCYCLES_STORAGE_KEY = '@moto-routes/motorcycles';
let motorcyclesWriteQueue: Promise<void> = Promise.resolve();

function isMotorcycle(value: unknown): value is Motorcycle {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const motorcycle = value as Record<string, unknown>;
  return (
    typeof motorcycle.id === 'string' &&
    typeof motorcycle.brand === 'string' &&
    typeof motorcycle.model === 'string' &&
    typeof motorcycle.year === 'number' &&
    Number.isInteger(motorcycle.year) &&
    typeof motorcycle.plate === 'string' &&
    typeof motorcycle.odometerKm === 'number' &&
    Number.isFinite(motorcycle.odometerKm) &&
    motorcycle.odometerKm >= 0
  );
}

/**
 * Loads saved motorcycles from local storage. Invalid motorcycles are moved to
 * the quarantine key; an unreadable blob still throws.
 */
export async function getSavedMotorcycles(): Promise<Motorcycle[]> {
  const storedMotorcycles = await AsyncStorage.getItem(MOTORCYCLES_STORAGE_KEY);
  if (storedMotorcycles === null) {
    return [];
  }

  let parsedMotorcycles: unknown;
  try {
    parsedMotorcycles = JSON.parse(storedMotorcycles);
  } catch (error) {
    throw new Error('El garaje guardado no es válido.', { cause: error });
  }

  if (!Array.isArray(parsedMotorcycles)) {
    throw new Error('El garaje contiene datos de motos no válidos.');
  }

  return partitionAndQuarantine(MOTORCYCLES_STORAGE_KEY, parsedMotorcycles, isMotorcycle);
}

function updateMotorcycles(
  update: (motorcycles: Motorcycle[]) => Motorcycle[],
): Promise<void> {
  const operation = motorcyclesWriteQueue.then(async () => {
    const motorcycles = await getSavedMotorcycles();
    await AsyncStorage.setItem(MOTORCYCLES_STORAGE_KEY, JSON.stringify(update(motorcycles)));
  });
  motorcyclesWriteQueue = operation.then(() => undefined, () => undefined);
  // A renamed or deleted motorcycle changes its notices.
  return operation.then(() => {
    void requestNotificationSync();
  });
}

/**
 * Saves a motorcycle locally. An edited motorcycle keeps its place in the list;
 * a new one goes first.
 */
export async function saveMotorcycle(motorcycle: Motorcycle): Promise<void> {
  if (!isMotorcycle(motorcycle)) {
    throw new Error('La moto no contiene datos válidos.');
  }
  await updateMotorcycles((motorcycles) =>
    motorcycles.some((savedMotorcycle) => savedMotorcycle.id === motorcycle.id)
      ? motorcycles.map((savedMotorcycle) =>
          savedMotorcycle.id === motorcycle.id ? motorcycle : savedMotorcycle,
        )
      : [motorcycle, ...motorcycles],
  );
}

/**
 * Adds a ride's distance to a motorcycle's odometer (rounded to 0.1 km).
 * Resolves to false if the motorcycle is no longer in the garage.
 */
export async function addMotorcycleDistance(
  motorcycleId: string,
  distanceKm: number,
): Promise<boolean> {
  if (!Number.isFinite(distanceKm) || distanceKm < 0) {
    throw new Error('La distancia de la rodada no es válida.');
  }
  let found = false;
  await updateMotorcycles((motorcycles) =>
    motorcycles.map((motorcycle) => {
      if (motorcycle.id !== motorcycleId) {
        return motorcycle;
      }
      found = true;
      return {
        ...motorcycle,
        odometerKm: Math.round((motorcycle.odometerKm + distanceKm) * 10) / 10,
      };
    }),
  );
  return found;
}

/**
 * A refuel with a higher odometer than the motorcycle's: the motorcycle takes it
 * (rounded to 0.1 km). Never lowers it. Resolves to true if it changed.
 */
export async function raiseMotorcycleOdometer(motorcycleId: string, odometerKm: number): Promise<boolean> {
  if (!Number.isFinite(odometerKm) || odometerKm < 0) {
    throw new Error('El odómetro no es válido.');
  }
  let raised = false;
  await updateMotorcycles((motorcycles) =>
    motorcycles.map((motorcycle) => {
      if (motorcycle.id !== motorcycleId || odometerKm <= motorcycle.odometerKm) {
        return motorcycle;
      }
      raised = true;
      return { ...motorcycle, odometerKm: Math.round(odometerKm * 10) / 10 };
    }),
  );
  return raised;
}

/** Removes a saved motorcycle by ID from local storage. */
export async function deleteMotorcycle(motorcycleId: string): Promise<void> {
  await updateMotorcycles((motorcycles) =>
    motorcycles.filter((motorcycle) => motorcycle.id !== motorcycleId),
  );
}

// ---- Motorcycle in use ----

const ACTIVE_MOTORCYCLE_STORAGE_KEY = '@moto-routes/active-motorcycle';
let activeMotorcycleWriteQueue: Promise<void> = Promise.resolve();

/**
 * ID of the motorcycle in use, as stored. It may point to a deleted motorcycle:
 * use resolveActiveMotorcycleId (src/utils/activeMotorcycle.ts) with the garage.
 */
export async function getActiveMotorcycleId(): Promise<string | null> {
  const storedId = await AsyncStorage.getItem(ACTIVE_MOTORCYCLE_STORAGE_KEY);
  return typeof storedId === 'string' && storedId.length > 0 ? storedId : null;
}

/** Stores which motorcycle is in use. Writes run in call order, so the last choice wins. */
export function setActiveMotorcycleId(motorcycleId: string): Promise<void> {
  if (typeof motorcycleId !== 'string' || motorcycleId.length === 0) {
    return Promise.reject(new Error('La moto en uso no es válida.'));
  }
  const operation = activeMotorcycleWriteQueue.then(() =>
    AsyncStorage.setItem(ACTIVE_MOTORCYCLE_STORAGE_KEY, motorcycleId),
  );
  activeMotorcycleWriteQueue = operation.then(() => undefined, () => undefined);
  return operation;
}

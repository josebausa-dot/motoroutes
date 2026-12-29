import AsyncStorage from '@react-native-async-storage/async-storage';
import type { RoadHazard } from '../types/roadHazard';
import type { Coordinate } from '../types/route';
import { createExampleHazards, EXAMPLE_HAZARD_PREFIX } from '../utils/roadHazards';
import { partitionAndQuarantine } from './quarantineStorage';

const STORAGE_KEY = '@moto-routes/road-hazards';
let writeQueue: Promise<void> = Promise.resolve();

function isRoadHazard(value: unknown): value is RoadHazard {
  if (typeof value !== 'object' || value === null) return false;
  const hazard = value as Record<string, unknown>;
  return typeof hazard.id === 'string' && hazard.id.length > 0 &&
    (hazard.type === 'radar' || hazard.type === 'gravel' ||
      hazard.type === 'roadwork' || hazard.type === 'police') &&
    typeof hazard.title === 'string' && hazard.title.trim().length > 0 &&
    typeof hazard.latitude === 'number' && Number.isFinite(hazard.latitude) &&
    hazard.latitude >= -90 && hazard.latitude <= 90 &&
    typeof hazard.longitude === 'number' && Number.isFinite(hazard.longitude) &&
    hazard.longitude >= -180 && hazard.longitude <= 180 &&
    typeof hazard.createdAt === 'string' && Number.isFinite(Date.parse(hazard.createdAt));
}

async function readHazards(): Promise<RoadHazard[] | null> {
  const stored = await AsyncStorage.getItem(STORAGE_KEY);
  if (stored === null) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(stored);
  } catch (error) {
    throw new Error('Los avisos guardados no son válidos.', { cause: error });
  }
  if (!Array.isArray(parsed)) {
    throw new Error('Los avisos guardados contienen datos no válidos.');
  }
  // Invalid hazards go to the quarantine key; the valid ones keep loading.
  return partitionAndQuarantine(STORAGE_KEY, parsed, isRoadHazard);
}

function updateHazards(update: (hazards: RoadHazard[] | null) => RoadHazard[]): Promise<RoadHazard[]> {
  const operation = writeQueue.then(async () => {
    const updated = update(await readHazards());
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    return updated;
  });
  writeQueue = operation.then(() => undefined, () => undefined);
  return operation;
}

/**
 * Loads local hazards. In development, clearly labelled examples are created on
 * first use; in production none are created and any stored ones are removed.
 */
export function loadRoadHazards(
  initialLocation: Coordinate,
  includeExamples: boolean = __DEV__,
): Promise<RoadHazard[]> {
  return updateHazards((hazards) => {
    if (hazards === null) {
      return includeExamples ? createExampleHazards(initialLocation) : [];
    }
    return includeExamples
      ? hazards
      : hazards.filter((hazard) => !hazard.id.startsWith(EXAMPLE_HAZARD_PREFIX));
  });
}

/** Saves a reported hazard without overwriting concurrent changes. */
export function saveRoadHazard(hazard: RoadHazard): Promise<RoadHazard[]> {
  if (!isRoadHazard(hazard)) throw new Error('El aviso no contiene datos válidos.');
  return updateHazards((hazards) => {
    if (hazards === null) throw new Error('Los avisos aún no se han cargado.');
    return [hazard, ...hazards.filter((item) => item.id !== hazard.id)];
  });
}

/** Deletes a hazard, including a dismissed example, from local storage. */
export function deleteRoadHazard(id: string): Promise<RoadHazard[]> {
  return updateHazards((hazards) => {
    if (hazards === null) throw new Error('Los avisos aún no se han cargado.');
    return hazards.filter((hazard) => hazard.id !== id);
  });
}

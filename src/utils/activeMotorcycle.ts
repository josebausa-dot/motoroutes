import type { Motorcycle } from '../types/motorcycle';

/**
 * Which motorcycle is in use: the stored one while it is still in the garage;
 * otherwise the first one (so with a single motorcycle, that one). Null with an
 * empty garage.
 */
export function resolveActiveMotorcycleId(
  motorcycles: readonly Motorcycle[],
  storedId: string | null,
): string | null {
  if (storedId !== null && motorcycles.some((motorcycle) => motorcycle.id === storedId)) {
    return storedId;
  }
  return motorcycles[0]?.id ?? null;
}

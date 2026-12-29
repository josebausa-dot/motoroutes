import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { getSavedMotorcycles } from '../../../services/motorcycleStorage';
import { getSavedRoutes } from '../../../services/rideStorage';
import type { RecordedRoute } from '../../../types/route';

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

/**
 * Saved rides (newest first) and the model of each garage motorcycle, reloaded
 * each time Rodadas gains focus (also after deleting a ride in its detail).
 */
export function useRides() {
  const [rides, setRides] = useState<RecordedRoute[]>([]);
  const [motorcycleModels, setMotorcycleModels] = useState<ReadonlyMap<string, string>>(new Map());
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isActive: () => boolean = () => true) => {
    setIsLoading(true);
    setError(null);
    try {
      const [savedRides, motorcycles] = await Promise.all([
        getSavedRoutes(),
        // The history still shows if only the motorcycle names cannot be read.
        getSavedMotorcycles().catch(() => []),
      ]);
      if (isActive()) {
        setRides([...savedRides].sort((first, second) => Date.parse(second.date) - Date.parse(first.date)));
        setMotorcycleModels(new Map(motorcycles.map((motorcycle) => [motorcycle.id, motorcycle.model])));
      }
    } catch (loadError) {
      if (isActive()) setError(errorMessage(loadError, 'No se pudieron cargar las rodadas guardadas.'));
    } finally {
      if (isActive()) setIsLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      let isActive = true;
      void load(() => isActive);
      return () => {
        isActive = false;
      };
    }, [load]),
  );

  return {
    rides,
    motorcycleModels,
    totalDistanceKm: rides.reduce((total, ride) => total + ride.distanceKm, 0),
    isLoading,
    error,
    reload: () => void load(),
  };
}

import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import {
  getActiveMotorcycleId,
  getSavedMotorcycles,
  setActiveMotorcycleId,
} from '../../../services/motorcycleStorage';
import type { Motorcycle } from '../../../types/motorcycle';
import { resolveActiveMotorcycleId } from '../../../utils/activeMotorcycle';

/**
 * Garage motorcycles, reloaded each time Salida gains focus, and the one chosen
 * for the ride: by default the motorcycle in use; choosing another one here
 * makes it the motorcycle in use.
 */
export function useTrackerMotorcycles() {
  const [motorcycles, setMotorcycles] = useState<Motorcycle[]>([]);
  const [selectedMotorcycleId, setSelectedMotorcycleId] = useState<string | null>(null);
  const [motorcycleError, setMotorcycleError] = useState<string | null>(null);
  const [hasLoaded, setHasLoaded] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let isActive = true;

      const loadMotorcycles = async () => {
        setMotorcycleError(null);
        try {
          const [savedMotorcycles, storedActiveId] = await Promise.all([
            getSavedMotorcycles(),
            getActiveMotorcycleId().catch(() => null),
          ]);
          if (isActive) {
            setMotorcycles(savedMotorcycles);
            setHasLoaded(true);
            // The garage may have changed the motorcycle in use: follow it.
            setSelectedMotorcycleId(resolveActiveMotorcycleId(savedMotorcycles, storedActiveId));
          }
        } catch (error) {
          if (isActive) {
            setMotorcycleError(
              error instanceof Error
                ? error.message
                : 'No se pudieron cargar las motos del garaje.',
            );
          }
        }
      };

      void loadMotorcycles();
      return () => {
        isActive = false;
      };
    }, []),
  );

  const selectMotorcycle = (motorcycleId: string) => {
    setSelectedMotorcycleId(motorcycleId);
    setActiveMotorcycleId(motorcycleId).catch(() => {
      setMotorcycleError('No se pudo guardar la moto en uso. Se usará solo en esta salida.');
    });
  };

  const selectedMotorcycle =
    motorcycles.find((motorcycle) => motorcycle.id === selectedMotorcycleId) ?? null;

  return {
    motorcycles,
    /** Loaded and empty: Salida offers to add a motorcycle in Garaje. */
    garageEmpty: hasLoaded && motorcycles.length === 0,
    motorcycleError,
    selectedMotorcycle,
    selectedMotorcycleId,
    setSelectedMotorcycleId: selectMotorcycle,
  };
}

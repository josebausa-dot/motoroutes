import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { getAllMaintenance } from '../../../services/maintenanceStorage';
import { getActiveMotorcycleId, getSavedMotorcycles } from '../../../services/motorcycleStorage';
import { maintenanceAlerts } from '../../../utils/maintenance';
import { getMotorcycleYearStats, type MotorcycleYearStats } from '../../../services/rideStorage';
import type { Motorcycle } from '../../../types/motorcycle';
import { resolveActiveMotorcycleId } from '../../../utils/activeMotorcycle';

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

/**
 * Garage list and the motorcycle in use, reloaded each time the tab (or the
 * list, after closing the motorcycle form) gains focus. Editing, deleting and
 * choosing the motorcycle in use happen in the MotorcycleForm screen. Also
 * this year's figures of the motorcycle in use (null if they cannot be read).
 */
export function useGarage() {
  const [motorcycles, setMotorcycles] = useState<Motorcycle[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [yearStats, setYearStats] = useState<MotorcycleYearStats | null>(null);
  /** The most urgent maintenance notice of each motorcycle ("Aceite y filtro: faltan 480 km"). */
  const [notices, setNotices] = useState<ReadonlyMap<string, string>>(new Map());
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isActive: () => boolean = () => true) => {
    setIsLoading(true);
    setError(null);
    try {
      const [savedMotorcycles, storedActiveId] = await Promise.all([
        getSavedMotorcycles(),
        // The garage still shows if only the motorcycle in use cannot be read.
        getActiveMotorcycleId().catch(() => null),
      ]);
      const resolvedActiveId = resolveActiveMotorcycleId(savedMotorcycles, storedActiveId);
      // The garage still shows if only the figures cannot be read.
      const stats = resolvedActiveId ? await getMotorcycleYearStats(resolvedActiveId).catch(() => null) : null;
      // Neither do the maintenance notices.
      const maintenance = await getAllMaintenance().catch(() => ({ tasks: [], papers: [] }));
      const now = new Date();
      const nextNotices = new Map<string, string>();
      for (const motorcycle of savedMotorcycles) {
        const [first] = maintenanceAlerts(
          maintenance.tasks.filter((task) => task.motorcycleId === motorcycle.id),
          maintenance.papers.find((papers) => papers.motorcycleId === motorcycle.id) ?? null,
          motorcycle.odometerKm,
          now,
        );
        if (first) nextNotices.set(motorcycle.id, first);
      }
      if (isActive()) {
        setMotorcycles(savedMotorcycles);
        setActiveId(resolvedActiveId);
        setYearStats(stats);
        setNotices(nextNotices);
      }
    } catch (loadError) {
      if (isActive()) setError(errorMessage(loadError, 'No se pudieron cargar las motos del garaje.'));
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
    motorcycles,
    activeId,
    yearStats,
    notices,
    isLoading,
    error,
    reload: () => void load(),
  };
}

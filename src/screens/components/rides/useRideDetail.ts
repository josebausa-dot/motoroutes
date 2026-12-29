import { useEffect, useState } from 'react';
import { getSavedMotorcycles } from '../../../services/motorcycleStorage';
import { deleteRoute, getSavedRoute } from '../../../services/rideStorage';
import type { Motorcycle } from '../../../types/motorcycle';
import type { RecordedRoute } from '../../../types/route';

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

/**
 * One saved ride and its motorcycle, loaded by ID. Deleting asks first (B5) in
 * a HUD dialog (`confirmVisible`) and then calls onDeleted.
 */
export function useRideDetail(rideId: string, onDeleted: () => void) {
  const [ride, setRide] = useState<RecordedRoute | null>(null);
  const [motorcycle, setMotorcycle] = useState<Motorcycle | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmVisible, setConfirmVisible] = useState(false);

  useEffect(() => {
    let isActive = true;
    const load = async () => {
      try {
        const saved = await getSavedRoute(rideId);
        if (!isActive) return;
        if (!saved) {
          setError('No se encontró la rodada. Puede que se haya eliminado.');
          return;
        }
        setRide(saved);
        if (saved.motorcycleId) {
          const motorcycles = await getSavedMotorcycles().catch(() => []);
          if (isActive) setMotorcycle(motorcycles.find((item) => item.id === saved.motorcycleId) ?? null);
        }
      } catch (loadError) {
        if (isActive) setError(errorMessage(loadError, 'No se pudo cargar la rodada.'));
      } finally {
        if (isActive) setIsLoading(false);
      }
    };
    void load();
    return () => {
      isActive = false;
    };
  }, [rideId]);

  const deleteRide = async (id: string) => {
    setIsDeleting(true);
    setError(null);
    try {
      await deleteRoute(id);
      onDeleted();
    } catch (deleteError) {
      setError(errorMessage(deleteError, 'No se pudo eliminar la rodada.'));
      setIsDeleting(false);
    }
  };

  const askDelete = () => {
    if (ride) setConfirmVisible(true);
  };
  const cancelDelete = () => setConfirmVisible(false);
  const confirmDelete = () => {
    setConfirmVisible(false);
    if (ride) void deleteRide(ride.id);
  };

  return { ride, motorcycle, isLoading, isDeleting, error, confirmVisible, askDelete, cancelDelete, confirmDelete };
}

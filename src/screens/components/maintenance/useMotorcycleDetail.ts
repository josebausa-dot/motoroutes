import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useState } from 'react';
import { getSavedMotorcycles } from '../../../services/motorcycleStorage';
import {
  completeMaintenanceTask,
  getFuelLogs,
  loadMotorcycleMaintenance,
} from '../../../services/maintenanceStorage';
import type { FuelLog, MaintenanceTask, MotorcyclePapers } from '../../../types/maintenance';
import type { Motorcycle } from '../../../types/motorcycle';

export interface MotorcycleDetailState {
  /** undefined while loading; null if the motorcycle is no longer in the garage. */
  motorcycle: Motorcycle | null | undefined;
  tasks: MaintenanceTask[];
  papers: MotorcyclePapers | null;
  fuelLogs: FuelLog[];
  error: string | null;
}

const initial: MotorcycleDetailState = { motorcycle: undefined, tasks: [], papers: null, fuelLogs: [], error: null };

/**
 * A motorcycle with its tasks, papers and refuels, reloaded each time the screen
 * gains focus (also after closing a form). The first time it creates the default tasks.
 */
export function useMotorcycleDetail(motorcycleId: string) {
  const [state, setState] = useState<MotorcycleDetailState>(initial);

  const load = useCallback(async (isActive: () => boolean = () => true) => {
    try {
      const motorcycle = (await getSavedMotorcycles()).find((saved) => saved.id === motorcycleId) ?? null;
      if (!motorcycle) {
        if (isActive()) setState({ ...initial, motorcycle: null });
        return;
      }
      const [maintenance, fuelLogs] = await Promise.all([
        loadMotorcycleMaintenance(motorcycle.id, motorcycle.odometerKm),
        getFuelLogs(motorcycle.id),
      ]);
      if (isActive()) setState({ motorcycle, tasks: maintenance.tasks, papers: maintenance.papers, fuelLogs, error: null });
    } catch (loadError) {
      if (isActive()) {
        setState((current) => ({
          ...current,
          motorcycle: current.motorcycle ?? null,
          error: loadError instanceof Error ? loadError.message : 'No se pudo cargar la moto.',
        }));
      }
    }
  }, [motorcycleId]);

  useFocusEffect(
    useCallback(() => {
      let isActive = true;
      void load(() => isActive);
      return () => {
        isActive = false;
      };
    }, [load]),
  );

  /** "Hecho": the task starts again from the motorcycle's odometer today. */
  const completeTask = useCallback(async (taskId: string) => {
    const odometerKm = state.motorcycle?.odometerKm;
    if (odometerKm === undefined) return;
    try {
      await completeMaintenanceTask(taskId, odometerKm);
      await load();
    } catch {
      setState((current) => ({ ...current, error: 'No se pudo marcar la tarea como hecha.' }));
    }
  }, [load, state.motorcycle?.odometerKm]);

  return { ...state, completeTask, reload: () => void load() };
}

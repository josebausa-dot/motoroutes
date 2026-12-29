import { useEffect, useState } from 'react';
import {
  completeMaintenanceTask,
  deleteMaintenanceTask,
  loadMotorcycleMaintenance,
  newId,
  saveMaintenanceTask,
} from '../../../services/maintenanceStorage';
import { askForNotifications } from '../../../services/notifications/notificationPrimer';
import { getSavedMotorcycles } from '../../../services/motorcycleStorage';
import { parseDecimal } from '../../../shared/lib/format';
import type { MaintenanceTask } from '../../../types/maintenance';

export interface TaskFields {
  name: string;
  intervalKm: string;
  intervalMonths: string;
  lastDoneKm: string;
  lastDoneDate: Date;
}

/** A whole number above zero, or null when the field is empty; undefined if it is not valid. */
function optionalPositive(text: string): number | null | undefined {
  if (text.trim() === '') return null;
  const value = parseDecimal(text);
  return value !== null && value > 0 ? Math.round(value) : undefined;
}

/**
 * Add a task of the rider's own or edit one (default ones too): name, every how
 * many km and/or months, and when it was last done. Editing can also mark it done
 * today or delete it.
 */
export function useTaskForm(motorcycleId: string, taskId: string | undefined, onDone: () => void) {
  const [fields, setFields] = useState<TaskFields>(() => ({ name: '', intervalKm: '', intervalMonths: '', lastDoneKm: '', lastDoneDate: new Date() }));
  const [original, setOriginal] = useState<MaintenanceTask | null>(null);
  const [odometerKm, setOdometerKm] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const motorcycle = (await getSavedMotorcycles()).find((saved) => saved.id === motorcycleId);
        if (!motorcycle) throw new Error('missing');
        const { tasks } = await loadMotorcycleMaintenance(motorcycleId, motorcycle.odometerKm);
        const task = taskId ? tasks.find((saved) => saved.id === taskId) ?? null : null;
        if (!active) return;
        setOdometerKm(motorcycle.odometerKm);
        setOriginal(task);
        setFields(task
          ? {
              name: task.name,
              intervalKm: task.intervalKm === null ? '' : String(task.intervalKm),
              intervalMonths: task.intervalMonths === null ? '' : String(task.intervalMonths),
              lastDoneKm: String(Math.round(task.lastDoneKm)),
              lastDoneDate: new Date(task.lastDoneDate),
            }
          : (current) => ({ ...current, lastDoneKm: String(Math.round(motorcycle.odometerKm)) }));
      } catch {
        if (active) setError('No se pudo cargar la tarea.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [motorcycleId, taskId]);

  const update = <K extends keyof TaskFields>(key: K, value: TaskFields[K]) =>
    setFields((current) => ({ ...current, [key]: value }));

  const run = async (action: () => Promise<void>, failure: string) => {
    setSaving(true);
    setError(null);
    try {
      await action();
      onDone();
    } catch {
      setError(failure);
      setSaving(false);
    }
  };

  const save = () => {
    const name = fields.name.trim();
    const intervalKm = optionalPositive(fields.intervalKm);
    const intervalMonths = optionalPositive(fields.intervalMonths);
    const lastDoneKm = parseDecimal(fields.lastDoneKm);
    if (!name) return setError('Escribe el nombre de la tarea.');
    if (intervalKm === undefined || intervalMonths === undefined) return setError('Los intervalos deben ser números mayores que cero.');
    if (intervalKm === null && intervalMonths === null) return setError('Pon cada cuántos km, cada cuántos meses o las dos cosas.');
    if (lastDoneKm === null) return setError('Escribe los km de la última vez.');
    const task: MaintenanceTask = {
      id: original?.id ?? newId(),
      motorcycleId,
      name: name.slice(0, 40),
      intervalKm,
      intervalMonths,
      lastDoneKm,
      lastDoneDate: fields.lastDoneDate.toISOString(),
    };
    void run(async () => {
      await saveMaintenanceTask(task);
      // A task by months has a date to remember: the moment to offer the notices.
      if (intervalMonths !== null) void askForNotifications('dates');
    }, 'No se pudo guardar la tarea.');
  };

  return {
    fields,
    update,
    loading,
    saving,
    error,
    isEdit: original !== null,
    odometerKm,
    save,
    markDone: () => {
      if (original && odometerKm !== null) void run(() => completeMaintenanceTask(original.id, odometerKm), 'No se pudo marcar como hecha.');
    },
    remove: () => {
      if (original) void run(() => deleteMaintenanceTask(original.id), 'No se pudo eliminar la tarea.');
    },
  };
}

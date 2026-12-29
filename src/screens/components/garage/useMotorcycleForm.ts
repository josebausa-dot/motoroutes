import { useEffect, useState } from 'react';
import { Alert } from 'react-native';
import {
  deleteMotorcycle,
  getActiveMotorcycleId,
  getSavedMotorcycles,
  saveMotorcycle,
  setActiveMotorcycleId,
} from '../../../services/motorcycleStorage';
import { countMotorcycleRecords, deleteMotorcycleRecords } from '../../../services/maintenanceStorage';
import type { Motorcycle } from '../../../types/motorcycle';
import { resolveActiveMotorcycleId } from '../../../utils/activeMotorcycle';

export interface MotorcycleForm {
  brand: string;
  model: string;
  year: string;
  plate: string;
  odometerKm: string;
}

const emptyForm: MotorcycleForm = { brand: '', model: '', year: '', plate: '', odometerKm: '0' };

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

/** A new, unique motorcycle ID. */
export function newMotorcycleId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Checks the form and builds the motorcycle, or returns the problem to show. */
export function motorcycleFromForm(form: MotorcycleForm, id: string): Motorcycle | string {
  const brand = form.brand.trim();
  const model = form.model.trim();
  const year = Number(form.year);
  const odometerKm = Number(form.odometerKm);
  if (!brand || !model) return 'Indica la marca y el modelo de la moto.';
  if (!Number.isInteger(year) || year < 1885 || year > new Date().getFullYear() + 1) {
    return 'Introduce un año de fabricación válido.';
  }
  if (!Number.isFinite(odometerKm) || odometerKm < 0) return 'Introduce un kilometraje válido.';
  return { id, brand, model, year, plate: form.plate.trim(), odometerKm };
}

/**
 * Add or edit a motorcycle. With an ID, the form starts with that motorcycle's
 * data (read from storage, so only the ID travels in the navigation params),
 * says whether it is the motorcycle in use, and can make it the one in use or
 * delete it (asking first, B5).
 */
/** `onDeleted` runs after deleting (back to the list: the motorcycle's detail is gone too). */
export function useMotorcycleForm(motorcycleId: string | undefined, onSaved: () => void, onDeleted: () => void = onSaved) {
  const [form, setForm] = useState<MotorcycleForm>(emptyForm);
  const [isLoading, setIsLoading] = useState(motorcycleId !== undefined);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [inUse, setInUse] = useState(false);
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    if (motorcycleId === undefined) return;
    let isActive = true;
    Promise.all([getSavedMotorcycles(), getActiveMotorcycleId().catch(() => null)])
      .then(([motorcycles, storedActiveId]) => {
        if (!isActive) return;
        setInUse(resolveActiveMotorcycleId(motorcycles, storedActiveId) === motorcycleId);
        const motorcycle = motorcycles.find((item) => item.id === motorcycleId);
        if (!motorcycle) {
          setError('No se encontró la moto. Puede que se haya eliminado.');
          return;
        }
        setForm({
          brand: motorcycle.brand,
          model: motorcycle.model,
          year: `${motorcycle.year}`,
          plate: motorcycle.plate,
          odometerKm: `${motorcycle.odometerKm}`,
        });
      })
      .catch((loadError: unknown) => {
        if (isActive) setError(errorMessage(loadError, 'No se pudo cargar la moto.'));
      })
      .finally(() => {
        if (isActive) setIsLoading(false);
      });
    return () => {
      isActive = false;
    };
  }, [motorcycleId]);

  const updateForm = (field: keyof MotorcycleForm, value: string) => {
    setForm((currentForm) => ({ ...currentForm, [field]: value }));
  };

  const save = async () => {
    const motorcycle = motorcycleFromForm(
      form,
      motorcycleId ?? newMotorcycleId(),
    );
    if (typeof motorcycle === 'string') {
      setError(motorcycle);
      return;
    }
    setIsSaving(true);
    setError(null);
    try {
      await saveMotorcycle(motorcycle);
      onSaved();
    } catch (saveError) {
      setError(errorMessage(saveError, 'No se pudo guardar la moto.'));
      setIsSaving(false);
    }
  };

  /** Makes this motorcycle the one in use (Salida picks it by default). */
  const markInUse = async () => {
    if (motorcycleId === undefined) return;
    setIsBusy(true);
    setError(null);
    try {
      await setActiveMotorcycleId(motorcycleId);
      setInUse(true);
    } catch (markError) {
      setError(errorMessage(markError, 'No se pudo marcar la moto en uso.'));
    } finally {
      setIsBusy(false);
    }
  };

  const remove = async () => {
    if (motorcycleId === undefined) return;
    setIsBusy(true);
    setError(null);
    try {
      await deleteMotorcycle(motorcycleId);
      // Its maintenance tasks, papers and refuels go with it.
      await deleteMotorcycleRecords(motorcycleId);
      // The garage then picks another motorcycle in use (see resolveActiveMotorcycleId).
      onDeleted();
    } catch (deleteError) {
      setError(errorMessage(deleteError, 'No se pudo eliminar la moto.'));
      setIsBusy(false);
    }
  };

  /** B5: deleting is irreversible, so it asks first, saying what goes with it. */
  const confirmDelete = async () => {
    if (motorcycleId === undefined) return;
    const name = `${form.brand} ${form.model}`.trim();
    const records = await countMotorcycleRecords(motorcycleId).catch(() => null);
    const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
    const extra = records && (records.tasks > 0 || records.fuelLogs > 0)
      ? `, con sus ${plural(records.tasks, 'tarea', 'tareas')} de mantenimiento y ${plural(records.fuelLogs, 'repostaje', 'repostajes')}`
      : '';
    Alert.alert(
      '¿Eliminar moto?',
      `La ${name} se borrará del garaje para siempre${extra}.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Eliminar', style: 'destructive', onPress: () => void remove() },
      ],
    );
  };

  return {
    form,
    updateForm,
    isLoading,
    isSaving: isSaving || isBusy,
    error,
    save,
    inUse,
    markInUse: () => void markInUse(),
    confirmDelete: () => void confirmDelete(),
  };
}

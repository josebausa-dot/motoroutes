import { useEffect, useState } from 'react';
import { deleteFuelLog, getFuelLogs, newId, saveFuelLog } from '../../../services/maintenanceStorage';
import { getSavedMotorcycles, raiseMotorcycleOdometer } from '../../../services/motorcycleStorage';
import { searchNearbyPois } from '../../../services/poiSearch';
import { formatDecimal, parseDecimal } from '../../../shared/lib/format';
import type { FuelLog } from '../../../types/maintenance';
import type { Coordinate } from '../../../types/route';
import { pricePerLiter } from '../../../utils/fuel';
import { calculateDistanceMeters } from '../../../utils/geo';

/** A station further than this is not "the one you are at": the field stays empty. */
export const NEARBY_STATION_METERS = 2000;

export interface FuelLogFields {
  liters: string;
  total: string;
  odometer: string;
  station: string;
  fullTank: boolean;
}

const EMPTY: FuelLogFields = { liters: '', total: '', odometer: '', station: '', fullTank: true };

/** "Repsol · Collado Villalba", the nearest fuel station within 2 km; null if none. */
export async function nearestStationName(here: Coordinate, signal?: AbortSignal): Promise<string | null> {
  const stations = await searchNearbyPois(here, 'fuel', signal);
  let best: { name: string; meters: number } | null = null;
  for (const station of stations) {
    const meters = calculateDistanceMeters(here, station.coordinate);
    if (meters <= NEARBY_STATION_METERS && (best === null || meters < best.meters)) {
      best = { name: station.locality ? `${station.name} · ${station.locality}` : station.name, meters };
    }
  }
  return best?.name ?? null;
}

/**
 * Figma "Repostar": litres and total (the € per litre comes from them), odometer
 * (the motorcycle's, editable), station (the nearest, editable) and full tank.
 * A higher odometer than the motorcycle's raises it.
 */
export function useFuelLogForm(motorcycleId: string, fuelLogId: string | undefined, here: Coordinate | null, onDone: () => void) {
  const [fields, setFields] = useState<FuelLogFields>(EMPTY);
  const [original, setOriginal] = useState<FuelLog | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stationTouched, setStationTouched] = useState(false);
  const [stationSuggested, setStationSuggested] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const [motorcycles, logs] = await Promise.all([getSavedMotorcycles(), getFuelLogs(motorcycleId)]);
        const motorcycle = motorcycles.find((saved) => saved.id === motorcycleId);
        const log = fuelLogId ? logs.find((saved) => saved.id === fuelLogId) ?? null : null;
        if (!active) return;
        setOriginal(log);
        // A new refuel keeps what is already there: the nearest station may arrive first.
        setFields((current) => log
          ? { liters: formatDecimal(log.liters, 2).replace(/,?0+$/, ''), total: formatDecimal(log.totalEuros, 2), odometer: String(Math.round(log.odometerKm)), station: log.station, fullTank: log.fullTank }
          : { ...current, odometer: current.odometer || (motorcycle ? String(Math.round(motorcycle.odometerKm)) : '') });
      } catch {
        if (active) setError('No se pudo cargar el repostaje.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [motorcycleId, fuelLogId]);

  // A new refuel: the nearest station, if there is a position and the rider has not typed one.
  const latitude = here?.latitude;
  const longitude = here?.longitude;
  useEffect(() => {
    if (fuelLogId || stationTouched || latitude === undefined || longitude === undefined) return;
    const controller = new AbortController();
    nearestStationName({ latitude, longitude }, controller.signal)
      .then((name) => {
        if (name && !controller.signal.aborted) {
          setFields((current) => (current.station ? current : { ...current, station: name }));
          setStationSuggested(true);
        }
      })
      .catch(() => undefined);
    return () => controller.abort();
    // Only once, with the first position: a moving rider does not change the field.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fuelLogId, latitude === undefined]);

  const liters = parseDecimal(fields.liters);
  const total = parseDecimal(fields.total);
  const price = liters !== null && total !== null ? pricePerLiter(liters, total) : null;

  const update = <K extends keyof FuelLogFields>(key: K, value: FuelLogFields[K]) => {
    if (key === 'station') {
      setStationTouched(true);
      setStationSuggested(false);
    }
    setFields((current) => ({ ...current, [key]: value }));
  };

  const save = async () => {
    const odometer = parseDecimal(fields.odometer);
    if (liters === null || liters <= 0 || liters > 100) return setError('Escribe los litros (por ejemplo 13,2).');
    if (total === null || total <= 0) return setError('Escribe el total en euros (por ejemplo 21,40).');
    if (odometer === null) return setError('Escribe los km del odómetro.');
    const log: FuelLog = {
      id: original?.id ?? newId(),
      motorcycleId,
      date: original?.date ?? new Date().toISOString(),
      liters,
      totalEuros: total,
      odometerKm: odometer,
      station: fields.station.trim(),
      fullTank: fields.fullTank,
    };
    setSaving(true);
    setError(null);
    try {
      await saveFuelLog(log);
      await raiseMotorcycleOdometer(motorcycleId, odometer);
      onDone();
    } catch {
      setError('No se pudo guardar el repostaje.');
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!original) return;
    setSaving(true);
    try {
      await deleteFuelLog(original.id);
      onDone();
    } catch {
      setError('No se pudo eliminar el repostaje.');
      setSaving(false);
    }
  };

  return {
    fields,
    update,
    price,
    loading,
    saving,
    error,
    isEdit: original !== null,
    stationSuggested,
    save: () => void save(),
    remove: () => void remove(),
  };
}

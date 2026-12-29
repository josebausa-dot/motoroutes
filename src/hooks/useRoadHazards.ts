import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as Speech from 'expo-speech';
import { deleteRoadHazard, loadRoadHazards, saveRoadHazard } from '../services/roadHazardStorage';
import type { RoadHazard, RoadHazardType } from '../types/roadHazard';
import type { Coordinate } from '../types/route';
import { getNearbyHazards, hazardTitles } from '../utils/roadHazards';

/** Manages locally saved road hazards and announces each entry into their proximity radius. */
export function useRoadHazards(location: Coordinate | null, isFocused: boolean) {
  const [hazards, setHazards] = useState<RoadHazard[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inside = useRef<Set<string>>(new Set());
  const busyRef = useRef(false);
  const mounted = useRef(false);
  const latestLocation = useRef(location);
  const nearby = useMemo(() => getNearbyHazards(hazards, location), [hazards, location]);
  const [acknowledgements, setAcknowledgements] = useState({
    nearby,
    ids: new Set<string>(),
  });
  let acknowledged = acknowledgements.ids;
  if (location && loaded && isFocused && acknowledgements.nearby !== nearby) {
    const currentIds = new Set(nearby.map(({ hazard }) => hazard.id));
    acknowledged = new Set([...acknowledged].filter((id) => currentIds.has(id)));
    setAcknowledgements({ nearby, ids: acknowledged });
  }
  const hasLocation = location !== null;
  const reportSpeechError = useCallback(() => {
    if (mounted.current) setError('No se pudo reproducir el aviso de voz.');
  }, []);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    latestLocation.current = location;
  }, [location]);

  useEffect(() => {
    const initialLocation = latestLocation.current;
    if (!hasLocation || !initialLocation || loaded) return;
    let active = true;
    loadRoadHazards(initialLocation).then((saved) => {
      if (active) {
        setHazards(saved);
        setLoaded(true);
        setError(null);
      }
    }).catch((loadError: unknown) => {
      if (active) {
        setError(loadError instanceof Error ? loadError.message : 'No se pudieron cargar los avisos.');
      }
    });
    return () => { active = false; };
  }, [hasLocation, loaded, loadAttempt]);

  useEffect(() => {
    if (!location || !loaded || !isFocused) return;
    const current = new Set(nearby.map(({ hazard }) => hazard.id));
    for (const { hazard } of nearby) {
      if (!inside.current.has(hazard.id)) {
        try {
          Speech.speak(`Atención, ${hazard.title} a menos de 500 metros.`, {
            language: 'es-ES',
            onError: reportSpeechError,
          });
        } catch {
          reportSpeechError();
        }
      }
    }
    inside.current = current;
  }, [nearby, location, loaded, isFocused, reportSpeechError]);

  const report = useCallback(async (type: RoadHazardType): Promise<boolean> => {
    if (!location) {
      setError('Se necesita una posición GPS actual para reportar un peligro.');
      return false;
    }
    if (!loaded || busyRef.current) return false;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    const now = new Date();
    const hazard: RoadHazard = {
      id: `${now.getTime()}-${Math.random().toString(36).slice(2)}`,
      type,
      title: hazardTitles[type],
      latitude: location.latitude,
      longitude: location.longitude,
      createdAt: now.toISOString(),
    };
    try {
      const updated = await saveRoadHazard(hazard);
      if (mounted.current) setHazards(updated);
      return true;
    } catch (saveError) {
      if (mounted.current) setError(saveError instanceof Error ? saveError.message : 'No se pudo guardar el aviso.');
      return false;
    } finally {
      busyRef.current = false;
      if (mounted.current) setBusy(false);
    }
  }, [loaded, location]);

  const remove = useCallback(async (id: string) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    try {
      const updated = await deleteRoadHazard(id);
      if (mounted.current) setHazards(updated);
    } catch (deleteError) {
      if (mounted.current) setError(deleteError instanceof Error ? deleteError.message : 'No se pudo eliminar el aviso.');
    } finally {
      busyRef.current = false;
      if (mounted.current) setBusy(false);
    }
  }, []);

  const confirm = useCallback((id: string) => {
    setAcknowledgements((previous) => ({ ...previous, ids: new Set([...previous.ids, id]) }));
  }, []);

  return {
    hazards,
    alert: nearby.find(({ hazard }) => !acknowledged.has(hazard.id)) ?? null,
    busy,
    confirm,
    error,
    loaded,
    remove,
    report,
    retryLoad: () => {
      setError(null);
      setLoadAttempt((attempt) => attempt + 1);
    },
  };
}

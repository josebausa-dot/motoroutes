import { useCallback, useEffect, useState } from 'react';
import {
  getLeanSnapshot,
  startLeanSensor,
  stopLeanSensor,
  subscribeToLean,
  type LeanSnapshot,
} from '../services/leanSensor';
import { getLeanMeasuringEnabled, setLeanMeasuringEnabled } from '../services/leanSettingsStorage';

/** The "Medir inclinación" setting of Controles de salida (on by default). */
export function useLeanSetting() {
  const [enabled, setEnabled] = useState(true);
  useEffect(() => {
    let active = true;
    getLeanMeasuringEnabled()
      .then((stored) => { if (active) setEnabled(stored); })
      .catch(() => undefined);
    return () => { active = false; };
  }, []);
  const change = useCallback((next: boolean) => {
    setEnabled(next);
    // If saving fails it still applies to this session.
    setLeanMeasuringEnabled(next).catch(() => undefined);
  }, []);
  return { enabled, setEnabled: change };
}

/**
 * The lean sensor is only on while a ride is recording with measuring enabled
 * (battery). Answers what Salida shows: status, current lean and maximums.
 */
export function useLeanAngle(recording: boolean, enabled: boolean): LeanSnapshot {
  const [snapshot, setSnapshot] = useState<LeanSnapshot>(getLeanSnapshot);

  useEffect(() => subscribeToLean(setSnapshot), []);

  useEffect(() => {
    if (!recording || !enabled) return;
    void startLeanSensor();
    return () => stopLeanSensor();
  }, [enabled, recording]);

  return snapshot;
}

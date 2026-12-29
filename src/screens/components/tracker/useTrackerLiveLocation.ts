import { useEffect } from 'react';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useLocationUpdates } from '../../../components/LocationProvider';

const KEEP_AWAKE_TAG = 'moto-routes-salida';

/** GPS and screen on only while Salida is visible or a ride is being recorded (P1.4). */
export function useTrackerLiveLocation(active: boolean): void {
  useLocationUpdates(active);
  useEffect(() => {
    if (!active) {
      return;
    }
    activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => undefined);
    return () => {
      deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => undefined);
    };
  }, [active]);
}

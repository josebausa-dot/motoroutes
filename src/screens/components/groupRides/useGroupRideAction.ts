import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import { refreshGroupRides } from '../../../hooks/useGroupRides';
import { GroupRideError } from '../../../services/groupRides/groupRideService';

/**
 * Runs a change on a group ride (answer, leave, cancel…) one at a time: `busy`
 * while it runs, its error in Spanish, and the list reloaded afterwards
 * (also after an error: the ride may have changed meanwhile). An error is also shown in an alert,
 * so it is seen wherever the sheet is scrolled.
 */
export function useGroupRideAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(async (action: () => Promise<unknown>): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      await action();
      return true;
    } catch (caught) {
      const message = caught instanceof GroupRideError ? caught.message : 'Algo ha fallado. Vuelve a intentarlo.';
      if (__DEV__ && !(caught instanceof GroupRideError)) console.warn('[quedadas] la acción falló:', caught);
      setError(message);
      Alert.alert('No se ha podido hacer', message);
      return false;
    } finally {
      await refreshGroupRides();
      setBusy(false);
    }
  }, []);

  return { busy, error, run, clearError: () => setError(null) };
}

import { useEffect, useState } from 'react';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { getActivePlannedRoute } from '../../../hooks/useActivePlannedRoute';
import type { SalidaStackParamList } from '../../../navigation/types';
import { getSavedRoute } from '../../../services/rideStorage';
import type { PlannedRoute, RecordedRoute } from '../../../types/route';

interface JustSavedRideOptions {
  navigation: NativeStackNavigationProp<SalidaStackParamList, 'TrackerHome'>;
  /** From the SaveRide screen: the ride it has just saved. */
  savedRideId: string | undefined;
  odometerFailed: boolean | undefined;
  plannedRoute: PlannedRoute | undefined;
  /** Tells the save flow that this ride is no longer pending. */
  acknowledgeSaved: (rideId: string) => void;
}

const ODOMETER_WARNING =
  'La rodada se ha guardado, pero no se pudieron sumar sus km al cuentakilómetros de la moto.';

/**
 * After SaveRide closes, Salida shows the ride just saved on the map until a new
 * ride starts or the planned route changes. Other saved rides open in Rodadas.
 */
export function useJustSavedRide({
  navigation,
  savedRideId,
  odometerFailed,
  plannedRoute,
  acknowledgeSaved,
}: JustSavedRideOptions) {
  const [shown, setShown] = useState<{ route: RecordedRoute; plannedRoute: PlannedRoute | undefined } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [handledRideId, setHandledRideId] = useState<string | undefined>(undefined);

  // Adjusted while rendering when SaveRide returns a new ride, as React recommends.
  if (savedRideId && savedRideId !== handledRideId) {
    setHandledRideId(savedRideId);
    setNotice(odometerFailed ? ODOMETER_WARNING : null);
    acknowledgeSaved(savedRideId);
  }

  useEffect(() => {
    if (!savedRideId) return;
    let isActive = true;
    navigation.setParams({ savedRideId: undefined, odometerFailed: undefined });
    getSavedRoute(savedRideId)
      .then((ride) => {
        if (isActive && ride) {
          setShown({ route: ride, plannedRoute: getActivePlannedRoute() ?? undefined });
        }
      })
      .catch(() => undefined);
    return () => {
      isActive = false;
    };
  }, [navigation, savedRideId]);

  return {
    /** The just-saved ride, shown while the same planned route (or none) is on screen. */
    selectedRoute: shown?.plannedRoute === plannedRoute ? shown?.route ?? null : null,
    notice,
    clearShownRide: () => {
      setShown(null);
      setNotice(null);
    },
  };
}

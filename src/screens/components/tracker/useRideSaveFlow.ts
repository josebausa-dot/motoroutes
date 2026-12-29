import { useCallback, useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { formatDuration } from '../../../shared/lib/format';
import { discardRide, getUnsavedRide } from '../../../services/rideStorage';
import type { PlannedRoute, RecordedRoute } from '../../../types/route';

/**
 * The ride finished (or recovered) but not saved yet. Saving it happens in the
 * SaveRide screen, opened with `openSaveScreen(rideId)`; this hook only remembers
 * which ride is pending, offers rides left by a previous session and discards them.
 */
export function useRideSaveFlow(openSaveScreen: (rideId: string) => void) {
  const [routeToSave, setRouteToSave] = useState<RecordedRoute | null>(null);
  const [completedGuide, setCompletedGuide] = useState<PlannedRoute | null>(null);

  const showRideToSave = (ride: RecordedRoute, guide: PlannedRoute | null) => {
    setRouteToSave(ride);
    setCompletedGuide(guide);
    openSaveScreen(ride.id);
  };

  // Offer the ride left unsaved by a previous session (closed or killed app).
  useEffect(() => {
    let isActive = true;
    // Only rides started before this screen mounted: never the one being recorded now.
    const mountedAt = new Date();

    const offerDraftRecovery = async () => {
      let draft: RecordedRoute | null;
      try {
        draft = await getUnsavedRide(mountedAt);
      } catch {
        return;
      }
      if (!isActive || !draft) {
        return;
      }
      const recoveredRoute = draft;
      Alert.alert(
        'Salida sin guardar',
        `Hay una salida de ${recoveredRoute.distanceKm.toFixed(2)} km · ` +
          `${formatDuration(recoveredRoute.durationSeconds)} que no llegó a guardarse. ` +
          '¿Quieres recuperarla?',
        [
          {
            text: 'Descartar',
            style: 'destructive',
            onPress: () => {
              discardRide(recoveredRoute.id).catch(() => undefined);
            },
          },
          {
            text: 'Recuperar',
            style: 'default',
            onPress: () => {
              setRouteToSave(recoveredRoute);
              setCompletedGuide(null);
              openSaveScreen(recoveredRoute.id);
            },
          },
        ],
        { cancelable: false },
      );
    };

    void offerDraftRecovery();
    return () => {
      isActive = false;
    };
    // Runs once on mount; openSaveScreen only navigates.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Forgets the unsaved ride and deletes it from the device. */
  const discardRideToSave = (ride: RecordedRoute) => {
    setRouteToSave(null);
    discardRide(ride.id).catch(() => undefined);
  };

  /** The SaveRide screen saved this ride: it is no longer pending. */
  const acknowledgeSaved = useCallback((rideId: string) => {
    setRouteToSave((current) => (current?.id === rideId ? null : current));
  }, []);

  return {
    routeToSave,
    completedGuide,
    showRideToSave,
    openSavePending: () => {
      if (routeToSave) openSaveScreen(routeToSave.id);
    },
    discardRideToSave,
    acknowledgeSaved,
  };
}

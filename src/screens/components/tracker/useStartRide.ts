import { Alert, Linking, Platform } from 'react-native';
import { requestRideBackgroundPermission } from '../../../services/backgroundLocation';
import type { RecordedRoute } from '../../../types/route';
import { formatDuration } from '../../../shared/lib/format';

interface StartRideOptions {
  /** Ride finished or recovered but not saved yet. */
  unsavedRide: RecordedRoute | null;
  openSaveModal: () => void;
  discardUnsavedRide: (ride: RecordedRoute) => void;
  /** Starts recording; `background` is true with "Always" location access. */
  beginRecording: (background: boolean) => void;
}

/** What happens when the rider taps Iniciar: unsaved ride check, then "Always" permission. */
export function useStartRide({
  unsavedRide,
  openSaveModal,
  discardUnsavedRide,
  beginRecording,
}: StartRideOptions) {
  /** Asks for "Always" location only now, when the rider starts a ride. */
  const startNewRoute = async () => {
    let background = false;
    try {
      background = await requestRideBackgroundPermission();
    } catch {
      background = false;
    }
    if (background) {
      beginRecording(true);
      return;
    }

    Alert.alert(
      'Grabación solo con la app abierta',
      Platform.OS === 'android'
        ? 'Sin permiso de ubicación, la salida deja de grabarse si bloqueas el móvil o cambias de app. ' +
          'Puedes activarlo en Ajustes > Aplicaciones > MotoRoutes > Permisos.'
        : 'Sin el permiso de ubicación "Siempre", la salida deja de grabarse si bloqueas ' +
          'el móvil o cambias de app. Puedes activarlo en Ajustes > MotoRoutes > Ubicación.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Abrir Ajustes',
          style: 'default',
          onPress: () => {
            Linking.openSettings().catch(() => undefined);
          },
        },
        {
          text: 'Grabar igualmente',
          style: 'default',
          onPress: () => beginRecording(false),
        },
      ],
    );
  };

  const handleStartRoute = () => {
    if (!unsavedRide) {
      void startNewRoute();
      return;
    }

    Alert.alert(
      'Salida anterior sin guardar',
      `Tienes una salida de ${unsavedRide.distanceKm.toFixed(2)} km · ` +
        `${formatDuration(unsavedRide.durationSeconds)} sin guardar. ` +
        'Si empiezas otra, se perderá.',
      [
        {
          text: 'Guardar la anterior',
          style: 'default',
          onPress: openSaveModal,
        },
        {
          text: 'Descartarla',
          style: 'destructive',
          onPress: () => {
            discardUnsavedRide(unsavedRide);
            void startNewRoute();
          },
        },
        { text: 'Cancelar', style: 'cancel' },
      ],
    );
  };

  return handleStartRoute;
}

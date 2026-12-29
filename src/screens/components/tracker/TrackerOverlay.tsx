import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../../components/Text';
import { RouteAttribution } from '../../../components/RouteAttribution';
import { HudPanel } from '../../../components/hud/HudPanel';
import type { RecordedRoute } from '../../../types/route';
import { trackerStyles } from './trackerStyles';
import { colors, fonts } from '../../../shared/theme';

interface TrackerOverlayProps {
  statusMessage: string | null;
  /** The status message is a GPS problem that a retry can fix. */
  canRetryLocation: boolean;
  onRetryLocation: () => void;
  onOpenControls: () => void;
  /** Ride waiting to be saved, offered while not recording. */
  pendingRide: RecordedRoute | null;
  onSavePendingRide: () => void;
  showReportConfirmation: boolean;
  hasPlannedRoute: boolean;
  onRemovePlannedRoute: () => void;
}

/** Messages over the map, just above the speedometer and the data card. */
export function TrackerOverlay(props: TrackerOverlayProps) {
  const { statusMessage, canRetryLocation, pendingRide } = props;
  return (
    <>
      {statusMessage ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={canRetryLocation
            ? `${statusMessage} Reintentar GPS`
            : `${statusMessage} Abrir controles de salida`}
          onPress={canRetryLocation ? props.onRetryLocation : props.onOpenControls}
          style={({ pressed }) => pressed && trackerStyles.pressedButton}
        >
          <HudPanel corners={['tr']} cut={10} fill={colors.warningSurface} borderColor={colors.warningBorder} style={styles.statusBanner}>
            <MaterialCommunityIcons name="alert-circle-outline" size={26} color={colors.warningText} />
            <Text accessibilityRole="alert" numberOfLines={3} style={styles.statusBannerText}>{statusMessage}</Text>
            {canRetryLocation ? <Text style={styles.statusBannerAction}>REINTENTAR</Text> : null}
          </HudPanel>
        </Pressable>
      ) : null}
      {pendingRide ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Guardar la última salida"
          onPress={props.onSavePendingRide}
          style={({ pressed }) => pressed && trackerStyles.pressedButton}
        >
          <HudPanel corners={['br']} cut={10} fill={colors.primary} borderColor={colors.primary} style={styles.pendingSaveButton}>
            <MaterialCommunityIcons name="content-save-outline" size={26} color={colors.onPrimary} />
            <Text numberOfLines={1} style={styles.pendingSaveText}>
              Guardar la última salida · {pendingRide.distanceKm.toFixed(2)} km
            </Text>
          </HudPanel>
        </Pressable>
      ) : null}
      {props.showReportConfirmation ? (
        <HudPanel corners={['tr']} cut={10} style={styles.reportConfirmation}>
          <Text accessibilityRole="alert" style={styles.reportConfirmationText}>Aviso guardado en este dispositivo.</Text>
        </HudPanel>
      ) : null}
      {props.hasPlannedRoute ? (
        <View pointerEvents="box-none" style={styles.routeRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Quitar ruta"
            onPress={props.onRemovePlannedRoute}
            style={({ pressed }) => pressed && trackerStyles.pressedButton}
          >
            <HudPanel corners={['br']} cut={8} fill={colors.surfaceOverlay} style={styles.removeRouteButton}>
              <Text style={styles.removeRouteText}>QUITAR RUTA</Text>
            </HudPanel>
          </Pressable>
          <RouteAttribution />
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  statusBanner: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  statusBannerText: { flex: 1, color: colors.warningText, fontSize: 16, fontWeight: '600', lineHeight: 21 },
  // Salida notices (GPS, permissions) in pure white, like the hazards.
  statusBannerAction: { color: colors.textBright, fontFamily: fonts.mono, fontSize: 13, letterSpacing: 0.6 },
  pendingSaveButton: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
  },
  pendingSaveText: { flex: 1, color: colors.onPrimary, fontSize: 17, fontWeight: '900' },
  reportConfirmation: { padding: 12 },
  reportConfirmationText: { color: colors.textBright, fontSize: 15, fontWeight: '700' },
  routeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  removeRouteButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14 },
  removeRouteText: { color: colors.text, fontFamily: fonts.mono, fontSize: 12, letterSpacing: 0.8 },
});

import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../../components/Text';
import { HudPanel } from '../../../components/hud/HudPanel';
import { pointAlongRoute } from '../../../services/groupRides/live/groupSimulation';
import { formatRideDistance } from '../../../shared/lib/format';
import { colors, fonts } from '../../../shared/theme';
import type { GroupRide } from '../../../types/groupRide';
import type { Coordinate } from '../../../types/route';
import { locateOnRoute, measureRoute } from '../../../utils/routeGeometry';

/**
 * A tap counts as "on the route" within 3 % of its length (the whole route fits
 * in the small map, so a finger covers more road on a long one): at least
 * 300 m, at most 3 km.
 */
export function routeTapTolerance(routeMeters: number): number {
  return Math.max(300, Math.min(3000, routeMeters * 0.03));
}

/** The point of the route nearest a tap and its km from the start, or null when the tap is off the route. */
export function snapToRoute(line: Coordinate[], tap: Coordinate): { point: Coordinate; km: number } | null {
  if (line.length < 2) return null;
  const route = measureRoute(line);
  const total = route.cumulativeMeters[route.cumulativeMeters.length - 1] ?? 0;
  const place = locateOnRoute(route, tap);
  if (!place || place.offsetMeters > routeTapTolerance(total)) return null;
  return { point: pointAlongRoute(route, place.alongMeters), km: place.alongMeters / 1000 };
}

/** Km of the route where the regroup point is, or null (no route, or the point is off it). */
export function regroupKm(ride: GroupRide): number | null {
  if (!ride.route || !ride.regroup) return null;
  const place = locateOnRoute(measureRoute(ride.route.line), ride.regroup);
  return place && place.offsetMeters <= 1000 ? place.alongMeters / 1000 : null;
}

interface RegroupPanelProps {
  ride: GroupRide;
  /** The creator, with the ride still on: they can mark, move or take it away. */
  canMark: boolean;
  busy: boolean;
  /** The last tap was not on the route. */
  missedRoute: boolean;
  onClear: () => void;
}

/**
 * Under the map of the ride's detail: where the group regroups ("km 42,3 de la
 * ruta") for everyone and, for its creator, how to mark it and QUITAR.
 */
export function GroupRideRegroupPanel({ ride, canMark, busy, missedRoute, onClear }: RegroupPanelProps) {
  if (!ride.regroup && !canMark) return null;
  const km = regroupKm(ride);
  return (
    <HudPanel corners={['tr']} cut={10} style={styles.panel}>
      <View style={styles.titleRow}>
        <MaterialCommunityIcons name="flag-checkered" size={18} color={ride.regroup ? colors.primary : colors.textMuted} />
        <Text style={styles.label}>PUNTO DE REAGRUPAMIENTO</Text>
      </View>
      {ride.regroup ? (
        <Text style={styles.value}>{km === null ? 'Marcado en el mapa' : `En el km ${formatRideDistance(km)} de la ruta`}</Text>
      ) : null}
      {canMark ? (
        <Text style={[styles.hint, missedRoute && styles.missed]}>
          {missedRoute
            ? 'Toca justo sobre la línea de la ruta.'
            : ride.regroup ? 'Toca otro punto de la ruta en el mapa para cambiarlo.' : 'Toca un punto de la ruta en el mapa para marcarlo.'}
        </Text>
      ) : null}
      {canMark && ride.regroup ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: busy }}
          disabled={busy}
          onPress={onClear}
          style={({ pressed }) => [styles.clear, pressed && styles.pressed]}
        >
          <Text style={styles.clearText}>Quitar el punto de reagrupamiento</Text>
        </Pressable>
      ) : null}
    </HudPanel>
  );
}

const styles = StyleSheet.create({
  panel: { gap: 6, paddingHorizontal: 14, paddingVertical: 12 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  label: { color: colors.textMuted, fontFamily: fonts.mono, fontSize: 11, letterSpacing: 0.8 },
  value: { color: colors.text, fontSize: 17, fontWeight: '600' },
  hint: { color: colors.textMuted, fontSize: 14 },
  missed: { color: colors.warningText },
  clear: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  clearText: { color: colors.dangerText, fontSize: 15, fontWeight: '600' },
  pressed: { opacity: 0.75 },
});

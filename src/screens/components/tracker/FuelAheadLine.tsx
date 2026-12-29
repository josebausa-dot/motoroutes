import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../../components/Text';
import { hasGeoapifyPois, PoiAttribution } from '../../../components/PoiAttribution';
import { formatRideDistance } from '../../../shared/lib/format';
import { HudButton, HudModalCard } from '../../../components/hud';
import { colors, fonts, fontWeights } from '../../../shared/theme';
import type { FuelAhead } from './useFuelAhead';

/** Below this speed the motorcycle counts as stopped and the line can be tapped. */
export const STOPPED_SPEED_KMH = 5;

export function fuelAheadText(fuel: FuelAhead): string {
  return fuel.next
    ? `Próxima gasolinera: ${formatRideDistance(fuel.next.distanceKm)} km`
    : 'No hay más gasolineras en la ruta';
}

/**
 * A quiet line over the panel: "Próxima gasolinera: 12 km". The details open
 * only with the motorcycle stopped; riding, it is plain text, and the details
 * close by themselves if the rider sets off.
 */
export function FuelAheadLine({ fuel, speedKmh }: { fuel: FuelAhead; speedKmh: number | null }) {
  const [open, setOpen] = useState(false);
  const stopped = speedKmh !== null && speedKmh < STOPPED_SPEED_KMH;
  const text = fuelAheadText(fuel);
  const content = (
    <>
      <MaterialCommunityIcons name="gas-station" size={16} color={colors.textMuted} />
      <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={styles.text}>
        {fuel.next ? (
          <>Próxima gasolinera: <Text style={styles.figure}>{formatRideDistance(fuel.next.distanceKm)}</Text> km</>
        ) : text}
      </Text>
    </>
  );

  return (
    <>
      {stopped && fuel.upcoming.length > 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={text}
          accessibilityHint="Muestra las próximas gasolineras de la ruta"
          onPress={() => setOpen(true)}
          style={({ pressed }) => [styles.line, pressed && styles.pressed]}
        >
          {content}
        </Pressable>
      ) : (
        <View accessible accessibilityLabel={text} style={styles.line}>{content}</View>
      )}
      <Modal visible={open && stopped} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={styles.backdrop}>
          <HudModalCard title="Próximas gasolineras" code="01" label="COCKPIT / GASOLINERAS">
            {fuel.upcoming.map(({ station, distanceKm }) => (
              <View key={station.id} accessible style={styles.station}>
                <Text numberOfLines={1} style={styles.stationName}>{station.name}</Text>
                <Text style={styles.stationDetail}>
                  A {formatRideDistance(distanceKm)} km · km {Math.round(station.alongKm)} de la ruta
                </Text>
              </View>
            ))}
            <PoiAttribution geoapify={hasGeoapifyPois(fuel.upcoming.map(({ station }) => station))} />
            <HudButton variant="secondary" label="Cerrar" onPress={() => setOpen(false)} />
          </HudModalCard>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  line: {
    alignSelf: 'flex-start',
    minHeight: 32,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderLeftWidth: 2,
    borderLeftColor: colors.data,
    backgroundColor: colors.panelOverlay,
    paddingHorizontal: 12,
  },
  // A Salida notice read while riding: white, with the kilometres in lime.
  text: { flexShrink: 1, color: colors.textBright, fontSize: 13, fontWeight: fontWeights.semibold, fontVariant: ['tabular-nums'] },
  // The kilometres in lime (data), the rest quiet.
  figure: { color: colors.data, fontWeight: fontWeights.bold },
  pressed: { opacity: 0.7 },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.backdrop, padding: 16 },
  station: { gap: 2 },
  stationName: { color: colors.text, fontSize: 17, fontWeight: fontWeights.bold },
  stationDetail: { color: colors.data, fontFamily: fonts.mono, fontSize: 12 },
});

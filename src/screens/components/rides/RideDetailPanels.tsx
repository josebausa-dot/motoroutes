import { StyleSheet, View } from 'react-native';
import { Text } from '../../../components/Text';
import { HudButton } from '../../../components/hud/HudButton';
import { HudPanel } from '../../../components/hud/HudPanel';
import { formatDuration, formatRideDistance } from '../../../shared/lib/format';
import { colors, fonts } from '../../../shared/theme';
import type { RecordedRoute } from '../../../types/route';

interface RideStatsProps {
  ride: RecordedRoute;
  compact?: boolean;
}

/**
 * The four figures of a ride in one HUD panel (Figma "Rodadas · Detalle"):
 * distance and maximum in lime (achievements), time and average in white.
 */
export function RideStats({ ride, compact = false }: RideStatsProps) {
  const averageSpeed = ride.durationSeconds > 0 ? ride.distanceKm / (ride.durationSeconds / 3600) : null;
  return (
    <HudPanel style={styles.stats}>
      <Figure label="DIST." value={`${formatRideDistance(ride.distanceKm)} km`} spoken="Distancia" lime compact={compact} />
      <Figure label="TIEMPO" value={formatDuration(ride.durationSeconds)} spoken="Tiempo" compact={compact} />
      <Figure label="MEDIA" value={averageSpeed === null ? '--' : `${Math.round(averageSpeed)} km/h`} spoken="Media" compact={compact} />
      <Figure
        label="MÁXIMA"
        value={ride.maxSpeedKmh === undefined ? '--' : `${Math.round(ride.maxSpeedKmh)} km/h`}
        spoken="Máxima"
        lime
        compact={compact}
      />
    </HudPanel>
  );
}

function Figure({ label, value, spoken, lime = false, compact }: { label: string; value: string; spoken: string; lime?: boolean; compact: boolean }) {
  const fontSize = compact ? 19 : 22;
  return (
    <View accessible accessibilityLabel={`${spoken}: ${value}`} style={styles.figure}>
      <Text style={styles.figureLabel}>{label}</Text>
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.6}
        maxFontSizeMultiplier={1.2}
        style={[styles.figureValue, { fontSize }, lime && styles.lime]}
      >
        {value}
      </Text>
    </View>
  );
}

interface RideDeleteProps {
  rideName: string;
  error: string | null;
  isDeleting: boolean;
  onDelete: () => void;
}

/** The error, if any, and ELIMINAR RODADA (a secondary button with its text in red: it deletes). */
export function RideDelete({ rideName, error, isDeleting, onDelete }: RideDeleteProps) {
  return (
    <View style={styles.delete}>
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      <HudButton
        variant="secondary"
        destructive
        label="ELIMINAR RODADA"
        icon="trash-can-outline"
        accessibilityLabel={`Eliminar ${rideName}`}
        busy={isDeleting}
        onPress={onDelete}
        height={52}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', gap: 8, paddingHorizontal: 14, paddingVertical: 12 },
  figure: { flex: 1, minWidth: 0, gap: 4 },
  figureLabel: { color: colors.textMuted, fontFamily: fonts.mono, fontSize: 10, letterSpacing: 0.6 },
  figureValue: { paddingRight: 3, color: colors.text, fontFamily: fonts.figures, fontVariant: ['tabular-nums'] },
  lime: { color: colors.data },
  delete: { gap: 8 },
  error: { color: colors.dangerText, fontSize: 13, lineHeight: 19 },
});

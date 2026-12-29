import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../../components/Text';
import { HudPanel } from '../../../components/hud/HudPanel';
import { formatDuration, formatRideDate, formatRideDistance } from '../../../shared/lib/format';
import { colors, fonts, fontWeights } from '../../../shared/theme';
import type { RecordedRoute } from '../../../types/route';
import { RideThumbnail } from './RideThumbnail';

interface RideCardProps {
  ride: RecordedRoute;
  /** Model of the motorcycle used, if it is still in the garage. */
  motorcycleModel: string | null;
  onOpenDetail: () => void;
}

/** One saved ride (Figma "Rodadas · Historial"): thumbnail, name, date · motorcycle, km in lime and time. Tap for the detail. */
export function RideCard({ ride, motorcycleModel, onOpenDetail }: RideCardProps) {
  const subtitle = [formatRideDate(ride.date, 'short'), motorcycleModel].filter(Boolean).join(' · ');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Ver el detalle de ${ride.name}`}
      onPress={onOpenDetail}
      style={({ pressed }) => (pressed ? styles.pressed : undefined)}
    >
      <HudPanel style={styles.card}>
        <RideThumbnail points={ride.points} />
        <View style={styles.text}>
          <Text numberOfLines={1} style={styles.name}>{ride.name}</Text>
          <Text numberOfLines={1} style={styles.subtitle}>{subtitle}</Text>
        </View>
        <View style={styles.figures}>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={styles.distance}>
            {formatRideDistance(ride.distanceKm)}<Text style={styles.unit}> km</Text>
          </Text>
          <Text style={styles.time}>{formatDuration(ride.durationSeconds)}</Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={colors.primary} />
      </HudPanel>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10 },
  text: { flex: 1, minWidth: 0, gap: 4 },
  name: { color: colors.title, fontSize: 16, fontWeight: fontWeights.bold },
  subtitle: { color: colors.textMuted, fontSize: 13 },
  figures: { alignItems: 'flex-end', gap: 2 },
  distance: { paddingRight: 2, color: colors.data, fontFamily: fonts.figures, fontSize: 28, fontVariant: ['tabular-nums'] },
  unit: { color: colors.textMuted, fontFamily: fonts.mono, fontSize: 11 },
  time: { color: colors.textMuted, fontFamily: fonts.mono, fontSize: 12, fontVariant: ['tabular-nums'] },
  pressed: { opacity: 0.75 },
});

import { Pressable, StyleSheet } from 'react-native';
import { Text } from '../../../components/Text';
import { colors, fonts, fontWeights, MIN_TOUCH_SIZE } from '../../../shared/theme';

/**
 * Top line of the route panel (Figma "08 GASOLINERAS EN LA RUTA · Ver lista ›"):
 * what the POI buttons found, in orange mono, and the link to the list.
 */
export function PoiResultsBar({ summary, onPress }: { summary: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${summary}. Ver lista`}
      onPress={onPress}
      style={({ pressed }) => [styles.bar, pressed && styles.pressed]}
    >
      <Text numberOfLines={1} style={styles.summary}>{summary.toUpperCase()}</Text>
      <Text style={styles.link}>Ver lista ›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { minHeight: MIN_TOUCH_SIZE, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  summary: { flexShrink: 1, color: colors.primary, fontFamily: fonts.mono, fontSize: 11, letterSpacing: 0.6 },
  link: { color: colors.text, fontSize: 14, fontWeight: fontWeights.semibold },
  pressed: { opacity: 0.75 },
});

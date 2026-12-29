import { StyleSheet, View } from 'react-native';
import { Text } from '../../../components/Text';
import { dateBadge } from '../../../services/groupRides/groupRideText';
import { colors, fonts } from '../../../shared/theme';

/** The calendar square of a card (Figma): "DOM / 14 / DIC", the day in lime. The card reads the full date aloud. */
export function DateBadge({ startsAt }: { startsAt: string }) {
  const { weekday, day, month } = dateBadge(startsAt);
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.badge}>
      <Text style={styles.small}>{weekday}</Text>
      <Text maxFontSizeMultiplier={1} style={styles.day}>{day}</Text>
      <Text style={styles.small}>{month}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    width: 60,
    height: 86,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  small: { color: colors.textMuted, fontFamily: fonts.mono, fontSize: 11, letterSpacing: 0.6, textTransform: 'uppercase' },
  day: { paddingRight: 3, color: colors.data, fontFamily: fonts.figures, fontSize: 38, lineHeight: 44 },
});

import { Linking, Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { Text } from './Text';
import { getRoutingAttribution } from '../services/routingService';
import { colors } from '../shared/theme';

export const OSM_COPYRIGHT_URL = 'https://www.openstreetmap.org/copyright';

/**
 * Required credit for OpenStreetMap data (ODbL) and the routing service.
 * Show it whenever a calculated route is on screen.
 */
export function RouteAttribution({ style }: { style?: StyleProp<ViewStyle> }) {
  const attribution = getRoutingAttribution();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${attribution}. Abrir la página de derechos de OpenStreetMap`}
      hitSlop={8}
      onPress={() => {
        Linking.openURL(OSM_COPYRIGHT_URL).catch(() => undefined);
      }}
      style={[styles.badge, style]}
    >
      <Text numberOfLines={1} style={styles.text}>{attribution}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: colors.surfaceOverlay,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  text: {
    color: colors.text,
    fontSize: 11,
    fontWeight: '600',
  },
});

import { Linking, StyleSheet } from 'react-native';
import { Text } from './Text';
import type { Poi } from '../services/poiService';
import { colors } from '../shared/theme';

const GEOAPIFY_URL = 'https://www.geoapify.com/';
const OSM_COPYRIGHT_URL = 'https://www.openstreetmap.org/copyright';

/** Whether any of these places came from Geoapify, whose licence asks for "Powered by Geoapify". */
export function hasGeoapifyPois(pois: Pick<Poi, 'source'>[]): boolean {
  return pois.some((poi) => poi.source === 'geoapify');
}

function open(url: string) {
  void Linking.openURL(url).catch(() => undefined);
}

/**
 * Credit next to points of interest: the data is always OpenStreetMap's, and
 * Geoapify's licence asks for its name, with a link, where its results show.
 * `suffix` adds a note on the same line (what was sent, and to whom).
 */
export function PoiAttribution({ geoapify, suffix }: { geoapify: boolean; suffix?: string }) {
  return (
    <Text style={styles.text}>
      {geoapify ? (
        <>
          <Text accessibilityRole="link" onPress={() => open(GEOAPIFY_URL)} style={styles.link}>Powered by Geoapify</Text>
          {' · '}
        </>
      ) : null}
      <Text accessibilityRole="link" onPress={() => open(OSM_COPYRIGHT_URL)} style={styles.link}>© OpenStreetMap</Text>
      {suffix ? ` · ${suffix}` : null}
    </Text>
  );
}

const styles = StyleSheet.create({
  text: { color: colors.textMuted, fontSize: 11 },
  link: { textDecorationLine: 'underline' },
});

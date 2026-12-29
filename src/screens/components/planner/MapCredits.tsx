import { Alert, Linking, Pressable, StyleSheet } from 'react-native';
import { Text } from '../../../components/Text';
import { OSM_COPYRIGHT_URL } from '../../../components/RouteAttribution';
import { getRoutingAttribution } from '../../../services/routingService';
import { colors } from '../../../shared/theme';

const GEOAPIFY_URL = 'https://www.geoapify.com/';

interface MapCreditsProps {
  /** A calculated route is on screen: its service is credited too. */
  route: boolean;
  /** Some place on screen came from Geoapify. */
  geoapify: boolean;
  /** Services that received the map centre or the route to search for places. */
  poiServices: string[];
}

/** "© OpenStreetMap · Geoapify", or with a route "© Colaboradores de OpenStreetMap · Rutas: OSRM · Geoapify". */
export function mapCreditsText({ route, geoapify }: Pick<MapCreditsProps, 'route' | 'geoapify'>): string {
  return [route ? getRoutingAttribution() : '© OpenStreetMap', geoapify ? 'Geoapify' : null].filter(Boolean).join(' · ');
}

function open(url: string) {
  void Linking.openURL(url).catch(() => undefined);
}

/**
 * The required credit as quiet small text in the bottom-left corner of the
 * map, no background. Tapping it explains the licences (and what is sent to
 * whom) and opens them.
 */
export function MapCredits(props: MapCreditsProps) {
  const text = mapCreditsText(props);
  const showLicences = () => {
    const lines = [
      'Mapa y lugares: © colaboradores de OpenStreetMap, con licencia ODbL.',
      props.route ? getRoutingAttribution() : null,
      props.geoapify ? 'Búsqueda de lugares: Powered by Geoapify.' : null,
      props.poiServices.length > 0
        ? `Para buscar lugares se envía el centro del mapa o la ruta a ${props.poiServices.join(' y ')}.`
        : null,
    ].filter(Boolean);
    Alert.alert('Datos del mapa', lines.join('\n\n'), [
      { text: 'Licencia de OpenStreetMap', onPress: () => open(OSM_COPYRIGHT_URL) },
      ...(props.geoapify ? [{ text: 'Geoapify', onPress: () => open(GEOAPIFY_URL) }] : []),
      { text: 'Cerrar', style: 'cancel' as const },
    ]);
  };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${text}. Ver licencias de los datos del mapa`}
      hitSlop={10}
      onPress={showLicences}
      testID="map-credits"
      style={styles.credits}
    >
      <Text numberOfLines={1} style={styles.text}>{text}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  credits: { alignSelf: 'flex-start', maxWidth: '100%' },
  text: { color: colors.textMuted, fontSize: 10, opacity: 0.7 },
});

import { MaterialCommunityIcons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import { Marker } from 'react-native-maps';
import { colors } from '../shared/theme';
import type { Coordinate } from '../types/route';

/**
 * The regroup point of a group ride on a map (Salida and the ride's detail): a
 * chequered flag on orange, the action colour, like the meeting point.
 */
export function RegroupMarker({ coordinate }: { coordinate: Coordinate }) {
  return (
    <Marker
      testID="regroup-marker"
      coordinate={coordinate}
      title="Punto de reagrupamiento"
      anchor={{ x: 0.5, y: 0.5 }}
      tracksViewChanges={false}
      zIndex={15}
    >
      <View style={styles.marker}>
        <MaterialCommunityIcons name="flag-checkered" size={20} color={colors.onPrimary} />
      </View>
    </Marker>
  );
}

const styles = StyleSheet.create({
  marker: {
    width: 36,
    height: 36,
    borderTopRightRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.background,
    backgroundColor: colors.primary,
  },
});

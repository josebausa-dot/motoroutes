import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../../components/Text';
import { logPlanner } from './useRouteLineFolding';
import { colors, fonts, fontWeights } from '../../../shared/theme';

interface PlannerRouteLineProps {
  originText: string;
  destinationText: string;
  onEdit: () => void;
}

/**
 * With a route, origin and destination fold (Figma "Planificar · Ruta
 * calculada"): the origin small in lime with an arrow, the destination big,
 * and a pencil. Tapping it opens the fields ("Editar ruta").
 */
export function PlannerRouteLine({ originText, destinationText, onEdit }: PlannerRouteLineProps) {
  useEffect(() => {
    logPlanner('montada la línea recogida (● origen → ● destino)');
    return () => logPlanner('desmontada la línea recogida');
  }, []);
  const origin = originText.trim() || 'Origen';
  const destination = destinationText.trim() || 'Destino en el mapa';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`De ${origin} a ${destination}`}
      accessibilityHint="Muestra los campos para cambiar el origen o el destino"
      onPress={onEdit}
      style={({ pressed }) => [styles.line, pressed && styles.pressed]}
    >
      <View style={styles.texts}>
        <View style={styles.originRow}>
          <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={styles.origin}>{origin.toUpperCase()}</Text>
          <MaterialCommunityIcons name="arrow-right" size={14} color={colors.data} />
        </View>
        <Text numberOfLines={1} ellipsizeMode="tail" maxFontSizeMultiplier={1.3} style={styles.destination}>{destination}</Text>
      </View>
      <MaterialCommunityIcons name="pencil-outline" size={22} color={colors.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  line: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12 },
  texts: { flex: 1, minWidth: 0, gap: 2 },
  originRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  origin: { flexShrink: 1, color: colors.data, fontFamily: fonts.mono, fontSize: 11, letterSpacing: 0.8 },
  destination: { color: colors.text, fontSize: 19, fontWeight: fontWeights.semibold },
  pressed: { opacity: 0.75 },
});

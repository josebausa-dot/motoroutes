import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../components/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HudButton, HudModalCard, HudPanel } from '../components/hud';
import type { PlannerStackParamList } from '../navigation/types';
import { formatCoordinate } from '../services/geocodingService';
import { colors } from '../shared/theme';
import { plannerStyles } from './components/planner/plannerStyles';

type PlaceChoicesScreenProps = NativeStackScreenProps<PlannerStackParamList, 'PlaceChoices'>;

/**
 * P1.7: several places match the typed address, so the rider picks one. The
 * choice goes back to the planner as a param (popTo with merge).
 */
export default function PlaceChoicesScreen({ navigation, route }: PlaceChoicesScreenProps) {
  const { field, query, places } = route.params;
  return (
    <SafeAreaView style={plannerStyles.modalBackdrop}>
      <HudModalCard
        title={field === 'origin' ? 'Elige el origen' : 'Elige el destino'}
        code="02"
        label="PLANIFICAR / LUGAR"
        style={styles.card}
      >
        <Text style={plannerStyles.modalDescription}>{`Hay varios lugares para «${query}».`}</Text>
        <FlatList
          style={styles.list}
          keyboardShouldPersistTaps="handled"
          data={places}
          keyExtractor={(place) => formatCoordinate(place.coordinate)}
          renderItem={({ item: place }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Elegir ${place.label}`}
              onPress={() => navigation.popTo('PlannerHome', { pickedPlace: { field, place } }, { merge: true })}
              style={({ pressed }) => [styles.rowSpace, pressed && styles.pressed]}
            >
              <HudPanel corners={['tr']} cut={10} fill={colors.surface} style={styles.row}>
                <Text style={styles.name}>{place.label}</Text>
                <MaterialCommunityIcons name="chevron-right" size={22} color={colors.primary} />
              </HudPanel>
            </Pressable>
          )}
        />
        <View style={plannerStyles.actions}>
          <HudButton variant="secondary" label="Cancelar" onPress={() => navigation.goBack()} height={52} style={plannerStyles.actionButton} />
        </View>
      </HudModalCard>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  card: { maxHeight: '85%' },
  list: { flexGrow: 0, flexShrink: 1 },
  rowSpace: { marginBottom: 8 },
  row: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 10 },
  name: { flex: 1, color: colors.title, fontWeight: '800', fontSize: 15 },
  pressed: { opacity: 0.75 },
});

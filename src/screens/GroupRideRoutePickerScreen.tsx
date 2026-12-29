import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../components/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HudHeader } from '../components/hud/HudHeader';
import { HudPanel } from '../components/hud/HudPanel';
import type { GroupRidesStackParamList } from '../navigation/types';
import { formatRideDistance } from '../shared/lib/format';
import { routeStyleLabel } from '../services/groupRides/groupRideText';
import { getPlannedRoutes } from '../services/routeStorage';
import type { PlannedRoute } from '../types/route';
import { colors, fonts } from '../shared/theme';
import { useCompactLayout } from '../hooks/useCompactLayout';

type GroupRideRoutePickerScreenProps = NativeStackScreenProps<GroupRidesStackParamList, 'GroupRideRoutePicker'>;

/** One of the rider's saved routes for the group ride, or none. Only its id goes back to the form. */
export default function GroupRideRoutePickerScreen({ navigation }: GroupRideRoutePickerScreenProps) {
  const [routes, setRoutes] = useState<PlannedRoute[] | null>(null);
  const compact = useCompactLayout();

  useEffect(() => {
    let active = true;
    getPlannedRoutes()
      .then((saved) => {
        if (active) setRoutes(saved);
      })
      // Damaged saved routes: the list is empty, "Sin ruta" still works.
      .catch(() => {
        if (active) setRoutes([]);
      });
    return () => {
      active = false;
    };
  }, []);

  const pick = (routeId: string | null) => navigation.popTo('GroupRideForm', { pickedRouteId: routeId }, { merge: true });

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.top}>
        <HudHeader
          title="Ruta de la quedada"
          code="04"
          section="RED / RUTA (OPCIONAL)"
          compact={compact}
          lines={2}
          onBack={() => navigation.goBack()}
          backLabel="Cerrar"
        />
      </View>
      {routes === null ? <ActivityIndicator color={colors.primary} style={styles.loading} /> : (
        <FlatList
          data={routes}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          ListHeaderComponent={(
            <RouteRow name="Sin ruta" meta="Solo el punto de encuentro" onPress={() => pick(null)} />
          )}
          ListEmptyComponent={<Text style={styles.empty}>No tienes rutas guardadas. Guárdalas desde Planificar.</Text>}
          renderItem={({ item }) => {
            const style = routeStyleLabel(item.routeStyle ?? null);
            return (
              <RouteRow
                name={item.name}
                meta={[style, `${formatRideDistance(item.distanceKm)} km`].filter(Boolean).join(' · ')}
                onPress={() => pick(item.id)}
              />
            );
          }}
        />
      )}
    </SafeAreaView>
  );
}

/** One choice: the name and, under it in mono, the style and the km. */
function RouteRow({ name, meta, onPress }: { name: string; meta: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => pressed && styles.pressed}>
      <HudPanel corners={['tr']} cut={10} style={styles.row}>
        <View style={styles.texts}>
          <Text numberOfLines={1} style={styles.name}>{name}</Text>
          <Text style={styles.meta}>{meta}</Text>
        </View>
        <Text style={styles.chevron}>›</Text>
      </HudPanel>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  top: { paddingHorizontal: 16, paddingTop: 8 },
  loading: { marginTop: 40 },
  list: { gap: 10, padding: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingHorizontal: 14, paddingVertical: 10 },
  texts: { flex: 1, minWidth: 0, gap: 4 },
  pressed: { opacity: 0.75 },
  name: { color: colors.text, fontSize: 17, fontWeight: '600' },
  meta: { color: colors.data, fontFamily: fonts.mono, fontSize: 11 },
  chevron: { color: colors.primary, fontSize: 26 },
  empty: { color: colors.textMuted, fontSize: 15, textAlign: 'center', marginTop: 12 },
});

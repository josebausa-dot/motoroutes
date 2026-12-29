import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { FlatList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { RidesStackParamList } from '../navigation/types';
import { RideCard } from './components/rides/RideCard';
import { RidesEmpty, RidesHeader } from './components/rides/RidesSections';
import { useRides } from './components/rides/useRides';
import { colors } from '../shared/theme';

type RidesScreenProps = NativeStackScreenProps<RidesStackParamList, 'RidesList'>;

const MARGIN = 16;

/**
 * Rodadas (Figma "Rodadas · Historial"): the module header, KM TOTALES and
 * SALIDAS, and one card per ride. Deleting a ride happens in its detail screen.
 */
export default function RidesScreen({ navigation }: RidesScreenProps) {
  const { rides, motorcycleModels, totalDistanceKm, isLoading, error, reload } = useRides();

  return (
    // No app header here: the title is part of the screen, as in Figma. The tab bar covers the bottom inset.
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen}>
      <FlatList
        data={isLoading ? [] : rides}
        keyExtractor={(ride) => ride.id}
        renderItem={({ item: ride }) => (
          <RideCard
            ride={ride}
            motorcycleModel={ride.motorcycleId ? motorcycleModels.get(ride.motorcycleId) ?? null : null}
            onOpenDetail={() => navigation.navigate('RideDetail', { rideId: ride.id })}
          />
        )}
        extraData={motorcycleModels}
        ItemSeparatorComponent={ListSeparator}
        ListHeaderComponent={(
          <RidesHeader
            rideCount={rides.length}
            totalDistanceKm={totalDistanceKm}
            error={error}
            onRetry={reload}
            onOpenSummary={() => navigation.navigate('YearSummary')}
          />
        )}
        ListEmptyComponent={<RidesEmpty isLoading={isLoading} />}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      />
    </SafeAreaView>
  );
}

function ListSeparator() {
  return <View style={styles.separator} />;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: MARGIN, paddingTop: 8, paddingBottom: MARGIN * 2 },
  separator: { height: 10 },
});

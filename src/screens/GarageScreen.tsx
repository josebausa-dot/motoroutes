import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { Text } from '../components/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HudButton } from '../components/hud/HudButton';
import { HudPanel } from '../components/hud/HudPanel';
import { EmptyGarage, GarageHeader, GarageYearStats } from './components/garage/GarageSections';
import { MotorcycleCard } from './components/garage/MotorcycleCard';
import { useGarage } from './components/garage/useGarage';
import { colors, fonts } from '../shared/theme';
import { useAndroidCompactLayout, useCompactLayout } from '../hooks/useCompactLayout';
import type { GarageStackParamList } from '../navigation/types';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

type GarageScreenProps = NativeStackScreenProps<GarageStackParamList, 'GarageList'>;

const MARGIN = 16;
const ADD_BUTTON_HEIGHT = 56;

/**
 * Garaje (Figma "Garaje · Inventario"): the module header, one HUD card per
 * motorcycle (the one in use big, with this year's figures under it) and
 * AÑADIR MOTO fixed at the bottom.
 */
export default function GarageScreen({ navigation }: GarageScreenProps) {
  const garage = useGarage();
  const compact = useCompactLayout();
  const dense = useAndroidCompactLayout();

  const header = (
    <View style={styles.headerBlock}>
      <GarageHeader count={garage.isLoading ? null : garage.motorcycles.length} compact={compact} />
      {garage.error ? (
        <HudPanel corners={['tr']} cut={10} fill={colors.dangerSurface} borderColor={colors.dangerBorder} style={styles.errorCard}>
          <Text accessibilityRole="alert" style={styles.errorText}>{garage.error}</Text>
          <Pressable accessibilityRole="button" onPress={garage.reload} style={styles.retryButton}>
            <Text style={styles.retryText}>REINTENTAR</Text>
          </Pressable>
        </HudPanel>
      ) : null}
    </View>
  );

  return (
    // No app header here: the title is part of the screen, as in Figma. The tab bar covers the bottom inset.
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen}>
      <FlatList
        data={garage.isLoading ? [] : garage.motorcycles}
        keyExtractor={(motorcycle) => motorcycle.id}
        renderItem={({ item: motorcycle, index }) => {
          const inUse = motorcycle.id === garage.activeId;
          return (
            <View>
              <MotorcycleCard
                motorcycle={motorcycle}
                index={index}
                inUse={inUse}
                notice={garage.notices.get(motorcycle.id)}
                onOpen={(tab) => navigation.navigate('MotorcycleDetail', tab ? { motorcycleId: motorcycle.id, tab } : { motorcycleId: motorcycle.id })}
              />
              {inUse && garage.yearStats ? <GarageYearStats stats={garage.yearStats} /> : null}
            </View>
          );
        }}
        ItemSeparatorComponent={ListSeparator}
        ListHeaderComponent={header}
        ListEmptyComponent={garage.isLoading
          ? <ActivityIndicator color={colors.primary} size="large" style={styles.loading} />
          : <EmptyGarage compact={dense} />}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      />
      <HudButton
        label="AÑADIR MOTO"
        icon="plus"
        onPress={() => navigation.navigate('MotorcycleForm')}
        height={ADD_BUTTON_HEIGHT}
        style={styles.addButton}
      />
    </SafeAreaView>
  );
}

function ListSeparator() {
  return <View style={styles.separator} />;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  // Room at the bottom so the last card scrolls clear of AÑADIR MOTO.
  content: { paddingHorizontal: MARGIN, paddingTop: 8, paddingBottom: ADD_BUTTON_HEIGHT + MARGIN * 2 },
  headerBlock: { gap: 12, marginBottom: MARGIN },
  loading: { marginTop: 42 },
  separator: { height: MARGIN },
  addButton: { position: 'absolute', left: MARGIN, right: MARGIN, bottom: MARGIN },
  errorCard: { padding: 16 },
  errorText: { color: colors.dangerText, fontSize: 14, lineHeight: 19 },
  retryButton: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', marginTop: 6 },
  retryText: { color: colors.primaryText, fontFamily: fonts.mono, fontSize: 12, letterSpacing: 0.8 },
});

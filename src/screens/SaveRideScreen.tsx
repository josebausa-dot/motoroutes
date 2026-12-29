import { useEffect, useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ActivityIndicator, KeyboardAvoidingView, StyleSheet, View } from 'react-native';
import { Text } from '../components/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { SalidaStackParamList } from '../navigation/types';
import { addMotorcycleDistance, getSavedMotorcycles } from '../services/motorcycleStorage';
import { afterRideKilometres } from '../services/notifications/notificationScheduler';
import { getRide, saveRoute } from '../services/rideStorage';
import { colors } from '../shared/theme';
import type { Motorcycle } from '../types/motorcycle';
import type { RecordedRoute } from '../types/route';
import { SaveRideForm } from './components/tracker/SaveRideForm';

type SaveRideScreenProps = NativeStackScreenProps<SalidaStackParamList, 'SaveRide'>;

/**
 * "Guarda tu recorrido", opened over Salida with only the ride ID: the ride is
 * read from SQLite, named and saved to the history; its km go to the motorcycle.
 */
export default function SaveRideScreen({ navigation, route }: SaveRideScreenProps) {
  const { rideId } = route.params;
  const [ride, setRide] = useState<RecordedRoute | null>(null);
  const [motorcycle, setMotorcycle] = useState<Motorcycle | null>(null);
  const [name, setName] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isActive = true;
    const load = async () => {
      try {
        const loaded = await getRide(rideId);
        if (!isActive) return;
        if (!loaded) {
          setError('No se encontró la salida. Puede que ya se haya guardado o descartado.');
          return;
        }
        setRide(loaded);
        setName(loaded.name);
        if (loaded.motorcycleId) {
          const motorcycles = await getSavedMotorcycles().catch(() => []);
          if (isActive) setMotorcycle(motorcycles.find((item) => item.id === loaded.motorcycleId) ?? null);
        }
      } catch (loadError) {
        if (isActive) setError(loadError instanceof Error ? loadError.message : 'No se pudo cargar la salida.');
      } finally {
        if (isActive) setIsLoading(false);
      }
    };
    void load();
    return () => {
      isActive = false;
    };
  }, [rideId]);

  const save = async () => {
    if (!ride || !name.trim() || isSaving) return;
    const rideWithName = { ...ride, name: name.trim() };
    setIsSaving(true);
    setError(null);
    try {
      const isNewInHistory = await saveRoute(rideWithName);
      let odometerFailed = false;
      // B2: the ride's kilometres go to the motorcycle's odometer, only the first time.
      if (isNewInHistory && rideWithName.motorcycleId) {
        odometerFailed = !(await addMotorcycleDistance(rideWithName.motorcycleId, rideWithName.distanceKm)
          .then(() => true, () => false));
        // Maintenance by km: a notice if this ride took a task into "close" or "overdue".
        if (!odometerFailed && motorcycle?.id === rideWithName.motorcycleId) {
          void afterRideKilometres(motorcycle, motorcycle.odometerKm, rideWithName.distanceKm);
        }
      }
      navigation.popTo('TrackerHome', { savedRideId: rideWithName.id, odometerFailed }, { merge: true });
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'No se pudo guardar la ruta.');
      setIsSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView style={styles.content} behavior="padding">
        {isLoading ? (
          <View style={styles.loading}>
            <ActivityIndicator color={colors.primary} size="large" />
            <Text style={styles.loadingText}>Cargando la salida...</Text>
          </View>
        ) : (
          <SaveRideForm
            ride={ride}
            motorcycle={motorcycle}
            name={name}
            onChangeName={setName}
            error={error}
            isSaving={isSaving}
            onSave={() => void save()}
            onClose={() => navigation.goBack()}
          />
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { flex: 1, justifyContent: 'center', paddingHorizontal: 18 },
  loading: { alignItems: 'center', gap: 12 },
  loadingText: { color: colors.textMuted, fontSize: 15 },
});

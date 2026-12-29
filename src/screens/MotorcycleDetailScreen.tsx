import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { ActivityIndicator, Alert, Modal, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../components/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HudButton } from '../components/hud/HudButton';
import { HudModalCard } from '../components/hud/HudModalCard';
import { NotificationSettingsPanel } from '../components/NotificationSettingsPanel';
import type { GarageStackParamList } from '../navigation/types';
import { formatKilometres } from '../shared/lib/format';
import { colors } from '../shared/theme';
import type { MaintenanceTask } from '../types/maintenance';
import { FuelTab } from './components/maintenance/FuelTab';
import { MaintenanceTab } from './components/maintenance/MaintenanceTab';
import { DetailTabs, MotorcycleDetailHeader, type DetailTab } from './components/maintenance/MotorcycleDetailHeader';
import { useMotorcycleDetail } from './components/maintenance/useMotorcycleDetail';
import { useCompactLayout } from '../hooks/useCompactLayout';

type MotorcycleDetailScreenProps = NativeStackScreenProps<GarageStackParamList, 'MotorcycleDetail'>;

const MARGIN = 16;
const ACTION_HEIGHT = 56;

/**
 * A garage motorcycle (Figma "Mantenimiento" and "Repostajes"): its maintenance
 * tasks and papers, or its refuels, and the button to add one at the bottom.
 */
export default function MotorcycleDetailScreen({ navigation, route }: MotorcycleDetailScreenProps) {
  const { motorcycleId } = route.params;
  const detail = useMotorcycleDetail(motorcycleId);
  const [tab, setTab] = useState<DetailTab>(route.params.tab ?? 'maintenance');
  // Today, read once when the screen opens (render stays pure): tasks and papers count from it.
  const [now] = useState(() => new Date());
  const [showNotifications, setShowNotifications] = useState(false);
  const { motorcycle } = detail;
  const compact = useCompactLayout();

  if (motorcycle === undefined) {
    return (
      <SafeAreaView edges={['top']} style={[styles.screen, styles.centered]}>
        <ActivityIndicator color={colors.primary} size="large" />
      </SafeAreaView>
    );
  }
  if (motorcycle === null) {
    return (
      <SafeAreaView edges={['top']} style={[styles.screen, styles.centered]}>
        <Text style={styles.gone}>{detail.error ?? 'Esta moto ya no está en el garaje.'}</Text>
        <HudButton variant="secondary" label="Volver al Garaje" icon="chevron-left" onPress={() => navigation.goBack()} height={48} />
      </SafeAreaView>
    );
  }

  const confirmDone = (task: MaintenanceTask) =>
    Alert.alert(
      `¿${task.name} hecho hoy?`,
      `La tarea vuelve a empezar desde ${formatKilometres(motorcycle.odometerKm)} km y la fecha de hoy.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Hecho', onPress: () => void detail.completeTask(task.id) },
      ],
    );

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <MotorcycleDetailHeader
          motorcycle={motorcycle}
          tab={tab}
          compact={compact}
          onBack={() => navigation.goBack()}
          onEdit={() => navigation.navigate('MotorcycleForm', { motorcycleId })}
        />
        <DetailTabs tab={tab} onChange={setTab} />
        {detail.error ? <Text accessibilityRole="alert" style={styles.error}>{detail.error}</Text> : null}
        {tab === 'maintenance' ? (
          <MaintenanceTab
            tasks={detail.tasks}
            papers={detail.papers}
            odometerKm={motorcycle.odometerKm}
            now={now}
            onOpenTask={(taskId) => navigation.navigate('MaintenanceTaskForm', { motorcycleId, taskId })}
            onCompleteTask={confirmDone}
            onOpenPaper={(kind) => navigation.navigate('PaperForm', { motorcycleId, kind })}
          />
        ) : null}
        {tab === 'maintenance' ? (
          <HudButton
            label="AVISOS"
            variant="secondary"
            icon="bell-outline"
            trailingIcon="chevron-right"
            accessibilityLabel="Avisos de mantenimiento, ITV y seguro"
            height={48}
            onPress={() => setShowNotifications(true)}
          />
        ) : (
          <FuelTab logs={detail.fuelLogs} now={now} onOpenLog={(fuelLogId) => navigation.navigate('FuelLogForm', { motorcycleId, fuelLogId })} />
        )}
      </ScrollView>
      <Modal visible={showNotifications} transparent animationType="fade" onRequestClose={() => setShowNotifications(false)}>
        <View style={styles.backdrop}>
          <SafeAreaView style={styles.modalArea}>
            <HudModalCard title="Avisos" code="05" label="GARAJE / AVISOS" onClose={() => setShowNotifications(false)} style={styles.modalCard}>
              <ScrollView>
                <NotificationSettingsPanel />
              </ScrollView>
            </HudModalCard>
          </SafeAreaView>
        </View>
      </Modal>
      <HudButton
        label={tab === 'maintenance' ? 'AÑADIR TAREA' : 'REPOSTAR'}
        icon="plus"
        onPress={() =>
          tab === 'maintenance'
            ? navigation.navigate('MaintenanceTaskForm', { motorcycleId })
            : navigation.navigate('FuelLogForm', { motorcycleId })}
        height={ACTION_HEIGHT}
        style={styles.action}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  centered: { alignItems: 'center', justifyContent: 'center', gap: 16, padding: 32 },
  // Room at the bottom so the last row scrolls clear of the button.
  content: { gap: 14, paddingHorizontal: MARGIN, paddingTop: 8, paddingBottom: ACTION_HEIGHT + MARGIN * 2 },
  error: { color: colors.dangerText, fontSize: 13 },
  gone: { color: colors.textMuted, fontSize: 16, textAlign: 'center' },
  action: { position: 'absolute', left: MARGIN, right: MARGIN, bottom: MARGIN },
  backdrop: { flex: 1, justifyContent: 'center', padding: MARGIN, backgroundColor: colors.backdrop },
  modalArea: { maxHeight: '100%' },
  modalCard: { maxHeight: '100%' },
});

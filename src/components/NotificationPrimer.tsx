import { useEffect, useState } from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  answerNotificationPrimer,
  getPendingPrimerReason,
  subscribeToNotificationPrimer,
  type PrimerReason,
} from '../services/notifications/notificationPrimer';
import { colors } from '../shared/theme';
import { HudButton } from './hud/HudButton';
import { HudModalCard } from './hud/HudModalCard';

/** Waits for the screen that asked (often a closing form) to get out of the way. */
export const PRIMER_DELAY_MS = 600;

const texts: Record<PrimerReason, { title: string; body: string }> = {
  dates: {
    title: '¿Te avisamos a tiempo?',
    body: 'MotoRoutes puede avisarte 30 y 7 días antes, y el mismo día, de la ITV, el seguro y las tareas por fecha.',
  },
  groupRide: {
    title: '¿Te recordamos la quedada?',
    body: 'Te avisamos 1 hora antes de la salida, para que llegues al punto de encuentro.',
  },
  maintenanceKm: {
    title: '¿Te avisamos del mantenimiento?',
    body: 'Al guardar una salida, te avisamos si una tarea por kilómetros está cerca o ya ha pasado.',
  },
};

export const NOTIFICATIONS_PRIVACY_TEXT =
  'Son avisos del propio móvil: no pasan por ningún servidor. Su texto (por ejemplo «ITV de la MT-07») puede verse con la pantalla bloqueada.';

/**
 * Our explanation before the iOS notification prompt (mounted once, in App).
 * It appears when askForNotifications asks, never when the app opens.
 */
export function NotificationPrimer() {
  const [reason, setReason] = useState<PrimerReason | null>(getPendingPrimerReason);
  // The request that waited PRIMER_DELAY_MS; shown only while it is still the pending one.
  const [delayedReason, setDelayedReason] = useState<PrimerReason | null>(null);

  useEffect(() => subscribeToNotificationPrimer(setReason), []);
  useEffect(() => {
    if (!reason) return;
    const timer = setTimeout(() => setDelayedReason(reason), PRIMER_DELAY_MS);
    return () => clearTimeout(timer);
  }, [reason]);

  const text = reason && delayedReason === reason ? texts[reason] : null;
  const answer = (accept: boolean) => {
    setDelayedReason(null);
    void answerNotificationPrimer(accept);
  };
  return (
    <Modal visible={!!text} transparent animationType="fade" onRequestClose={() => answer(false)}>
      <View style={styles.backdrop}>
        <SafeAreaView>
          {text ? (
            <HudModalCard title={text.title} code="AV" label="AVISOS / PERMISO">
              <Text style={styles.body}>{text.body}</Text>
              <Text style={styles.note}>{NOTIFICATIONS_PRIVACY_TEXT} Puedes cambiarlos cuando quieras en Avisos.</Text>
              <HudButton label="ACTIVAR AVISOS" icon="bell-outline" onPress={() => answer(true)} />
              <HudButton label="Ahora no" variant="secondary" height={48} onPress={() => answer(false)} />
            </HudModalCard>
          ) : null}
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', padding: 16, backgroundColor: colors.backdrop },
  body: { color: colors.text, fontSize: 16, lineHeight: 22 },
  note: { color: colors.textMuted, fontSize: 13, lineHeight: 18 },
});

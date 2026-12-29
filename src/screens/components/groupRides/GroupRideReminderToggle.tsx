import { useEffect, useState } from 'react';
import { Platform, StyleSheet, Switch, View } from 'react-native';
import { Text } from '../../../components/Text';
import { HudPanel } from '../../../components/hud/HudPanel';
import { getGroupRideReminders, setGroupRideReminder } from '../../../services/notifications/groupRideReminderStorage';
import { getNotificationPermission } from '../../../services/notifications/localNotifications';
import { askForNotifications } from '../../../services/notifications/notificationPrimer';
import { colors } from '../../../shared/theme';

/** "Recordarme 1 h antes": a local notice an hour before the group ride (optional, off by default). */
export function GroupRideReminderToggle({ rideId }: { rideId: string }) {
  const [on, setOn] = useState(false);
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    let active = true;
    void getGroupRideReminders().then((ids) => { if (active) setOn(ids.includes(rideId)); });
    return () => { active = false; };
  }, [rideId]);

  const change = async (next: boolean) => {
    setOn(next);
    setBlocked(false);
    await setGroupRideReminder(rideId, next).catch(() => undefined);
    if (next && !(await askForNotifications('groupRide'))) {
      // Kept on: it works as soon as the notices are allowed. Say why it will not sound yet.
      setBlocked((await getNotificationPermission()) !== 'granted');
    }
  };

  return (
    <HudPanel corners={['tr']} cut={10} fill={colors.surface} style={styles.row}>
      <View style={styles.texts}>
        <Text style={styles.title}>Recordarme 1 h antes</Text>
        <Text style={blocked ? styles.warning : styles.detail}>
          {blocked ? `Los avisos no están permitidos: actívalos en Avisos o en los Ajustes ${Platform.OS === 'ios' ? 'de iOS' : 'del móvil'}.` : 'Un aviso en este móvil, sin servidor.'}
        </Text>
      </View>
      <Switch
        accessibilityLabel="Recordarme 1 hora antes"
        value={on}
        onValueChange={(next) => void change(next)}
        trackColor={{ false: colors.metal, true: colors.data }}
        thumbColor={colors.text}
        ios_backgroundColor={colors.metal}
      />
    </HudPanel>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 10 },
  texts: { flex: 1, gap: 2 },
  title: { color: colors.title, fontSize: 16, fontWeight: '700' },
  detail: { color: colors.textMuted, fontSize: 12, lineHeight: 16 },
  warning: { color: colors.warningText, fontSize: 12, lineHeight: 16 },
});

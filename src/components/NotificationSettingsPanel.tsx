import { Platform, StyleSheet, Switch, View } from 'react-native';
import { Text } from './Text';
import { useNotificationSettings, type NotificationToggle } from '../hooks/useNotificationSettings';
import { openNotificationSettings } from '../services/notifications/localNotifications';
import { colors, fonts } from '../shared/theme';
import { HudButton } from './hud/HudButton';
import { HudPanel } from './hud/HudPanel';
import { NOTIFICATIONS_PRIVACY_TEXT } from './NotificationPrimer';

const rows: { key: Exclude<NotificationToggle, 'enabled'>; title: string; detail: string }[] = [
  { key: 'maintenanceKm', title: 'Mantenimiento por km', detail: 'Al guardar una salida, si una tarea está cerca o ha pasado.' },
  { key: 'dates', title: 'ITV, seguro y tareas por fecha', detail: '30 y 7 días antes y el mismo día, a las 10:00.' },
  { key: 'groupRides', title: 'Quedadas', detail: '1 hora antes, en las que pidas «Recordarme».' },
];

/**
 * "Avisos": local notices only, with a switch for each kind and the state of
 * the iOS permission. Used in Controles de salida and in the motorcycle's page.
 */
export function NotificationSettingsPanel() {
  const { settings, permission, toggle, allow } = useNotificationSettings();
  return (
    <View style={styles.panel}>
      {permission === 'denied' ? (
        <View style={styles.permission}>
          <Text accessibilityRole="alert" style={styles.warning}>Los avisos están desactivados en los Ajustes {Platform.OS === 'ios' ? 'de iOS' : 'del móvil'}.</Text>
          <HudButton label="ABRIR AJUSTES" variant="secondary" icon="cog-outline" height={48} onPress={openNotificationSettings} />
        </View>
      ) : permission === 'undetermined' ? (
        <View style={styles.permission}>
          <Text style={styles.detail}>Aún no has dado permiso para los avisos.</Text>
          <HudButton label="ACTIVAR AVISOS" icon="bell-outline" height={48} onPress={() => void allow()} />
        </View>
      ) : permission === 'granted' ? (
        <Text style={styles.state}>PERMISO / CONCEDIDO</Text>
      ) : null}
      <ToggleRow title="Avisos" detail="Todos los avisos de MotoRoutes." value={settings.enabled} onChange={(value) => toggle('enabled', value)} />
      {rows.map((row) => (
        <ToggleRow
          key={row.key}
          title={row.title}
          detail={row.detail}
          value={settings.enabled && settings[row.key]}
          disabled={!settings.enabled}
          onChange={(value) => toggle(row.key, value)}
        />
      ))}
      <Text style={styles.note}>{NOTIFICATIONS_PRIVACY_TEXT}</Text>
    </View>
  );
}

function ToggleRow({ title, detail, value, disabled = false, onChange }: {
  title: string; detail: string; value: boolean; disabled?: boolean; onChange: (value: boolean) => void;
}) {
  return (
    <HudPanel corners={['tr']} cut={10} fill={colors.surface} style={[styles.row, disabled && styles.disabled]}>
      <View style={styles.texts}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.detail}>{detail}</Text>
      </View>
      <Switch
        accessibilityLabel={title}
        accessibilityHint={detail}
        value={value}
        disabled={disabled}
        onValueChange={onChange}
        trackColor={{ false: colors.metal, true: colors.data }}
        thumbColor={colors.text}
        ios_backgroundColor={colors.metal}
      />
    </HudPanel>
  );
}

const styles = StyleSheet.create({
  panel: { gap: 10 },
  permission: { gap: 8 },
  warning: { color: colors.warningText, fontSize: 14, lineHeight: 19 },
  state: { color: colors.data, fontFamily: fonts.mono, fontSize: 12, letterSpacing: 0.8 },
  row: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 10 },
  disabled: { opacity: 0.55 },
  texts: { flex: 1, gap: 2 },
  title: { color: colors.title, fontSize: 16, fontWeight: '700' },
  detail: { color: colors.textMuted, fontSize: 12, lineHeight: 16 },
  note: { color: colors.textMuted, fontSize: 12, lineHeight: 17 },
});

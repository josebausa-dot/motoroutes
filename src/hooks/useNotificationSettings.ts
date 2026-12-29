import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import {
  getNotificationPermission,
  requestNotificationPermission,
  type NotificationPermission,
} from '../services/notifications/localNotifications';
import {
  DEFAULT_NOTIFICATION_SETTINGS,
  getNotificationSettings,
  updateNotificationSettings,
  type StoredNotificationSettings,
} from '../services/notifications/notificationSettingsStorage';
import { requestNotificationSync } from '../services/notifications/notificationSync';

export type NotificationToggle = 'enabled' | 'maintenanceKm' | 'dates' | 'groupRides';

/** The Avisos settings and the iOS permission, read again when the rider comes back from Settings. */
export function useNotificationSettings() {
  const [settings, setSettings] = useState<StoredNotificationSettings>(DEFAULT_NOTIFICATION_SETTINGS);
  const [permission, setPermission] = useState<NotificationPermission | null>(null);

  useEffect(() => {
    let active = true;
    const reload = () => {
      void Promise.all([getNotificationSettings(), getNotificationPermission()]).then(([stored, current]) => {
        if (!active) return;
        setSettings(stored);
        setPermission(current);
      });
    };
    reload();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') reload();
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  const toggle = useCallback((key: NotificationToggle, value: boolean) => {
    setSettings((current) => ({ ...current, [key]: value }));
    void updateNotificationSettings({ [key]: value }).catch(() => undefined);
  }, []);

  /** This screen already explains them: straight to the iOS prompt. */
  const allow = useCallback(async () => {
    await updateNotificationSettings({ primerAnswered: true }).catch(() => undefined);
    const granted = await requestNotificationPermission();
    setPermission(granted ? 'granted' : await getNotificationPermission());
    if (granted) void requestNotificationSync();
  }, []);

  return { settings, permission, toggle, allow };
}

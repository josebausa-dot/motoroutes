import AsyncStorage from '@react-native-async-storage/async-storage';
import type { NotificationSettings } from '../../utils/notificationPlan';
import { requestNotificationSync } from './notificationSync';

const NOTIFICATION_SETTINGS_KEY = '@moto-routes/notification-settings';

export interface StoredNotificationSettings extends NotificationSettings {
  /** The rider already answered the explanation before the iOS prompt ("Ahora no" included). */
  primerAnswered: boolean;
}

export const DEFAULT_NOTIFICATION_SETTINGS: StoredNotificationSettings = {
  enabled: true,
  maintenanceKm: true,
  dates: true,
  groupRides: true,
  primerAnswered: false,
};

function isStoredSettings(value: unknown): value is StoredNotificationSettings {
  if (typeof value !== 'object' || value === null) return false;
  const settings = value as Record<string, unknown>;
  return (['enabled', 'maintenanceKm', 'dates', 'groupRides', 'primerAnswered'] as const)
    .every((key) => typeof settings[key] === 'boolean');
}

export async function getNotificationSettings(): Promise<StoredNotificationSettings> {
  try {
    const stored = await AsyncStorage.getItem(NOTIFICATION_SETTINGS_KEY);
    if (stored === null) return DEFAULT_NOTIFICATION_SETTINGS;
    const parsed: unknown = JSON.parse(stored);
    return isStoredSettings(parsed) ? parsed : DEFAULT_NOTIFICATION_SETTINGS;
  } catch {
    return DEFAULT_NOTIFICATION_SETTINGS;
  }
}

let writeQueue: Promise<unknown> = Promise.resolve();

/** Changes some settings (read, change and write in a queue) and checks the scheduled notices. */
export function updateNotificationSettings(change: Partial<StoredNotificationSettings>): Promise<StoredNotificationSettings> {
  const operation = writeQueue.then(async () => {
    const next = { ...(await getNotificationSettings()), ...change };
    await AsyncStorage.setItem(NOTIFICATION_SETTINGS_KEY, JSON.stringify(next));
    return next;
  });
  writeQueue = operation.catch(() => undefined);
  return operation.then((next) => {
    void requestNotificationSync();
    return next;
  });
}

import AsyncStorage from '@react-native-async-storage/async-storage';
import { requestNotificationSync } from './notificationSync';

/** Group rides with "Recordarme 1 h antes" on (their IDs). */
const GROUP_RIDE_REMINDERS_KEY = '@moto-routes/group-ride-reminders';

export async function getGroupRideReminders(): Promise<string[]> {
  try {
    const stored = await AsyncStorage.getItem(GROUP_RIDE_REMINDERS_KEY);
    if (stored === null) return [];
    const parsed: unknown = JSON.parse(stored);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

let writeQueue: Promise<unknown> = Promise.resolve();

export function setGroupRideReminder(rideId: string, on: boolean): Promise<void> {
  const operation = writeQueue.then(async () => {
    const ids = (await getGroupRideReminders()).filter((id) => id !== rideId);
    await AsyncStorage.setItem(GROUP_RIDE_REMINDERS_KEY, JSON.stringify(on ? [...ids, rideId] : ids));
  });
  writeQueue = operation.catch(() => undefined);
  return operation.then(() => {
    void requestNotificationSync();
  });
}

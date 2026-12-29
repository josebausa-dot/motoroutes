import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Linking, Platform } from 'react-native';
import type { PlannedNotification } from '../../utils/notificationPlan';

/** Our notices, among whatever else iOS has scheduled for the app. */
const OUR_PREFIX = 'mr:';

/** Android: the one channel for our notices ("Avisos" in the system settings). */
const ANDROID_CHANNEL = 'default';

export type NotificationPermission = 'granted' | 'undetermined' | 'denied';

/** Shows our notices also with the app open (a banner, without sound). Call once at start. */
export function configureNotifications(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
  if (Platform.OS === 'android') {
    // Android 13+ needs a channel before the permission prompt can appear.
    void Notifications.setNotificationChannelAsync(ANDROID_CHANNEL, {
      name: 'Avisos',
      importance: AndroidImportance.DEFAULT,
    }).catch(() => undefined);
  }
}

export async function getNotificationPermission(): Promise<NotificationPermission> {
  try {
    const status = await Notifications.getPermissionsAsync();
    if (status.granted) return 'granted';
    return status.canAskAgain ? 'undetermined' : 'denied';
  } catch {
    return 'denied';
  }
}

/** The iOS prompt itself; only after our explanation. */
export async function requestNotificationPermission(): Promise<boolean> {
  try {
    const status = await Notifications.requestPermissionsAsync({
      ios: { allowAlert: true, allowSound: true, allowBadge: false },
    });
    return status.granted;
  } catch {
    return false;
  }
}

/**
 * Leaves exactly the planned notices scheduled: cancels ours that are not in
 * the plan (deleted motorcycle, changed date, cancelled ride) and schedules
 * the missing ones. Other notices are left alone.
 */
export async function syncScheduledNotifications(planned: PlannedNotification[]): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const wanted = new Map(planned.map((notice) => [notice.id, notice]));
  const present = new Set<string>();
  for (const request of scheduled) {
    if (!request.identifier.startsWith(OUR_PREFIX)) continue;
    const notice = wanted.get(request.identifier);
    if (notice && request.content.title === notice.title && request.content.body === notice.body) {
      present.add(request.identifier);
    } else {
      await Notifications.cancelScheduledNotificationAsync(request.identifier);
    }
  }
  for (const notice of planned) {
    if (present.has(notice.id)) continue;
    await Notifications.scheduleNotificationAsync({
      identifier: notice.id,
      content: { title: notice.title, body: notice.body },
      // Android: our "Avisos" channel, and an inexact alarm (no exact-alarm permission is
      // declared or asked for), so a notice may come a few minutes late.
      trigger: Platform.OS === 'android'
        ? { type: Notifications.SchedulableTriggerInputTypes.DATE, date: notice.date, channelId: ANDROID_CHANNEL }
        : { type: Notifications.SchedulableTriggerInputTypes.DATE, date: notice.date },
    });
  }
}

/** A notice now (after saving a ride). */
export async function notifyNow(title: string, body: string): Promise<void> {
  await Notifications.scheduleNotificationAsync({ content: { title, body }, trigger: null });
}

/** iOS Settings for the app, when the rider said no to the prompt. */
export function openNotificationSettings(): void {
  void Linking.openSettings().catch(() => undefined);
}

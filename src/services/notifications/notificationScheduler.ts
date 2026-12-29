import { readStoredGroupRideCache } from '../groupRides/groupRideCache';
import { getAllMaintenance } from '../maintenanceStorage';
import { getSavedMotorcycles } from '../motorcycleStorage';
import type { Motorcycle } from '../../types/motorcycle';
import { kmNotifications, plannedDateNotifications } from '../../utils/notificationPlan';
import { getGroupRideReminders } from './groupRideReminderStorage';
import { getNotificationPermission, notifyNow, syncScheduledNotifications } from './localNotifications';
import { getNotificationSettings } from './notificationSettingsStorage';
import { askForNotifications } from './notificationPrimer';

/**
 * Works the date notices out from the saved data and leaves iOS with exactly
 * those. Without permission, or with the notices off, ours are all cancelled.
 */
export async function syncDateNotifications(now: Date = new Date()): Promise<void> {
  if ((await getNotificationPermission()) !== 'granted') return;
  const settings = await getNotificationSettings();
  const [motorcycles, maintenance, cache, reminderRideIds] = await Promise.all([
    getSavedMotorcycles().catch(() => []),
    getAllMaintenance().catch(() => ({ tasks: [], papers: [] })),
    readStoredGroupRideCache(),
    getGroupRideReminders(),
  ]);
  await syncScheduledNotifications(plannedDateNotifications({
    motorcycles,
    tasks: maintenance.tasks,
    papers: maintenance.papers,
    groupRides: cache?.rides ?? [],
    userId: cache?.userId ?? null,
    reminderRideIds,
    settings,
    now,
  }));
}

/**
 * After a saved ride added its km: a notice for each task by km that got close
 * or went overdue with this ride. Nothing without permission or with it off.
 */
export async function notifyMaintenanceAfterRide(motorcycle: Motorcycle, odometerBeforeKm: number, odometerAfterKm: number): Promise<void> {
  try {
    if ((await getNotificationPermission()) !== 'granted') return;
    const settings = await getNotificationSettings();
    if (!settings.enabled || !settings.maintenanceKm) return;
    const { tasks } = await getAllMaintenance();
    for (const notice of kmNotifications(tasks, motorcycle, odometerBeforeKm, odometerAfterKm)) {
      await notifyNow(notice.title, notice.body);
    }
  } catch {
    // The motorcycle's page still shows the task in orange.
  }
}

/**
 * A saved ride added its km to the motorcycle. If it has tasks by km, it is
 * the moment to offer the notices (the first time) and to announce the tasks
 * this ride took into "close" or "overdue".
 */
export async function afterRideKilometres(motorcycle: Motorcycle, odometerBeforeKm: number, distanceKm: number): Promise<void> {
  try {
    const { tasks } = await getAllMaintenance();
    const hasKmTasks = tasks.some((task) => task.motorcycleId === motorcycle.id && task.intervalKm !== null);
    if (!hasKmTasks || !(await askForNotifications('maintenanceKm'))) return;
    await notifyMaintenanceAfterRide(motorcycle, odometerBeforeKm, Math.round((odometerBeforeKm + distanceKm) * 10) / 10);
  } catch {
    // The motorcycle's page still shows the task in orange.
  }
}

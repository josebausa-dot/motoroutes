import { getNotificationPermission, requestNotificationPermission } from './localNotifications';
import { getNotificationSettings, updateNotificationSettings } from './notificationSettingsStorage';
import { requestNotificationSync } from './notificationSync';

/** Why the app wants to send notices now: the explanation before the iOS prompt changes with it. */
export type PrimerReason = 'dates' | 'groupRide' | 'maintenanceKm';

interface PrimerRequest {
  reason: PrimerReason;
  resolve: (granted: boolean) => void;
}

let pending: PrimerRequest | null = null;
const listeners = new Set<(reason: PrimerReason | null) => void>();

function emit(): void {
  for (const listener of listeners) listener(pending?.reason ?? null);
}

/**
 * At the moment notices are useful (a date saved, a reminder asked for, a ride
 * with maintenance by km): true if they can be sent. The first time, it shows
 * our explanation and, only if the rider wants them, the iOS prompt. After
 * "Ahora no" it does not insist: the rider can turn them on in Avisos.
 */
export async function askForNotifications(reason: PrimerReason): Promise<boolean> {
  const permission = await getNotificationPermission();
  if (permission !== 'undetermined') return permission === 'granted';
  const settings = await getNotificationSettings();
  if (settings.primerAnswered || !settings.enabled || pending) return false;
  return new Promise<boolean>((resolve) => {
    pending = { reason, resolve };
    emit();
  });
}

/** The rider's answer to the explanation: "ACTIVAR AVISOS" opens the iOS prompt. */
export async function answerNotificationPrimer(accept: boolean): Promise<void> {
  const request = pending;
  pending = null;
  emit();
  await updateNotificationSettings({ primerAnswered: true }).catch(() => undefined);
  const granted = accept ? await requestNotificationPermission() : false;
  if (granted) void requestNotificationSync();
  request?.resolve(granted);
}

export function subscribeToNotificationPrimer(listener: (reason: PrimerReason | null) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getPendingPrimerReason(): PrimerReason | null {
  return pending?.reason ?? null;
}

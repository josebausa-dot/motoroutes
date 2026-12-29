import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

/**
 * The group alerts' thresholds, chosen on each phone (Controles de salida):
 * how far behind the rider just ahead someone may drop, and how long someone
 * may stand still, before this phone warns (and says it).
 */
export const GROUP_ALERTS_KEY = '@moto-routes/group-ride-alerts';

export const BEHIND_KM_OPTIONS = [1, 2, 3, 5] as const;
export const STOPPED_MINUTES_OPTIONS = [2, 3, 5, 10] as const;

export type BehindKm = (typeof BEHIND_KM_OPTIONS)[number];
export type StoppedMinutes = (typeof STOPPED_MINUTES_OPTIONS)[number];

export interface GroupAlertSettings {
  behindKm: BehindKm;
  stoppedMinutes: StoppedMinutes;
}

export const DEFAULT_GROUP_ALERTS: GroupAlertSettings = { behindKm: 2, stoppedMinutes: 3 };

const isOneOf = <T extends number>(options: readonly T[], value: unknown): value is T =>
  typeof value === 'number' && (options as readonly number[]).includes(value);

export function isGroupAlertSettings(value: unknown): value is GroupAlertSettings {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return isOneOf(BEHIND_KM_OPTIONS, record.behindKm) && isOneOf(STOPPED_MINUTES_OPTIONS, record.stoppedMinutes);
}

let current: GroupAlertSettings = DEFAULT_GROUP_ALERTS;
let loaded = false;
const listeners = new Set<() => void>();
let writeQueue: Promise<void> = Promise.resolve();

function publish(next: GroupAlertSettings) {
  current = next;
  for (const listener of listeners) listener();
}

/** Reads the stored thresholds once; anything unreadable falls back to the defaults. */
export async function loadGroupAlertSettings(): Promise<GroupAlertSettings> {
  if (loaded) return current;
  try {
    const stored = await AsyncStorage.getItem(GROUP_ALERTS_KEY);
    const parsed: unknown = stored === null ? null : JSON.parse(stored);
    if (!loaded) publish(isGroupAlertSettings(parsed) ? parsed : DEFAULT_GROUP_ALERTS);
  } catch {
    // The defaults stay.
  }
  loaded = true;
  return current;
}

/** Changes one or both thresholds; writes go in order, so a quick change of mind is not lost. */
export function saveGroupAlertSettings(change: Partial<GroupAlertSettings>): Promise<void> {
  loaded = true;
  const next = { ...current, ...change };
  if (!isGroupAlertSettings(next)) return Promise.resolve();
  publish(next);
  const write = () => AsyncStorage.setItem(GROUP_ALERTS_KEY, JSON.stringify(next));
  const queued = writeQueue.then(write, write);
  writeQueue = queued.catch(() => undefined);
  return queued.catch(() => undefined);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  void loadGroupAlertSettings();
  return () => {
    listeners.delete(listener);
  };
}

export function useGroupAlertSettings(): GroupAlertSettings {
  return useSyncExternalStore(subscribe, () => current, () => current);
}

/** Tests only. */
export function resetGroupAlertSettingsForTests() {
  current = DEFAULT_GROUP_ALERTS;
  loaded = false;
  listeners.clear();
  writeQueue = Promise.resolve();
}

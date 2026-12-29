import AsyncStorage from '@react-native-async-storage/async-storage';
import type { GroupRide } from '../../types/groupRide';
import { requestNotificationSync } from '../notifications/notificationSync';
import { isGroupRide } from './groupRideGuards';

/**
 * The last list of group rides, on the phone: on the day of the ride the time
 * and the meeting point still show without coverage in the mountains. It is
 * kept for the signed-in rider only and deleted when they sign out or delete
 * the account.
 */
export const GROUP_RIDES_CACHE_KEY = '@moto-routes/group-rides';

export interface GroupRideCache {
  userId: string;
  /** ISO 8601: when the list was loaded from the server. */
  savedAt: string;
  rides: GroupRide[];
}

let writeQueue: Promise<void> = Promise.resolve();

function enqueue(write: () => Promise<void>): Promise<void> {
  const next = writeQueue.then(write, write);
  writeQueue = next.catch(() => undefined);
  return next;
}

/** The cached list of whoever is signed in (the notices of Quedadas), or null. */
export async function readStoredGroupRideCache(): Promise<GroupRideCache | null> {
  try {
    const stored = await AsyncStorage.getItem(GROUP_RIDES_CACHE_KEY);
    if (!stored) return null;
    const parsed: unknown = JSON.parse(stored);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const cache = parsed as Record<string, unknown>;
    if (typeof cache.userId !== 'string' || typeof cache.savedAt !== 'string' || !Array.isArray(cache.rides)) return null;
    return { userId: cache.userId, savedAt: cache.savedAt, rides: cache.rides.filter(isGroupRide) };
  } catch {
    return null;
  }
}

/** The cached list of this rider, or null (none, another rider's, or not valid). */
export async function readGroupRideCache(userId: string): Promise<GroupRideCache | null> {
  const cache = await readStoredGroupRideCache();
  return cache?.userId === userId ? cache : null;
}

export function saveGroupRideCache(userId: string, rides: GroupRide[]): Promise<void> {
  const cache: GroupRideCache = { userId, savedAt: new Date().toISOString(), rides };
  return enqueue(() => AsyncStorage.setItem(GROUP_RIDES_CACHE_KEY, JSON.stringify(cache))).then(() => {
    void requestNotificationSync();
  });
}

export function clearGroupRideCache(): Promise<void> {
  return enqueue(() => AsyncStorage.removeItem(GROUP_RIDES_CACHE_KEY)).then(() => {
    void requestNotificationSync();
  });
}

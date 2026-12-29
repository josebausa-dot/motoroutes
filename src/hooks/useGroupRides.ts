import { useSyncExternalStore } from 'react';
import { currentUserId } from '../services/account/accountService';
import { clearGroupRideCache, readGroupRideCache, saveGroupRideCache } from '../services/groupRides/groupRideCache';
import { GroupRideError, listGroupRides } from '../services/groupRides/groupRideService';
import { endGroupLiveSession } from '../services/groupRides/live/groupLiveSession';
import type { GroupRide } from '../types/groupRide';

export interface GroupRidesState {
  rides: GroupRide[];
  /** The signed-in rider, to tell their own answer and whether they created a ride. */
  userId: string | null;
  loading: boolean;
  /** The list shown is the one saved on the phone (no connection); savedAt says from when. */
  offlineSince: string | null;
  error: string | null;
}

const initial: GroupRidesState = { rides: [], userId: null, loading: false, offlineSince: null, error: null };
let state: GroupRidesState = initial;
const listeners = new Set<() => void>();
let loading: Promise<void> | null = null;
/** A reload queued behind the one under way (which may have started before a change). */
let queued: Promise<void> | null = null;

function set(next: Partial<GroupRidesState>) {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

async function load(): Promise<void> {
  set({ loading: true });
  const userId = await currentUserId().catch(() => null);
  if (!userId) {
    set({ ...initial });
    return;
  }
  try {
    const rides = await listGroupRides();
    set({ rides, userId, loading: false, offlineSince: null, error: null });
    await saveGroupRideCache(userId, rides).catch(() => undefined);
  } catch (error) {
    const message = error instanceof GroupRideError ? error.message : 'No se pudieron cargar las quedadas.';
    // Without connection, the last list saved on the phone (only if nothing newer is on screen).
    const cache = state.userId === userId && state.rides.length > 0 ? null : await readGroupRideCache(userId);
    set(cache
      ? { rides: cache.rides, userId, loading: false, offlineSince: cache.savedAt, error: message }
      : { userId, loading: false, error: message });
  }
}

/**
 * Loads the list from the server (one request at a time); called on focus, on pull and after each change.
 * If a load is under way it may have started before the change, so one more runs after it (only one).
 */
export function refreshGroupRides(): Promise<void> {
  if (!loading) {
    loading = load().finally(() => {
      loading = null;
    });
    return loading;
  }
  if (!queued) {
    queued = loading.then(() => {
      queued = null;
      return refreshGroupRides();
    });
  }
  return queued;
}

/** After signing out or deleting the account: nothing of the previous rider stays, on screen or saved. */
export async function resetGroupRides(): Promise<void> {
  set({ ...initial });
  // Signed out: stop sharing the position with any group ride too.
  await endGroupLiveSession();
  await clearGroupRideCache().catch(() => undefined);
}

/** The group rides of the signed-in rider, shared by the list and the detail. Load with refreshGroupRides. */
export function useGroupRides(): GroupRidesState {
  return useSyncExternalStore(subscribe, () => state);
}

/** The current list, outside React (after creating a ride, to share it). */
export function getGroupRidesSnapshot(): GroupRidesState {
  return state;
}

/** Tests only. */
export function resetGroupRidesForTests() {
  state = initial;
  loading = null;
  queued = null;
  listeners.clear();
}

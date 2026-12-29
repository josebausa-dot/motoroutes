import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

/**
 * How the group card in Salida was left the last time: one compact line
 * (the default, so the map and the route stay in view) or the list.
 */
export const GROUP_CARD_KEY = '@moto-routes/group-ride-card';

export type GroupCardMode = 'compact' | 'list';

export function isGroupCardMode(value: unknown): value is GroupCardMode {
  return value === 'compact' || value === 'list';
}

let current: GroupCardMode = 'compact';
let loaded = false;
const listeners = new Set<() => void>();
let writeQueue: Promise<void> = Promise.resolve();

function publish(next: GroupCardMode) {
  current = next;
  for (const listener of listeners) listener();
}

/** Reads the stored choice once; anything unreadable leaves the compact line. */
export async function loadGroupCardMode(): Promise<GroupCardMode> {
  if (loaded) return current;
  try {
    const stored = await AsyncStorage.getItem(GROUP_CARD_KEY);
    const parsed: unknown = stored === null ? null : JSON.parse(stored);
    if (!loaded && isGroupCardMode(parsed)) publish(parsed);
  } catch {
    // The compact line stays.
  }
  loaded = true;
  return current;
}

/** Keeps the choice; writes go in order, so quick taps are not lost. */
export function saveGroupCardMode(next: GroupCardMode): Promise<void> {
  loaded = true;
  publish(next);
  const write = () => AsyncStorage.setItem(GROUP_CARD_KEY, JSON.stringify(next));
  const queued = writeQueue.then(write, write);
  writeQueue = queued.catch(() => undefined);
  return queued.catch(() => undefined);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  void loadGroupCardMode();
  return () => {
    listeners.delete(listener);
  };
}

export function useGroupCardMode(): GroupCardMode {
  return useSyncExternalStore(subscribe, () => current, () => current);
}

/** Tests only. */
export function resetGroupCardModeForTests() {
  current = 'compact';
  loaded = false;
  listeners.clear();
  writeQueue = Promise.resolve();
}

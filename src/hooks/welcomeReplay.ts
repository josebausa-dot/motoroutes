import { useSyncExternalStore } from 'react';

/**
 * "Ver bienvenida otra vez" (development only): Salida's controls ask for it and
 * App shows the welcome over the tabs. Kept apart from useWelcomeGate so Salida
 * does not load the welcome's storage.
 */
let replayRequested = false;
const listeners = new Set<() => void>();

export function setWelcomeReplay(value: boolean): void {
  replayRequested = value;
  for (const listener of listeners) listener();
}

export function requestWelcomeReplay(): void {
  setWelcomeReplay(true);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const getReplay = () => replayRequested;

/** Whether a replay was asked for and not finished yet. */
export function useWelcomeReplay(): boolean {
  return useSyncExternalStore(subscribe, getReplay);
}

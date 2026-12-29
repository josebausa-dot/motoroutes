import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

/**
 * The group ride whose position this phone is sharing. It is saved on the
 * phone so the background GPS task knows where to send (it may run with no
 * screen mounted). Sharing stops when it is paused or ended, and at
 * `expiresAt` (12 hours after the start time) at the latest.
 */
export const GROUP_LIVE_SESSION_KEY = '@moto-routes/group-ride-session';
export const GROUP_LIVE_VOICE_KEY = '@moto-routes/group-ride-voice';
/** Sharing is allowed from 2 hours before the start time to 12 hours after (the server checks the same). */
export const LIVE_BEFORE_MS = 2 * 60 * 60 * 1000;
export const LIVE_AFTER_MS = 12 * 60 * 60 * 1000;

export interface GroupLiveSession {
  rideId: string;
  userId: string;
  /** ISO 8601: the end of the sharing window. */
  expiresAt: string;
  /** The ride is paused: nothing is sent or received until it resumes. */
  paused: boolean;
}

/** Whether a ride starting at `startsAt` can be shared now. */
export function isInLiveWindow(startsAt: string, now: number = Date.now()): boolean {
  const start = Date.parse(startsAt);
  return now >= start - LIVE_BEFORE_MS && now <= start + LIVE_AFTER_MS;
}

function isSession(value: unknown): value is GroupLiveSession {
  if (typeof value !== 'object' || value === null) return false;
  const session = value as Record<string, unknown>;
  return typeof session.rideId === 'string' && session.rideId.length > 0
    && typeof session.userId === 'string' && session.userId.length > 0
    && typeof session.expiresAt === 'string' && Number.isFinite(Date.parse(session.expiresAt))
    && typeof session.paused === 'boolean';
}

/** undefined: not read from the phone yet. */
let current: GroupLiveSession | null | undefined;
const listeners = new Set<() => void>();
let writeQueue: Promise<void> = Promise.resolve();

function publish(next: GroupLiveSession | null): Promise<void> {
  current = next;
  listeners.forEach((listener) => listener());
  const write = () => (next
    ? AsyncStorage.setItem(GROUP_LIVE_SESSION_KEY, JSON.stringify(next))
    : AsyncStorage.removeItem(GROUP_LIVE_SESSION_KEY));
  const queued = writeQueue.then(write, write);
  writeQueue = queued.catch(() => undefined);
  return queued.catch(() => undefined);
}

/** The session, read from the phone the first time; an expired one is dropped. */
/** The stored session as it is, even if it has expired (the sender still has to say goodbye). */
export async function readGroupLiveSession(): Promise<GroupLiveSession | null> {
  if (current === undefined) {
    try {
      const stored = await AsyncStorage.getItem(GROUP_LIVE_SESSION_KEY);
      const parsed: unknown = stored ? JSON.parse(stored) : null;
      // Another call may have set it meanwhile.
      if (current === undefined) current = isSession(parsed) ? parsed : null;
    } catch {
      if (current === undefined) current = null;
    }
  }
  return current ?? null;
}

/** The session in force: an expired one is removed and not returned. */
export async function loadGroupLiveSession(now: number = Date.now()): Promise<GroupLiveSession | null> {
  const session = await readGroupLiveSession();
  if (session && Date.parse(session.expiresAt) <= now) {
    await publish(null);
    return null;
  }
  return session;
}

export function startGroupLiveSession(rideId: string, userId: string, startsAt: string): Promise<void> {
  const expiresAt = new Date(Date.parse(startsAt) + LIVE_AFTER_MS).toISOString();
  return publish({ rideId, userId, expiresAt, paused: false });
}

export function setGroupLiveSessionPaused(paused: boolean): Promise<void> {
  return current && current.paused !== paused ? publish({ ...current, paused }) : Promise.resolve();
}

export function endGroupLiveSession(): Promise<void> {
  return publish(null);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (current === undefined) void loadGroupLiveSession();
  return () => listeners.delete(listener);
}

/** The session for the screens (null until read from the phone). */
export function useGroupLiveSession(): GroupLiveSession | null {
  return useSyncExternalStore(subscribe, () => current ?? null);
}

/** Spoken alerts: on unless the rider turned them off in the consent sheet. */
export async function readVoiceAlerts(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(GROUP_LIVE_VOICE_KEY)) !== 'false';
  } catch {
    return true;
  }
}

export function saveVoiceAlerts(enabled: boolean): Promise<void> {
  return AsyncStorage.setItem(GROUP_LIVE_VOICE_KEY, enabled ? 'true' : 'false').catch(() => undefined);
}

/** Tests only. */
export function resetGroupLiveSessionForTests() {
  current = undefined;
  listeners.clear();
  writeQueue = Promise.resolve();
}

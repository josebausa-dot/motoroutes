import type { LocationObject } from 'expo-location';
import { subscribeToRideLocations } from '../../backgroundLocation';
import { getSupabase } from '../../supabase/supabaseClient';
import { readSupabaseConfig } from '../../supabase/supabaseConfig';
import { toSpeedKmh } from '../../../utils/rideMetrics';
import { groupRideTopic, LEAVE_EVENT, POSITION_EVENT, REGROUP_EVENT, type PositionMessage } from './groupLiveMessages';
import { endGroupLiveSession, readGroupLiveSession, type GroupLiveSession } from './groupLiveSession';

/**
 * Sends the rider's position to the group with Realtime Broadcast's REST API,
 * from the background GPS task too: a plain HTTPS request with the session's
 * token, which works with the screen locked (no websocket to keep awake). The
 * channel is private, so the server checks with RLS that the rider goes to the
 * ride and is within its time window. Nothing is stored on the server.
 *
 * Every 15 s while moving and every 60 s while stopped (a sign of life, so the
 * others do not see "sin señal"): with 4 riders, about 15,000 messages in a
 * 4-hour ride.
 */
export const SEND_MOVING_MS = 15_000;
export const SEND_STOPPED_MS = 60_000;
export const MOVING_SPEED_KMH = 5;

let lastSentAt: number | null = null;
let sending = false;

/** Whether a position is due: 15 s after the last one while moving, 60 s while stopped. */
export function isPositionDue(now: number, speedKmh: number | null, last: number | null): boolean {
  if (last === null) return true;
  const interval = speedKmh !== null && speedKmh >= MOVING_SPEED_KMH ? SEND_MOVING_MS : SEND_STOPPED_MS;
  return now - last >= interval;
}

const round = (value: number) => Math.round(value * 1e5) / 1e5;

export function positionMessage(userId: string, location: LocationObject): PositionMessage {
  const speed = toSpeedKmh(location.coords.speed);
  const heading = location.coords.heading;
  return {
    u: userId,
    lat: round(location.coords.latitude),
    lon: round(location.coords.longitude),
    s: speed === null ? null : Math.round(Math.max(0, speed)),
    h: typeof heading === 'number' && Number.isFinite(heading) && heading >= 0 ? Math.round(heading) % 360 : null,
    t: location.timestamp,
  };
}

type SendResult = 'sent' | 'denied' | 'failed';

/** One Broadcast message to the ride's private channel. 'denied': the server no longer lets this rider share. */
async function broadcast(rideId: string, event: string, payload: object): Promise<SendResult> {
  const config = readSupabaseConfig();
  const supabase = getSupabase();
  if (!config || !supabase) return 'failed';
  try {
    // Reads the session from the Keychain and renews the token if it expired.
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return 'denied';
    const response = await fetch(
      `${config.url}/realtime/v1/api/broadcast/${encodeURIComponent(groupRideTopic(rideId))}/events/${event}?private=true`,
      {
        method: 'POST',
        headers: { apikey: config.key, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
    );
    if (response.status === 401 || response.status === 403) return 'denied';
    return response.ok ? 'sent' : 'failed';
  } catch {
    return 'failed';
  }
}

/** Tells the group the regroup point changed (no data: they read the ride again). */
export async function sendRegroupPing(rideId: string): Promise<boolean> {
  return (await broadcast(rideId, REGROUP_EVENT, {})) === 'sent';
}

/** Stops sharing: says so to the group (they take the rider off the map) and forgets the session. */
export async function stopSharing(session: GroupLiveSession | null): Promise<void> {
  lastSentAt = null;
  await endGroupLiveSession();
  if (session) await broadcast(session.rideId, LEAVE_EVENT, { u: session.userId });
}

/** "Me voy" when the ride is paused, without ending the session. */
export async function sendLeave(session: GroupLiveSession): Promise<void> {
  lastSentAt = null;
  await broadcast(session.rideId, LEAVE_EVENT, { u: session.userId });
}

/**
 * Sends the newest of these locations if it is due. Called by the background
 * GPS task with each batch, and by Salida in the foreground (also as a sign of
 * life while stopped).
 */
export async function shareRideLocations(locations: LocationObject[], now: number = Date.now()): Promise<void> {
  const latest = locations[locations.length - 1];
  if (!latest || sending) return;
  const session = await readGroupLiveSession();
  if (!session || session.paused) return;
  if (Date.parse(session.expiresAt) <= now) {
    await stopSharing(session);
    return;
  }
  if (!isPositionDue(now, toSpeedKmh(latest.coords.speed), lastSentAt)) return;
  sending = true;
  lastSentAt = now;
  try {
    const result = await broadcast(session.rideId, POSITION_EVENT, positionMessage(session.userId, latest));
    // Removed, cancelled, signed out or out of the window: stop for good.
    if (result === 'denied') await stopSharing(null);
  } finally {
    sending = false;
  }
}

let registered = false;

/** Registers the sender on the background GPS task; called once from index.ts. */
export function registerGroupPositionSender(): void {
  if (registered) return;
  registered = true;
  subscribeToRideLocations((locations) => {
    void shareRideLocations(locations);
  });
}

/** Tests only. */
export function resetPositionSenderForTests() {
  lastSentAt = null;
  sending = false;
}

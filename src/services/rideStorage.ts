import type { SQLiteDatabase } from 'expo-sqlite';
import type { RecordedRoute, RoutePoint } from '../types/route';
import { partitionAndQuarantine } from './quarantineStorage';
import { getRideDatabase, insertRidePoints, type RideStatus } from './rideDatabase';
import { isRecordedRoute } from './routeStorage';

/**
 * Recorded rides in SQLite. Every GPS point is written as soon as it arrives,
 * so a ride survives the app being closed or killed mid-recording.
 */

const RIDES_QUARANTINE_SOURCE = 'sqlite:rides';
let writeQueue: Promise<void> = Promise.resolve();

/** Writes run one after another, in call order, so a point never overtakes its ride. */
function enqueueWrite<T = void>(write: (database: SQLiteDatabase) => Promise<T>): Promise<T> {
  const operation = writeQueue.then(async () => write(await getRideDatabase()));
  writeQueue = operation.then(() => undefined, () => undefined);
  return operation;
}

interface RideRow {
  id: string;
  name: string;
  date: string;
  status: RideStatus;
  distance_km: number;
  elapsed_ms: number;
  resumed_at: number | null;
  max_speed_kmh: number | null;
  motorcycle_id: string | null;
}

interface PointRow {
  ride_id: string;
  latitude: number;
  longitude: number;
  timestamp: number;
  speed: number;
  altitude: number | null;
  lean_deg: number | null;
}

const RIDE_STATUSES: readonly string[] = ['recording', 'paused', 'finished', 'saved'];

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isRideRow(value: unknown): value is RideRow {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const row = value as Record<string, unknown>;
  return (
    typeof row.id === 'string' &&
    typeof row.name === 'string' &&
    typeof row.date === 'string' &&
    typeof row.status === 'string' && RIDE_STATUSES.includes(row.status) &&
    isFiniteNumber(row.distance_km) &&
    isFiniteNumber(row.elapsed_ms) &&
    (row.resumed_at === null || isFiniteNumber(row.resumed_at)) &&
    (row.max_speed_kmh === null || isFiniteNumber(row.max_speed_kmh)) &&
    (row.motorcycle_id === null || typeof row.motorcycle_id === 'string')
  );
}

function isPointRow(value: unknown): value is PointRow {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const row = value as Record<string, unknown>;
  return (
    typeof row.ride_id === 'string' &&
    isFiniteNumber(row.latitude) &&
    isFiniteNumber(row.longitude) &&
    isFiniteNumber(row.timestamp) &&
    isFiniteNumber(row.speed) &&
    (row.altitude === null || isFiniteNumber(row.altitude)) &&
    (row.lean_deg === null || isFiniteNumber(row.lean_deg))
  );
}

/**
 * Turns rows into rides. Rows that do not form a valid ride are returned as they
 * are, so the caller can quarantine them. For a ride interrupted while recording,
 * the time since the last resume is counted up to its last point.
 */
function buildRideCandidates(rideRows: unknown[], pointRows: unknown[]): unknown[] {
  const pointsByRide = new Map<string, RoutePoint[]>();
  for (const row of pointRows) {
    if (!isPointRow(row)) {
      continue;
    }
    const points = pointsByRide.get(row.ride_id) ?? [];
    const point: RoutePoint = {
      latitude: row.latitude,
      longitude: row.longitude,
      timestamp: row.timestamp,
      speed: row.speed,
    };
    if (row.altitude !== null) {
      point.altitude = row.altitude;
    }
    if (row.lean_deg !== null) {
      point.leanDeg = row.lean_deg;
    }
    points.push(point);
    pointsByRide.set(row.ride_id, points);
  }

  return rideRows.map((row) => {
    if (!isRideRow(row)) {
      return row;
    }
    const points = pointsByRide.get(row.id) ?? [];
    const lastPoint = points[points.length - 1];
    const runningMs = row.resumed_at !== null && lastPoint
      ? Math.max(0, lastPoint.timestamp - row.resumed_at)
      : 0;
    const route: RecordedRoute = {
      id: row.id,
      name: row.name,
      points,
      distanceKm: row.distance_km,
      durationSeconds: Math.floor((row.elapsed_ms + runningMs) / 1000),
      date: row.date,
    };
    if (row.max_speed_kmh !== null) {
      route.maxSpeedKmh = row.max_speed_kmh;
    }
    if (row.motorcycle_id !== null) {
      route.motorcycleId = row.motorcycle_id;
    }
    return route;
  });
}

/** Loads the rides matching a condition, newest first, quarantining the invalid ones. */
async function loadRides(condition: string, params: (string | number)[]): Promise<RecordedRoute[]> {
  const database = await getRideDatabase();
  const rideRows = await database.getAllAsync<unknown>(
    `SELECT id, name, date, status, distance_km, elapsed_ms, resumed_at, max_speed_kmh, motorcycle_id
     FROM rides WHERE ${condition} ORDER BY date DESC`,
    params,
  );
  const pointRows = await database.getAllAsync<unknown>(
    `SELECT ride_id, latitude, longitude, timestamp, speed, altitude, lean_deg FROM ride_points
     WHERE ride_id IN (SELECT id FROM rides WHERE ${condition})
     ORDER BY ride_id, id`,
    params,
  );
  return partitionAndQuarantine(
    RIDES_QUARANTINE_SOURCE,
    buildRideCandidates(rideRows, pointRows),
    isRecordedRoute,
  );
}

// ---- Recording ----

/** Creates the ride in progress with its first point(s). */
export function startRide(route: RecordedRoute, resumedAt: number): Promise<void> {
  return enqueueWrite((database) =>
    database.withTransactionAsync(async () => {
      await database.runAsync(
        `INSERT INTO rides
           (id, name, date, status, distance_km, elapsed_ms, resumed_at, max_speed_kmh, motorcycle_id)
         VALUES (?, ?, ?, 'recording', ?, 0, ?, ?, ?)`,
        [
          route.id,
          route.name,
          route.date,
          route.distanceKm,
          resumedAt,
          route.maxSpeedKmh ?? null,
          route.motorcycleId ?? null,
        ],
      );
      await insertRidePoints(database, route.id, route.points);
    }),
  );
}

/** Adds one GPS point to the ride in progress and stores its new distance and maximum speed. */
export function appendRidePoint(
  rideId: string,
  point: RoutePoint,
  distanceKm: number,
  maxSpeedKmh: number,
): Promise<void> {
  return enqueueWrite((database) =>
    database.withTransactionAsync(async () => {
      await insertRidePoints(database, rideId, [point]);
      await database.runAsync(
        'UPDATE rides SET distance_km = ?, max_speed_kmh = ? WHERE id = ?',
        [distanceKm, maxSpeedKmh, rideId],
      );
    }),
  );
}

/** Stores the time recorded so far; the GPS is off while paused. */
export function pauseRide(rideId: string, elapsedMs: number): Promise<void> {
  return enqueueWrite(async (database) => {
    await database.runAsync(
      "UPDATE rides SET status = 'paused', elapsed_ms = ?, resumed_at = NULL WHERE id = ?",
      [elapsedMs, rideId],
    );
  });
}

export function resumeRide(rideId: string, resumedAt: number): Promise<void> {
  return enqueueWrite(async (database) => {
    await database.runAsync(
      "UPDATE rides SET status = 'recording', resumed_at = ? WHERE id = ?",
      [resumedAt, rideId],
    );
  });
}

/** Marks the ride as ended; it stays out of the history until it is saved. */
export function finishRide(rideId: string, distanceKm: number, elapsedMs: number): Promise<void> {
  return enqueueWrite(async (database) => {
    await database.runAsync(
      "UPDATE rides SET status = 'finished', distance_km = ?, elapsed_ms = ?, resumed_at = NULL WHERE id = ?",
      [distanceKm, elapsedMs, rideId],
    );
  });
}

/**
 * The most recent ride that was not saved (finished, or interrupted by a crash),
 * started before the given time so the ride being recorded now is never offered.
 */
export async function getUnsavedRide(startedBefore: Date): Promise<RecordedRoute | null> {
  const rides = await loadRides("status != 'saved'", []);
  const limit = startedBefore.getTime();
  return rides.find((ride) => Date.parse(ride.date) < limit) ?? null;
}

/** Deletes a ride that was never saved, with its points. Saved rides are left alone. */
export function discardRide(rideId: string): Promise<void> {
  return enqueueWrite(async (database) => {
    await database.runAsync("DELETE FROM rides WHERE id = ? AND status != 'saved'", [rideId]);
  });
}

// ---- History ----

/** Loads the saved rides, newest first. Invalid ones go to the quarantine. */
export function getSavedRoutes(): Promise<RecordedRoute[]> {
  return loadRides("status = 'saved'", []);
}

export async function getSavedRoute(routeId: string): Promise<RecordedRoute | null> {
  const [route] = await loadRides("status = 'saved' AND id = ?", [routeId]);
  return route ?? null;
}

/**
 * Any ride by ID, saved or not (e.g. the one just finished, for the save screen).
 * Waits for the pending writes first, so a ride finished a moment ago is complete.
 */
export async function getRide(rideId: string): Promise<RecordedRoute | null> {
  await writeQueue;
  const [route] = await loadRides('id = ?', [rideId]);
  return route ?? null;
}

/**
 * Saves a ride to the history, replacing one with the same ID. The points are
 * usually in the database already; they are only rewritten if they differ.
 * Resolves to true when the ride enters the history now, false if it was already
 * saved, so its kilometres are added to the motorcycle only once.
 */
export function saveRoute(route: RecordedRoute): Promise<boolean> {
  if (!isRecordedRoute(route)) {
    return Promise.reject(new Error('La ruta no contiene datos válidos.'));
  }
  return enqueueWrite(async (database) => {
    let isNewInHistory = true;
    await database.withTransactionAsync(async () => {
      const existing = await database.getFirstAsync<unknown>(
        'SELECT status FROM rides WHERE id = ?',
        [route.id],
      );
      isNewInHistory = !(
        typeof existing === 'object' && existing !== null &&
        (existing as Record<string, unknown>).status === 'saved'
      );
      await database.runAsync(
        `INSERT INTO rides
           (id, name, date, status, distance_km, elapsed_ms, resumed_at, max_speed_kmh, motorcycle_id)
         VALUES (?, ?, ?, 'saved', ?, ?, NULL, ?, ?)
         ON CONFLICT (id) DO UPDATE SET
           name = excluded.name, date = excluded.date, status = 'saved',
           distance_km = excluded.distance_km, elapsed_ms = excluded.elapsed_ms, resumed_at = NULL,
           max_speed_kmh = excluded.max_speed_kmh, motorcycle_id = excluded.motorcycle_id`,
        [
          route.id,
          route.name,
          route.date,
          route.distanceKm,
          route.durationSeconds * 1000,
          route.maxSpeedKmh ?? null,
          route.motorcycleId ?? null,
        ],
      );
      const countRow = await database.getFirstAsync<unknown>(
        'SELECT COUNT(*) AS count FROM ride_points WHERE ride_id = ?',
        [route.id],
      );
      const storedCount =
        typeof countRow === 'object' && countRow !== null
          ? (countRow as Record<string, unknown>).count
          : 0;
      if (storedCount !== route.points.length) {
        await database.runAsync('DELETE FROM ride_points WHERE ride_id = ?', [route.id]);
        await insertRidePoints(database, route.id, route.points);
      }
    });
    return isNewInHistory;
  });
}

/** Removes a saved ride and its points. */
export function deleteRoute(routeId: string): Promise<void> {
  return enqueueWrite(async (database) => {
    await database.runAsync('DELETE FROM rides WHERE id = ?', [routeId]);
  });
}

// ---- Garage figures ----

/** What a motorcycle has done this year (the lime strip under the one in use in Garaje). */
export interface MotorcycleYearStats {
  distanceKm: number;
  rides: number;
  /** Missing if none of those rides stored it. */
  maxSpeedKmh: number | null;
}

function isYearStatsRow(value: unknown): value is { rides: number; distance_km: number; max_speed_kmh: number | null } {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const row = value as Record<string, unknown>;
  return isFiniteNumber(row.rides) && isFiniteNumber(row.distance_km)
    && (row.max_speed_kmh === null || isFiniteNumber(row.max_speed_kmh));
}

/**
 * The saved rides of a motorcycle in the calendar year of `now` (local time):
 * kilometres, how many and the top speed. One summary query, without loading points.
 */
export async function getMotorcycleYearStats(motorcycleId: string, now: Date = new Date()): Promise<MotorcycleYearStats> {
  const database = await getRideDatabase();
  const from = new Date(now.getFullYear(), 0, 1).toISOString();
  const to = new Date(now.getFullYear() + 1, 0, 1).toISOString();
  const row = await database.getFirstAsync<unknown>(
    `SELECT COUNT(*) AS rides, COALESCE(SUM(distance_km), 0) AS distance_km, MAX(max_speed_kmh) AS max_speed_kmh
     FROM rides WHERE status = 'saved' AND motorcycle_id = ? AND date >= ? AND date < ?`,
    [motorcycleId, from, to],
  );
  if (!isYearStatsRow(row)) {
    throw new Error('No se pudieron leer las cifras de la moto.');
  }
  return { distanceKm: row.distance_km, rides: row.rides, maxSpeedKmh: row.max_speed_kmh };
}

// ---- Year summary ----

/** One saved ride, without its points: what the year summary needs. */
export interface RideSummary {
  id: string;
  name: string;
  /** ISO 8601, when recording started. */
  date: string;
  distanceKm: number;
  /** Time recording, without the pauses. */
  durationSeconds: number;
  /** null in rides recorded before it was stored. */
  maxSpeedKmh: number | null;
  /** null if no motorcycle was chosen (or before it was stored). */
  motorcycleId: string | null;
  /** Largest lean of its points, either side (as in the ride detail); null without lean. */
  maxLeanDeg: number | null;
}

function isRideSummaryRow(value: unknown): value is {
  id: string; name: string; date: string; distance_km: number; elapsed_ms: number;
  max_speed_kmh: number | null; motorcycle_id: string | null; max_lean_deg: number | null;
} {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const row = value as Record<string, unknown>;
  return typeof row.id === 'string' && typeof row.name === 'string' && typeof row.date === 'string'
    && !Number.isNaN(Date.parse(row.date))
    && isFiniteNumber(row.distance_km) && isFiniteNumber(row.elapsed_ms)
    && (row.max_speed_kmh === null || isFiniteNumber(row.max_speed_kmh))
    && (row.motorcycle_id === null || typeof row.motorcycle_id === 'string')
    && (row.max_lean_deg === null || isFiniteNumber(row.max_lean_deg));
}

/**
 * Every saved ride with its figures and its largest lean, in one query and
 * without loading the GPS points. Rows that do not validate are left out.
 */
export async function getRideSummaries(): Promise<RideSummary[]> {
  const database = await getRideDatabase();
  const rows = await database.getAllAsync<unknown>(
    `SELECT r.id, r.name, r.date, r.distance_km, r.elapsed_ms, r.max_speed_kmh, r.motorcycle_id,
       (SELECT MAX(ABS(p.lean_deg)) FROM ride_points p WHERE p.ride_id = r.id AND p.lean_deg IS NOT NULL) AS max_lean_deg
     FROM rides r WHERE r.status = 'saved' ORDER BY r.date DESC`,
  );
  return rows.filter(isRideSummaryRow).map((row) => ({
    id: row.id,
    name: row.name,
    date: row.date,
    distanceKm: row.distance_km,
    durationSeconds: Math.floor(row.elapsed_ms / 1000),
    maxSpeedKmh: row.max_speed_kmh,
    motorcycleId: row.motorcycle_id,
    maxLeanDeg: row.max_lean_deg,
  }));
}

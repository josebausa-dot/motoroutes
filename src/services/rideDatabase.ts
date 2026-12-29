import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SQLite from 'expo-sqlite';
import type { RecordedRoute, RoutePoint } from '../types/route';
import { quarantineRecords } from './quarantineStorage';
import { isRecordedRoute } from './routeStorage';

const DATABASE_NAME = 'moto-routes.db';

/** AsyncStorage keys used before SQLite. Their rides are imported once and then removed. */
export const LEGACY_SAVED_ROUTES_KEY = '@moto-routes/saved-routes';
export const LEGACY_RIDE_DRAFT_KEY = '@moto-routes/ride-draft';

/**
 * recording/paused: ride in progress (or interrupted by a crash).
 * finished: ended but not saved yet. saved: in the history.
 */
export type RideStatus = 'recording' | 'paused' | 'finished' | 'saved';

const SCHEMA_V1 = `
CREATE TABLE IF NOT EXISTS rides (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  date TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('recording', 'paused', 'finished', 'saved')),
  distance_km REAL NOT NULL DEFAULT 0,
  elapsed_ms REAL NOT NULL DEFAULT 0,
  resumed_at REAL
);
CREATE TABLE IF NOT EXISTS ride_points (
  id INTEGER PRIMARY KEY,
  ride_id TEXT NOT NULL REFERENCES rides(id) ON DELETE CASCADE,
  latitude REAL NOT NULL,
  longitude REAL NOT NULL,
  timestamp REAL NOT NULL,
  speed REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS ride_points_by_ride ON ride_points (ride_id, id);
CREATE INDEX IF NOT EXISTS rides_by_status ON rides (status, date);
`;

/** v2 (P1.3): altitude of each point and the ride's maximum speed. Old rows keep NULL. */
const MIGRATION_V2 = `
ALTER TABLE ride_points ADD COLUMN altitude REAL;
ALTER TABLE rides ADD COLUMN max_speed_kmh REAL;
PRAGMA user_version = 2;
`;

/** v3 (P1.5): the garage motorcycle used for each ride. Old rows keep NULL. */
const MIGRATION_V3 = `
ALTER TABLE rides ADD COLUMN motorcycle_id TEXT;
PRAGMA user_version = 3;
`;

/** v4: lean angle of each point (degrees, right positive). Old rows keep NULL. */
const MIGRATION_V4 = `
ALTER TABLE ride_points ADD COLUMN lean_deg REAL;
PRAGMA user_version = 4;
`;

let databasePromise: Promise<SQLite.SQLiteDatabase> | null = null;

/** Opens the rides database once, creating the tables and importing old AsyncStorage rides. */
export function getRideDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (databasePromise === null) {
    databasePromise = openAndMigrate().catch((error: unknown) => {
      // Let the next call try again instead of caching the failure.
      databasePromise = null;
      throw error;
    });
  }
  return databasePromise;
}

/** Inserts points in order, reusing one prepared statement. */
export async function insertRidePoints(
  database: SQLite.SQLiteDatabase,
  rideId: string,
  points: RoutePoint[],
): Promise<void> {
  const statement = await database.prepareAsync(
    `INSERT INTO ride_points (ride_id, latitude, longitude, timestamp, speed, altitude, lean_deg)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  );
  try {
    for (const point of points) {
      await statement.executeAsync([
        rideId,
        point.latitude,
        point.longitude,
        point.timestamp,
        point.speed,
        point.altitude ?? null,
        point.leanDeg ?? null,
      ]);
    }
  } finally {
    await statement.finalizeAsync();
  }
}

async function openAndMigrate(): Promise<SQLite.SQLiteDatabase> {
  const database = await SQLite.openDatabaseAsync(DATABASE_NAME);
  await database.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

  const versionRow = await database.getFirstAsync<unknown>('PRAGMA user_version');
  const version =
    typeof versionRow === 'object' && versionRow !== null &&
    typeof (versionRow as Record<string, unknown>).user_version === 'number'
      ? (versionRow as { user_version: number }).user_version
      : 0;

  if (version < 1) {
    // New database: create the latest schema and import the old rides in one go.
    const legacyRides = await readLegacyRides();
    await database.withTransactionAsync(async () => {
      await database.execAsync(SCHEMA_V1);
      await database.execAsync(MIGRATION_V2);
      await database.execAsync(MIGRATION_V3);
      await database.execAsync(MIGRATION_V4);
      for (const { route, status } of legacyRides) {
        // Saved rides go first, so a draft of an already saved ride is ignored.
        const result = await database.runAsync(
          `INSERT OR IGNORE INTO rides (id, name, date, status, distance_km, elapsed_ms, resumed_at)
           VALUES (?, ?, ?, ?, ?, ?, NULL)`,
          [route.id, route.name, route.date, status, route.distanceKm, route.durationSeconds * 1000],
        );
        if (result.changes > 0) {
          await insertRidePoints(database, route.id, route.points);
        }
      }
    });
    // The rides are safe in SQLite now; if removing fails, the keys are just ignored.
    await AsyncStorage.removeItem(LEGACY_SAVED_ROUTES_KEY).catch(() => undefined);
    await AsyncStorage.removeItem(LEGACY_RIDE_DRAFT_KEY).catch(() => undefined);
  } else {
    if (version < 2) {
      await database.withTransactionAsync(async () => {
        await database.execAsync(MIGRATION_V2);
      });
    }
    if (version < 3) {
      await database.withTransactionAsync(async () => {
        await database.execAsync(MIGRATION_V3);
      });
    }
    if (version < 4) {
      await database.withTransactionAsync(async () => {
        await database.execAsync(MIGRATION_V4);
      });
    }
  }

  return database;
}

interface LegacyRide {
  route: RecordedRoute;
  status: RideStatus;
}

function parseStored(stored: string): unknown {
  try {
    return JSON.parse(stored);
  } catch {
    return stored;
  }
}

/**
 * Reads the rides kept in AsyncStorage before SQLite. Anything invalid, even an
 * unreadable blob, goes to the quarantine so it is never lost.
 */
async function readLegacyRides(): Promise<LegacyRide[]> {
  const rides: LegacyRide[] = [];

  const storedRoutes = await AsyncStorage.getItem(LEGACY_SAVED_ROUTES_KEY);
  if (storedRoutes !== null) {
    const parsed = parseStored(storedRoutes);
    if (Array.isArray(parsed)) {
      const invalid: unknown[] = [];
      for (const candidate of parsed) {
        if (isRecordedRoute(candidate)) {
          rides.push({ route: candidate, status: 'saved' });
        } else {
          invalid.push(candidate);
        }
      }
      await quarantineRecords(LEGACY_SAVED_ROUTES_KEY, invalid);
    } else {
      await quarantineRecords(LEGACY_SAVED_ROUTES_KEY, [parsed]);
    }
  }

  const storedDraft = await AsyncStorage.getItem(LEGACY_RIDE_DRAFT_KEY);
  if (storedDraft !== null) {
    const parsed = parseStored(storedDraft);
    if (isRecordedRoute(parsed)) {
      rides.push({ route: parsed, status: 'finished' });
    } else {
      await quarantineRecords(LEGACY_RIDE_DRAFT_KEY, [parsed]);
    }
  }

  return rides;
}

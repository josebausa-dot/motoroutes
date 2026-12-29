// node:sqlite is loaded with getBuiltinModule because Jest's resolver does not know it.
const { DatabaseSync } = process.getBuiltinModule('node:sqlite');

jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: (...args) => globalThis.__rideSqlite.openDatabaseAsync(...args),
}));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: (...args) => globalThis.__rideAsyncStorage.getItem(...args),
    setItem: (...args) => globalThis.__rideAsyncStorage.setItem(...args),
    removeItem: (...args) => globalThis.__rideAsyncStorage.removeItem(...args),
  },
}));

// A real SQLite database (node:sqlite) behind the expo-sqlite API the app uses.
const tick = () => new Promise((resolve) => setTimeout(resolve, 1));
const databases = new Map();
const bind = (params) => (params.length === 1 && Array.isArray(params[0]) ? params[0] : params);
function wrap(raw) {
  return {
    raw,
    async execAsync(sql) { await tick(); raw.exec(sql); },
    async runAsync(sql, ...params) {
      await tick();
      const result = raw.prepare(sql).run(...bind(params));
      return { changes: Number(result.changes), lastInsertRowId: Number(result.lastInsertRowid) };
    },
    async getFirstAsync(sql, ...params) { await tick(); return raw.prepare(sql).get(...bind(params)) ?? null; },
    async getAllAsync(sql, ...params) { await tick(); return raw.prepare(sql).all(...bind(params)); },
    async prepareAsync(sql) {
      const statement = raw.prepare(sql);
      return {
        async executeAsync(...params) { await tick(); statement.run(...bind(params)); return {}; },
        async finalizeAsync() {},
      };
    },
    async withTransactionAsync(task) {
      raw.exec('BEGIN');
      try {
        await task();
        raw.exec('COMMIT');
      } catch (error) {
        raw.exec('ROLLBACK');
        throw error;
      }
    },
  };
}
globalThis.__rideSqlite = {
  async openDatabaseAsync(name) {
    await tick();
    if (!databases.has(name)) databases.set(name, wrap(new DatabaseSync(':memory:')));
    return databases.get(name);
  },
};

const storage = new Map();
globalThis.__rideAsyncStorage = {
  async getItem(key) { await tick(); return storage.get(key) ?? null; },
  async setItem(key, value) { await tick(); storage.set(key, value); },
  async removeItem(key) { await tick(); storage.delete(key); },
};

/** Loads fresh copies of the modules, as when the app starts again. */
async function launchApp() {
  jest.resetModules();
  return require('../src/services/rideStorage');
}

const SAVED_KEY = '@moto-routes/saved-routes';
const DRAFT_KEY = '@moto-routes/ride-draft';
const QUARANTINE_KEY = '@moto-routes/quarantine';
const T0 = Date.parse('2026-05-01T10:00:00.000Z');
const point = (offsetSeconds, latitude = 40) => ({
  latitude, longitude: -3, timestamp: T0 + offsetSeconds * 1000, speed: 30,
});
const ride = (id, overrides = {}) => ({
  id,
  name: `Rodada ${id}`,
  points: [point(0), point(10, 40.001)],
  distanceKm: 0.11,
  durationSeconds: 10,
  date: new Date(T0).toISOString(),
  ...overrides,
});
const plain = (value) => JSON.parse(JSON.stringify(value));
const pointCount = () => databases.get('moto-routes.db').raw.prepare('SELECT COUNT(*) AS n FROM ride_points').get().n;
const NOW = new Date(T0 + 3_600_000);

beforeEach(() => {
  databases.clear();
  storage.clear();
});

test('records a ride point by point and offers it after a crash, with its duration up to the last point', async () => {
  let rides = await launchApp();
  const start = ride('r1', { points: [point(0)], distanceKm: 0 });
  await Promise.all([
    rides.startRide(start, T0),
    rides.appendRidePoint('r1', point(30, 40.001), 0.1, 50),
    rides.appendRidePoint('r1', point(60, 40.002), 0.2, 50),
  ]);
  expect(pointCount()).toBe(3);

  // The app is killed here and opened again.
  rides = await launchApp();
  const unsaved = plain(await rides.getUnsavedRide(NOW));
  expect(unsaved.id).toBe('r1');
  expect(unsaved.points.map((p) => p.latitude)).toEqual([40, 40.001, 40.002]);
  expect(unsaved.distanceKm).toBe(0.2);
  expect(unsaved.durationSeconds).toBe(60);
  expect(await rides.getSavedRoutes()).toEqual([]);
});

test('pause, resume and finish keep the recorded time', async () => {
  const rides = await launchApp();
  await rides.startRide(ride('r1', { points: [point(0)] }), T0);
  await rides.appendRidePoint('r1', point(30, 40.001), 0.1, 50);
  await rides.pauseRide('r1', 30_000);
  expect((await rides.getUnsavedRide(NOW)).durationSeconds).toBe(30);
  await rides.resumeRide('r1', T0 + 100_000);
  await rides.appendRidePoint('r1', point(120, 40.002), 0.2, 50);
  expect((await rides.getUnsavedRide(NOW)).durationSeconds).toBe(50);
  await rides.finishRide('r1', 0.25, 55_000);
  const finished = await rides.getUnsavedRide(NOW);
  expect(finished.durationSeconds).toBe(55);
  expect(finished.distanceKm).toBe(0.25);
});

test('never offers a ride started after the screen opened, so the one being recorded is safe', async () => {
  const rides = await launchApp();
  await rides.startRide(ride('now', { points: [point(0)] }), T0);
  expect(await rides.getUnsavedRide(new Date(T0))).toBe(null);
  expect((await rides.getUnsavedRide(new Date(T0 + 1))).id).toBe('now');
});

test('saving moves the ride to the history with its new name, without rewriting its points', async () => {
  const rides = await launchApp();
  await rides.startRide(ride('r1', { points: [point(0)] }), T0);
  await rides.appendRidePoint('r1', point(10, 40.001), 0.11, 50);
  await rides.finishRide('r1', 0.11, 10_000);
  const finished = await rides.getUnsavedRide(NOW);

  await rides.saveRoute({ ...finished, name: 'Puerto de Navacerrada' });
  expect(await rides.getUnsavedRide(NOW)).toBe(null);
  const saved = plain(await rides.getSavedRoutes());
  expect(saved).toEqual([{ ...plain(finished), name: 'Puerto de Navacerrada' }]);
  expect(plain(await rides.getSavedRoute('r1'))).toEqual(saved[0]);
  expect(await rides.getSavedRoute('missing')).toBe(null);
  expect(pointCount()).toBe(2);
});

test('saveRoute also stores a ride that is not in the database yet, and rejects invalid ones', async () => {
  const rides = await launchApp();
  await rides.saveRoute(ride('a'));
  await rides.saveRoute(ride('b', { date: new Date(T0 + 1000).toISOString() }));
  expect((await rides.getSavedRoutes()).map((r) => r.id)).toEqual(['b', 'a']);
  await expect(rides.saveRoute({ ...ride('c'), points: [] })).rejects.toThrow(/no contiene datos válidos/);
});

test('deleting a ride removes its points; discarding never deletes a saved ride', async () => {
  const rides = await launchApp();
  await rides.saveRoute(ride('saved'));
  await rides.startRide(ride('unsaved', { points: [point(0)] }), T0);
  await rides.discardRide('saved');
  await rides.discardRide('unsaved');
  expect((await rides.getSavedRoutes()).map((r) => r.id)).toEqual(['saved']);
  expect(await rides.getUnsavedRide(NOW)).toBe(null);
  expect(pointCount()).toBe(2);
  await rides.deleteRoute('saved');
  expect(await rides.getSavedRoutes()).toEqual([]);
  expect(pointCount()).toBe(0);
});

test('concurrent writes are applied in call order', async () => {
  const rides = await launchApp();
  await Promise.all([
    rides.saveRoute(ride('a')),
    rides.saveRoute(ride('b')),
    rides.deleteRoute('a'),
    rides.saveRoute(ride('c')),
  ]);
  expect((await rides.getSavedRoutes()).map((r) => r.id).sort()).toEqual(['b', 'c']);
});

test('imports the old AsyncStorage rides once, quarantines invalid ones and removes the old keys', async () => {
  const broken = { id: 'broken', points: [] };
  storage.set(SAVED_KEY, JSON.stringify([ride('a'), broken, ride('dup')]));
  storage.set(DRAFT_KEY, JSON.stringify(ride('dup', { name: 'Borrador viejo' })));

  let rides = await launchApp();
  expect(plain(await rides.getSavedRoutes()).map((r) => [r.id, r.name]).sort()).toEqual([['a', 'Rodada a'], ['dup', 'Rodada dup']]);
  expect(await rides.getUnsavedRide(NOW)).toBe(null);
  expect(storage.has(SAVED_KEY)).toBe(false);
  expect(storage.has(DRAFT_KEY)).toBe(false);
  const quarantine = JSON.parse(storage.get(QUARANTINE_KEY));
  expect(quarantine.map((e) => [e.source, e.record])).toEqual([[SAVED_KEY, broken]]);

  // A later launch does not import again.
  storage.set(SAVED_KEY, JSON.stringify([ride('late')]));
  rides = await launchApp();
  expect((await rides.getSavedRoutes()).map((r) => r.id).sort()).toEqual(['a', 'dup']);
});

test('imports an unsaved draft so it can still be recovered', async () => {
  storage.set(DRAFT_KEY, JSON.stringify(ride('draft')));
  const rides = await launchApp();
  expect(plain(await rides.getUnsavedRide(NOW))).toEqual(ride('draft'));
});

test('an unreadable old blob is kept in the quarantine and does not block the database', async () => {
  storage.set(SAVED_KEY, '{not json');
  storage.set(DRAFT_KEY, '{also broken');
  const rides = await launchApp();
  expect(await rides.getSavedRoutes()).toEqual([]);
  expect(JSON.parse(storage.get(QUARANTINE_KEY)).map((e) => e.record)).toEqual(['{not json', '{also broken']);
  await rides.saveRoute(ride('new'));
  expect((await rides.getSavedRoutes()).map((r) => r.id)).toEqual(['new']);
});

test('stores the altitude of each point and the maximum speed of the ride', async () => {
  let rides = await launchApp();
  const first = { ...point(0), altitude: 650.5 };
  await rides.startRide(ride('r1', { points: [first], maxSpeedKmh: 0 }), T0);
  await rides.appendRidePoint('r1', { ...point(10, 40.001), altitude: 655 }, 0.1, 62.5);
  await rides.appendRidePoint('r1', point(20, 40.002), 0.2, 71);

  rides = await launchApp();
  const unsaved = plain(await rides.getUnsavedRide(NOW));
  expect(unsaved.points.map((p) => p.altitude)).toEqual([650.5, 655, undefined]);
  expect(unsaved.maxSpeedKmh).toBe(71);

  await rides.saveRoute({ ...unsaved, name: 'Con altitud' });
  const [saved] = plain(await rides.getSavedRoutes());
  expect(saved.maxSpeedKmh).toBe(71);
  expect(saved.points[0].altitude).toBe(650.5);
});

test('upgrades a version 1 database without losing its rides', async () => {
  const raw = new DatabaseSync(':memory:');
  raw.exec(`
    CREATE TABLE rides (
      id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, date TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('recording', 'paused', 'finished', 'saved')),
      distance_km REAL NOT NULL DEFAULT 0, elapsed_ms REAL NOT NULL DEFAULT 0, resumed_at REAL
    );
    CREATE TABLE ride_points (
      id INTEGER PRIMARY KEY, ride_id TEXT NOT NULL REFERENCES rides(id) ON DELETE CASCADE,
      latitude REAL NOT NULL, longitude REAL NOT NULL, timestamp REAL NOT NULL, speed REAL NOT NULL
    );
    INSERT INTO rides VALUES ('old', 'Rodada antigua', '2026-05-01T10:00:00.000Z', 'saved', 1.5, 600000, NULL);
    INSERT INTO ride_points (ride_id, latitude, longitude, timestamp, speed) VALUES ('old', 40, -3, ${T0}, 30);
    PRAGMA user_version = 1;
  `);
  databases.set('moto-routes.db', wrap(raw));
  storage.set(SAVED_KEY, JSON.stringify([ride('not-imported-again')]));

  const rides = await launchApp();
  expect(plain(await rides.getSavedRoutes())).toEqual([{
    id: 'old',
    name: 'Rodada antigua',
    points: [{ latitude: 40, longitude: -3, timestamp: T0, speed: 30 }],
    distanceKm: 1.5,
    durationSeconds: 600,
    date: '2026-05-01T10:00:00.000Z',
  }]);
  expect(raw.prepare('PRAGMA user_version').get().user_version).toBe(4);
  await rides.appendRidePoint('old', { ...point(5), altitude: 700 }, 1.5, 40);
  expect(raw.prepare('SELECT max_speed_kmh FROM rides').get().max_speed_kmh).toBe(40);
});

test('keeps the motorcycle of each ride and says when a ride enters the history for the first time', async () => {
  let rides = await launchApp();
  await rides.startRide(ride('r1', { points: [point(0)], motorcycleId: 'm1' }), T0);
  await rides.appendRidePoint('r1', point(10, 40.001), 0.11, 40);
  rides = await launchApp();
  const unsaved = plain(await rides.getUnsavedRide(NOW));
  expect(unsaved.motorcycleId).toBe('m1');

  expect(await rides.saveRoute(unsaved)).toBe(true);
  expect(await rides.saveRoute({ ...unsaved, name: 'Otra vez' })).toBe(false);
  expect(plain(await rides.getSavedRoute('r1')).motorcycleId).toBe('m1');
  expect('motorcycleId' in plain(await rides.getSavedRoute('r1'))).toBe(true);

  await rides.saveRoute(ride('no-bike'));
  expect('motorcycleId' in plain(await rides.getSavedRoute('no-bike'))).toBe(false);
});

test("a motorcycle's figures this year: km, rides and top speed of its saved rides only", async () => {
  const rides = await launchApp();
  const thisYear = (month) => new Date(2026, month, 10, 9, 0).toISOString();
  await rides.saveRoute(ride('a', { distanceKm: 120.5, maxSpeedKmh: 131.2, motorcycleId: 'mt07', date: thisYear(2) }));
  await rides.saveRoute(ride('b', { distanceKm: 80, motorcycleId: 'mt07', date: thisYear(10) }));
  // Another motorcycle, another year, and one still being recorded: not counted.
  await rides.saveRoute(ride('c', { distanceKm: 500, maxSpeedKmh: 180, motorcycleId: 'tracer', date: thisYear(3) }));
  await rides.saveRoute(ride('d', { distanceKm: 300, maxSpeedKmh: 170, motorcycleId: 'mt07', date: new Date(2025, 11, 31, 22).toISOString() }));
  await rides.startRide(ride('e', { distanceKm: 40, motorcycleId: 'mt07', date: thisYear(11) }), T0);

  const now = new Date(2026, 11, 9, 12);
  expect(await rides.getMotorcycleYearStats('mt07', now)).toEqual({ distanceKm: 200.5, rides: 2, maxSpeedKmh: 131.2 });
  expect(await rides.getMotorcycleYearStats('nueva', now)).toEqual({ distanceKm: 0, rides: 0, maxSpeedKmh: null });
});

test('v4 keeps the lean of each point; older points have none', async () => {
  let rides = await launchApp();
  await rides.startRide(ride('lean', { points: [point(0)] }), T0);
  await rides.appendRidePoint('lean', { ...point(10, 40.001), leanDeg: -38.5 }, 0.11, 40);
  await rides.appendRidePoint('lean', point(20, 40.002), 0.22, 40);
  rides = await launchApp();
  const unsaved = plain(await rides.getUnsavedRide(NOW));
  expect(unsaved.points.map((p) => p.leanDeg)).toEqual([undefined, -38.5, undefined]);
  expect('leanDeg' in unsaved.points[0]).toBe(false);
  expect(await rides.saveRoute(unsaved)).toBe(true);
  expect(plain(await rides.getSavedRoute('lean')).points[1].leanDeg).toBe(-38.5);
});

test('Resumen anual: the saved rides without their points, with the lean peak of each one', async () => {
  const rides = await launchApp();
  await rides.saveRoute(ride('old', { distanceKm: 42, durationSeconds: 3600, date: new Date(2025, 5, 1, 9).toISOString() }));
  await rides.startRide(ride('lean', { points: [point(0)], motorcycleId: 'mt07' }), T0);
  await rides.appendRidePoint('lean', { ...point(10, 40.001), leanDeg: -41.2 }, 0.11, 40);
  await rides.appendRidePoint('lean', { ...point(20, 40.002), leanDeg: 36 }, 0.22, 40);
  expect(await rides.saveRoute(plain(await rides.getUnsavedRide(NOW)))).toBe(true);
  // One still being recorded is not in the summary.
  await rides.startRide(ride('live', { date: new Date(T0 + 1000).toISOString() }), T0);

  const summaries = await rides.getRideSummaries();
  expect(summaries.map((s) => s.id)).toEqual(['lean', 'old']);
  expect(summaries[0]).toMatchObject({ name: 'Rodada lean', maxSpeedKmh: 40, motorcycleId: 'mt07', maxLeanDeg: 41.2 });
  expect(summaries[1]).toMatchObject({ distanceKm: 42, durationSeconds: 3600, maxSpeedKmh: null, motorcycleId: null, maxLeanDeg: null });
  expect('points' in summaries[0]).toBe(false);
});

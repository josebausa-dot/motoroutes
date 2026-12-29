import { act, renderHook } from '@testing-library/react-native';
import { useRouteTracker } from '../src/hooks/useRouteTracker';

const state = { writes: [], gpsCalls: [], listeners: new Set(), startFails: false, writeFails: false };
globalThis.__trackerState = state;

jest.mock('../src/services/rideStorage', () => {
  const record = (name) => async (...args) => {
    const current = globalThis.__trackerState;
    current.writes.push([name, ...args]);
    if (current.writeFails) throw new Error('disk full');
  };
  return {
    startRide: record('startRide'),
    appendRidePoint: record('appendRidePoint'),
    pauseRide: record('pauseRide'),
    resumeRide: record('resumeRide'),
    finishRide: record('finishRide'),
  };
});
jest.mock('../src/services/backgroundLocation', () => ({
  startRideLocationUpdates: async () => {
    globalThis.__trackerState.gpsCalls.push('start');
    if (globalThis.__trackerState.startFails) throw new Error('not authorized');
  },
  stopRideLocationUpdates: async () => { globalThis.__trackerState.gpsCalls.push('stop'); },
  subscribeToRideLocations: (listener) => {
    globalThis.__trackerState.listeners.add(listener);
    return () => globalThis.__trackerState.listeners.delete(listener);
  },
}));
// The lean sensor: the test sets the lean each point takes.
jest.mock('../src/services/leanSensor', () => ({
  resetLeanRide: () => { globalThis.__trackerState.lean.push('reset'); },
  setLeanSpeed: (kmh) => { globalThis.__trackerState.lean.push(kmh); },
  takeLeanSincePreviousPoint: () => globalThis.__trackerState.nextLean.shift() ?? null,
}));
// Any two different points are 100 m apart; the same point, 0 m.
jest.mock('../src/utils/geo', () => ({
  calculateDistanceMeters: (from, to) =>
    from.latitude === to.latitude && from.longitude === to.longitude ? 0 : 100,
}));

const at = (timestamp, latitude) => ({ coords: { latitude, longitude: -3, speed: 20 }, timestamp });
const fix = (timestamp, latitude, { accuracy = 5, speed = 20, altitude = null } = {}) => ({
  coords: { latitude, longitude: -3, speed, accuracy, altitude },
  timestamp,
});

/** Renders the hook with a GPS position that the test can move. */
async function createTracker(options = {}) {
  Object.assign(state, { writes: [], gpsCalls: [], listeners: new Set(), startFails: false, writeFails: false, lean: [], nextLean: [] }, options);
  const initial = { coords: { latitude: 40, longitude: -3, speed: 10 }, timestamp: 1 };
  const hook = await renderHook(({ location }) => useRouteTracker(location), { initialProps: { location: initial } });
  return {
    current: () => hook.result.current,
    moveTo: (location) => hook.rerender({ location }),
    run: async (action) => {
      let value;
      await act(async () => { value = action(hook.result.current); });
      return value;
    },
    emitBackground: (locations) => act(async () => {
      for (const listener of state.listeners) listener(locations);
    }),
    pointWrites: () => state.writes.filter(([kind]) => kind === 'appendRidePoint'),
  };
}

test('writes the ride to SQLite as it happens: start, every point, pause, resume and finish', async () => {
  const tracker = await createTracker();
  await tracker.run((t) => t.start({ background: false }));
  expect(state.writes).toHaveLength(1);
  const [name, route, resumedAt] = state.writes[0];
  expect(name).toBe('startRide');
  expect(route.points).toHaveLength(1);
  expect(route.id).toBe(String(resumedAt));

  await tracker.moveTo(at(2, 40.001));
  await tracker.moveTo(at(3, 40.001));
  expect(tracker.pointWrites()).toHaveLength(1);
  expect(tracker.pointWrites()[0][1]).toBe(route.id);
  expect(tracker.pointWrites()[0][2].latitude).toBe(40.001);
  expect(tracker.pointWrites()[0][3]).toBe(0.1);

  await tracker.run((t) => t.pause());
  await tracker.run((t) => t.resume());
  const finished = await tracker.run((t) => t.finish());
  // On resume, the current position starts the new stretch.
  expect(state.writes.map(([kind]) => kind))
    .toEqual(['startRide', 'appendRidePoint', 'pauseRide', 'resumeRide', 'appendRidePoint', 'finishRide']);
  expect(state.writes.at(-1).slice(1, 3)).toEqual([finished.id, finished.distanceKm]);

  await tracker.moveTo(at(4, 40.01));
  expect(state.writes).toHaveLength(6);
});

test('a failed write shows a warning but recording goes on', async () => {
  const tracker = await createTracker({ writeFails: true });
  await tracker.run((t) => t.start({ background: false }));
  await tracker.moveTo(at(2, 40.001));
  expect(tracker.current().status).toBe('recording');
  expect(tracker.current().error).toMatch(/No se pudo guardar la salida/);
  expect(tracker.current().points).toHaveLength(2);
});

test('background mode records points from the GPS task and ignores the foreground watch', async () => {
  const tracker = await createTracker();
  expect(state.gpsCalls).toEqual(['stop']);

  await tracker.run((t) => t.start({ background: true }));
  expect(tracker.current().trackingMode).toBe('background');
  expect(state.gpsCalls).toEqual(['stop', 'start']);
  expect(state.listeners.size).toBe(1);

  await tracker.emitBackground([at(2, 40.001), at(3, 40.002)]);
  await tracker.moveTo(at(4, 40.003));
  expect(tracker.current().points).toHaveLength(3);
  expect(tracker.current().points.at(-1).latitude).toBe(40.002);

  await tracker.run((t) => t.pause());
  expect(state.gpsCalls).toEqual(['stop', 'start', 'stop']);
  expect(state.listeners.size).toBe(0);
  await tracker.emitBackground([at(5, 40.01)]);
  expect(tracker.current().points).toHaveLength(3);

  await tracker.run((t) => t.resume());
  expect(state.gpsCalls).toEqual(['stop', 'start', 'stop', 'start']);

  await tracker.run((t) => t.finish());
  expect(state.gpsCalls).toEqual(['stop', 'start', 'stop', 'start', 'stop']);
  expect(state.listeners.size).toBe(0);
});

test('foreground mode never starts the GPS task and records the foreground watch', async () => {
  const tracker = await createTracker();
  await tracker.run((t) => t.start({ background: false }));
  await tracker.moveTo(at(2, 40.001));
  expect(tracker.current().trackingMode).toBe('foreground');
  expect(state.gpsCalls).toEqual(['stop']);
  expect(tracker.current().points).toHaveLength(2);
});

test('if the GPS task cannot start, recording falls back to the foreground with a message', async () => {
  const tracker = await createTracker({ startFails: true });
  await tracker.run((t) => t.start({ background: true }));
  expect(tracker.current().trackingMode).toBe('foreground');
  expect(tracker.current().error).toMatch(/segundo plano/);
  await tracker.moveTo(at(2, 40.001));
  expect(tracker.current().points).toHaveLength(2);
  expect(tracker.current().status).toBe('recording');
});

test('ignores fixes less precise than 25 m, but keeps fixes without a reported accuracy', async () => {
  const tracker = await createTracker();
  await tracker.run((t) => t.start({ background: false }));
  await tracker.moveTo(fix(2, 40.001, { accuracy: 40 }));
  expect(tracker.current().points).toHaveLength(1);
  expect(tracker.current().distanceKm).toBe(0);
  await tracker.moveTo(fix(3, 40.002, { accuracy: -1 }));
  expect(tracker.current().points).toHaveLength(1);
  await tracker.moveTo(fix(4, 40.003, { accuracy: 25 }));
  await tracker.moveTo(at(5, 40.004));
  expect(tracker.current().points).toHaveLength(3);
  expect(tracker.pointWrites()).toHaveLength(2);
});

test('does not start with a weak GPS signal', async () => {
  const tracker = await createTracker();
  await tracker.moveTo(fix(1, 40, { accuracy: 60 }));
  await tracker.run((t) => t.start({ background: false }));
  expect(tracker.current().status).toBe('idle');
  expect(tracker.current().error).toMatch(/señal GPS aún es débil/);
  expect(state.writes).toHaveLength(0);
});

test('B3: after resuming, the first point starts a new stretch and adds no distance', async () => {
  const tracker = await createTracker();
  await tracker.run((t) => t.start({ background: false }));
  await tracker.moveTo(at(2, 40.001));
  expect(tracker.current().distanceKm).toBe(0.1);
  await tracker.run((t) => t.pause());
  await tracker.moveTo(at(3, 40.5));
  expect(tracker.current().points).toHaveLength(2);
  await tracker.run((t) => t.resume());
  expect(tracker.current().points).toHaveLength(3);
  expect(tracker.current().distanceKm).toBe(0.1);
  await tracker.moveTo(at(4, 40.501));
  expect(tracker.current().distanceKm).toBe(0.2);
  expect(tracker.pointWrites().at(-2)[3]).toBe(0.1);
});

test('smooths the speed on screen and stores the smoothed maximum and the altitude', async () => {
  const tracker = await createTracker();
  // Speeds in m/s: 10, 10, 10, 10 and one 30 m/s spike.
  await tracker.moveTo(fix(1000, 40, { speed: 10 }));
  expect(Math.round(tracker.current().currentSpeedKmh)).toBe(36);
  await tracker.run((t) => t.start({ background: false }));
  for (const [i, speed] of [10, 10, 10, 10, 30].entries()) {
    await tracker.moveTo(fix(2000 + i * 1000, 40 + (i + 1) / 1000, { speed, altitude: 650 + i }));
  }
  const smoothed = ((10 + 10 + 10 + 10 + 30) / 5) * 3.6;
  expect(tracker.current().currentSpeedKmh).toBeCloseTo(smoothed, 9);
  expect(tracker.current().maxSpeedKmh).toBeCloseTo(smoothed, 9);
  expect(tracker.current().points.at(-1).altitude).toBe(654);
  expect(state.writes.at(-1)[4]).toBe(tracker.current().maxSpeedKmh);

  const maxSpeed = tracker.current().maxSpeedKmh;
  const finished = await tracker.run((t) => t.finish());
  expect(finished.maxSpeedKmh).toBe(maxSpeed);
  expect(finished.points.at(-1).altitude).toBe(654);
  expect(finished.points[0]).not.toHaveProperty('altitude');
});

test('a reading with unknown speed clears the speed on screen', async () => {
  const tracker = await createTracker();
  await tracker.moveTo(fix(1000, 40, { speed: 10 }));
  await tracker.moveTo(fix(2000, 40, { speed: null }));
  expect(tracker.current().currentSpeedKmh).toBeNull();
});

test('B2: the motorcycle chosen at start goes with the ride', async () => {
  const tracker = await createTracker();
  await tracker.run((t) => t.start({ background: false, motorcycleId: 'm1' }));
  expect(state.writes[0][1].motorcycleId).toBe('m1');
  expect((await tracker.run((t) => t.finish())).motorcycleId).toBe('m1');

  await tracker.run((t) => t.start({ background: false }));
  expect(await tracker.run((t) => t.finish())).not.toHaveProperty('motorcycleId');
});

test('each point takes the lean measured since the previous one, and the sensor gets the GPS speed', async () => {
  const tracker = await createTracker();
  await tracker.run((t) => t.start({ background: false }));
  // A new ride resets the sensor; the current position (10 m/s) enters at once.
  expect(state.lean).toEqual(['reset', null, 36]);
  state.nextLean = [-41.5, null];
  await tracker.moveTo(fix(2, 40.001, { speed: 20 }));
  await tracker.moveTo(fix(3, 40.002, { speed: 25 }));
  const [first, second] = tracker.pointWrites().map(([, , point]) => point);
  expect(first.leanDeg).toBe(-41.5);
  expect('leanDeg' in second).toBe(false);
  // GPS speed in m/s, the sensor in km/h.
  expect(state.lean.slice(3)).toEqual([72, 90]);
  await tracker.run((t) => t.pause());
  expect(state.lean.at(-1)).toBeNull();
});

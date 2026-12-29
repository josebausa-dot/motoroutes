const gps = { foreground: true, background: true, startDelay: 0, started: false, calls: [], tasks: new Map() };

jest.mock('expo-location', () => ({
  Accuracy: { BestForNavigation: 6 },
  ActivityType: { AutomotiveNavigation: 2 },
  getForegroundPermissionsAsync: async () => ({ granted: globalThis.__backgroundGps.foreground }),
  requestBackgroundPermissionsAsync: async () => {
    globalThis.__backgroundGps.calls.push('requestBackground');
    return { granted: globalThis.__backgroundGps.background };
  },
  hasStartedLocationUpdatesAsync: async () => globalThis.__backgroundGps.started,
  startLocationUpdatesAsync: async (taskName, options) => {
    const state = globalThis.__backgroundGps;
    await new Promise((resolve) => setTimeout(resolve, state.startDelay));
    state.calls.push(['start', taskName, options]);
    state.started = true;
  },
  stopLocationUpdatesAsync: async (taskName) => {
    const state = globalThis.__backgroundGps;
    state.calls.push(['stop', taskName]);
    state.started = false;
  },
}));
jest.mock('expo-task-manager', () => ({
  defineTask: (name, executor) => globalThis.__backgroundGps.tasks.set(name, executor),
}));

globalThis.__backgroundGps = gps;

/** A fresh copy of the service, as when the app starts. */
function loadService(options = {}) {
  Object.assign(gps, { foreground: true, background: true, startDelay: 0, started: false, calls: [], tasks: new Map() }, options);
  let service;
  jest.isolateModules(() => {
    service = require('../src/services/backgroundLocation');
  });
  return service;
}

const point = (timestamp, latitude = 40) => ({ coords: { latitude, longitude: -3, speed: 10 }, timestamp });

test('the GPS task is defined at module load, as TaskManager requires', () => {
  const service = loadService();
  expect(gps.tasks.has(service.RIDE_LOCATION_TASK)).toBe(true);
});

test('task batches reach subscribers sorted and validated; errors and junk are ignored', async () => {
  const service = loadService();
  const task = gps.tasks.get(service.RIDE_LOCATION_TASK);
  const received = [];
  const unsubscribe = service.subscribeToRideLocations((locations) => received.push(locations));

  await task({ data: { locations: [point(3), { coords: { latitude: 200, longitude: 0 }, timestamp: 4 }, point(2), 'x'] }, error: null });
  await task({ data: { locations: [point(5)] }, error: { code: 0, message: 'kCLErrorLocationUnknown' } });
  await task({ data: null, error: null });
  expect(received).toHaveLength(1);
  expect(received[0].map((location) => location.timestamp)).toEqual([2, 3]);

  unsubscribe();
  await task({ data: { locations: [point(6)] }, error: null });
  expect(received).toHaveLength(1);
});

test('background permission is only requested when foreground access exists', async () => {
  expect(await loadService().requestRideBackgroundPermission()).toBe(true);
  expect(await loadService({ background: false }).requestRideBackgroundPermission()).toBe(false);

  const noForeground = loadService({ foreground: false });
  expect(await noForeground.requestRideBackgroundPermission()).toBe(false);
  expect(gps.calls).not.toContain('requestBackground');
});

test('Android: the foreground service keeps the location with "While using the app", so no "Always"', async () => {
  const { Platform } = require('react-native');
  jest.replaceProperty(Platform, 'OS', 'android');
  try {
    expect(await loadService({ background: false }).requestRideBackgroundPermission()).toBe(true);
    expect(gps.calls).not.toContain('requestBackground');
    expect(await loadService({ foreground: false }).requestRideBackgroundPermission()).toBe(false);
  } finally {
    jest.restoreAllMocks();
  }
});

test('updates use automotive navigation with the background indicator, and start/stop run in order', async () => {
  const service = loadService({ startDelay: 10 });
  await Promise.all([
    service.startRideLocationUpdates(),
    service.stopRideLocationUpdates(),
    service.startRideLocationUpdates(),
  ]);

  expect(gps.calls.map((call) => call[0])).toEqual(['start', 'stop', 'start']);
  expect(gps.calls[0][2]).toMatchObject({
    activityType: 2,
    accuracy: 6,
    showsBackgroundLocationIndicator: true,
    pausesUpdatesAutomatically: false,
  });

  await service.startRideLocationUpdates();
  expect(gps.calls).toHaveLength(3);
  await service.stopRideLocationUpdates();
  await service.stopRideLocationUpdates();
  expect(gps.calls).toHaveLength(4);
});

test('Android notification: a group ride says the position is shared with the group', async () => {
  const service = loadService();
  await service.startRideLocationUpdates();
  expect(gps.calls[0][2].foregroundService.notificationBody).toBe('La ubicación se usa para seguir grabando la ruta.');
  await service.stopRideLocationUpdates();

  service.setContinuousRideUpdates(true);
  await service.startRideLocationUpdates();
  const options = gps.calls.find((call) => call[0] === 'start' && call !== gps.calls[0])[2];
  expect(options.distanceInterval).toBe(0);
  expect(options.foregroundService.notificationBody).toMatch(/compartir tu posición con tu grupo/);
});

import { createLocationStore } from '../src/services/locationStore';

jest.mock('expo-location', () => ({
  Accuracy: { BestForNavigation: 6 },
  requestForegroundPermissionsAsync: (...args) => globalThis.__locationTestGps.requestForegroundPermissionsAsync(...args),
  getCurrentPositionAsync: (...args) => globalThis.__locationTestGps.getCurrentPositionAsync(...args),
  watchPositionAsync: (...args) => globalThis.__locationTestGps.watchPositionAsync(...args),
}));

// Fake expo-location that records what the store asks the GPS to do.
const gps = {
  permission: true,
  permissionRequests: 0,
  watchesStarted: 0,
  watchesRemoved: 0,
  onLocation: null,
  onError: null,
  pendingWatch: null,
  holdWatch: false,
  failFirstPosition: false,
};
const position = (latitude) => ({ coords: { latitude, longitude: -3 }, timestamp: latitude });
globalThis.__locationTestGps = {
  Accuracy: { BestForNavigation: 6 },
  async requestForegroundPermissionsAsync() {
    gps.permissionRequests += 1;
    return { granted: gps.permission };
  },
  async getCurrentPositionAsync() {
    if (gps.failFirstPosition) throw new Error('Sin señal');
    return position(40);
  },
  watchPositionAsync(_options, onLocation, onError) {
    gps.watchesStarted += 1;
    gps.onLocation = onLocation;
    gps.onError = onError;
    const subscription = { remove() { gps.watchesRemoved += 1; } };
    if (gps.holdWatch) {
      return new Promise((resolve) => { gps.pendingWatch = () => resolve(subscription); });
    }
    return Promise.resolve(subscription);
  },
};

const flush = () => new Promise((resolve) => setTimeout(resolve, 5));
const active = () => gps.watchesStarted - gps.watchesRemoved;

beforeEach(() => {
  Object.assign(gps, {
    permission: true, permissionRequests: 0, watchesStarted: 0, watchesRemoved: 0,
    onLocation: null, onError: null, pendingWatch: null, holdWatch: false, failFirstPosition: false,
  });
});

test('asks for permission once and gets one position without turning on the continuous GPS', async () => {
  const store = createLocationStore();
  let notifications = 0;
  store.subscribe(() => { notifications += 1; });
  store.start();
  store.start();
  await flush();
  expect(gps.permissionRequests).toBe(1);
  expect(store.getSnapshot().status).toBe('ready');
  expect(store.getSnapshot().location.coords.latitude).toBe(40);
  expect(gps.watchesStarted).toBe(0);
  expect(notifications > 0).toBeTruthy();
});

test('one shared GPS watch for every request; it stops when the last one is released', async () => {
  const store = createLocationStore();
  store.start();
  await flush();
  const releaseTracker = store.requestUpdates();
  const releaseOther = store.requestUpdates();
  await flush();
  expect(gps.watchesStarted).toBe(1);
  gps.onLocation(position(41));
  expect(store.getSnapshot().location.coords.latitude).toBe(41);

  releaseTracker();
  releaseTracker();
  await flush();
  expect(active()).toBe(1);
  releaseOther();
  expect(active()).toBe(0);
  expect(store.getSnapshot().location.coords.latitude).toBe(41);

  store.requestUpdates();
  await flush();
  expect(gps.watchesStarted).toBe(2);
});

test('a request released while the watch is still starting does not leave the GPS on', async () => {
  gps.holdWatch = true;
  const store = createLocationStore();
  store.start();
  await flush();
  const release = store.requestUpdates();
  await flush();
  release();
  gps.pendingWatch();
  await flush();
  expect(gps.watchesStarted).toBe(1);
  expect(active()).toBe(0);
});

test('without permission there is no GPS; retry asks again and recovers', async () => {
  gps.permission = false;
  const store = createLocationStore();
  store.start();
  store.requestUpdates();
  await flush();
  expect(store.getSnapshot().status).toBe('denied');
  expect(gps.watchesStarted).toBe(0);

  gps.permission = true;
  store.retry();
  await flush();
  expect(gps.permissionRequests).toBe(2);
  expect(store.getSnapshot().status).toBe('ready');
  expect(active()).toBe(1);
});

test('errors keep the last position when there is one', async () => {
  gps.failFirstPosition = true;
  const store = createLocationStore();
  store.start();
  await flush();
  expect(store.getSnapshot().status).toBe('error');
  expect(store.getSnapshot().error).toBe('Sin señal');

  store.requestUpdates();
  await flush();
  gps.onLocation(position(42));
  gps.onError('Señal perdida');
  expect(store.getSnapshot().status).toBe('ready');
  expect(store.getSnapshot().error).toBe('Señal perdida');
  expect(store.getSnapshot().location.coords.latitude).toBe(42);
});

test('dispose stops the GPS and ignores late answers; start works again (StrictMode)', async () => {
  const store = createLocationStore();
  store.start();
  store.requestUpdates();
  await flush();
  expect(active()).toBe(1);
  store.dispose();
  expect(active()).toBe(0);
  const staleCallback = gps.onLocation;
  staleCallback(position(50));
  expect(store.getSnapshot().location.coords.latitude).not.toBe(50);

  store.start();
  await flush();
  expect(gps.permissionRequests).toBe(2);
  expect(active()).toBe(1);
});

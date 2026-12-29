import { deletePlannedRoute, getPlannedRoutes, savePlannedRoute } from '../src/services/routeStorage';
import { memoryStorage } from './helpers/memoryStorage';

jest.mock('@react-native-async-storage/async-storage', () => require('./helpers/memoryStorage').asyncStorageMock);

const key = '@moto-routes/planned-routes';
const route = {
  id: 'one',
  name: 'Sierra',
  waypoints: [{ latitude: 40, longitude: -3 }, { latitude: 41, longitude: -4 }],
  routeCoordinates: [{ latitude: 40, longitude: -3 }, { latitude: 41, longitude: -4 }],
  distanceKm: 120.5,
  estimatedMinutes: 90,
  createdAt: '2026-01-01T10:00:00.000Z',
};

beforeEach(() => {
  memoryStorage.reset();
  memoryStorage.delayMs = 1;
});

test('saves, retrieves, replaces and deletes planned routes separately from recorded rides', async () => {
  const recordedKey = '@moto-routes/saved-routes';
  const recorded = JSON.stringify([{ id: 'recorded' }]);
  memoryStorage.values.set(recordedKey, recorded);
  expect(await getPlannedRoutes()).toEqual([]);
  await savePlannedRoute(route);
  expect(await getPlannedRoutes()).toEqual([route]);
  expect(memoryStorage.values.get(recordedKey)).toBe(recorded);
  const updated = { ...route, name: 'Nueva sierra' };
  await savePlannedRoute(updated);
  expect(await getPlannedRoutes()).toEqual([updated]);
  await deletePlannedRoute(route.id);
  expect(await getPlannedRoutes()).toEqual([]);
  expect(memoryStorage.values.get(recordedKey)).toBe(recorded);
});

test('serializes simultaneous writes without losing routes', async () => {
  await Promise.all([
    savePlannedRoute(route),
    savePlannedRoute({ ...route, id: 'two' }),
    savePlannedRoute({ ...route, id: 'three' }),
  ]);
  expect((await getPlannedRoutes()).map((item) => item.id)).toEqual(['three', 'two', 'one']);
  await Promise.all([deletePlannedRoute('one'), deletePlannedRoute('two')]);
  expect((await getPlannedRoutes()).map((item) => item.id)).toEqual(['three']);
});

test('rejects invalid routes and malformed storage without overwriting it', async () => {
  await expect(savePlannedRoute({ ...route, waypoints: [] })).rejects.toThrow(/datos válidos/);
  await expect(savePlannedRoute({
    ...route,
    routeCoordinates: [{ latitude: 100, longitude: 0 }, route.waypoints[0]],
  })).rejects.toThrow(/datos válidos/);
  memoryStorage.values.set(key, '{');
  await expect(getPlannedRoutes()).rejects.toThrow(/no son válidas/);
  await expect(savePlannedRoute(route)).rejects.toThrow(/no son válidas/);
  expect(memoryStorage.values.get(key)).toBe('{');
  memoryStorage.values.set(key, JSON.stringify([{ ...route, estimatedMinutes: -1 }]));
  await expect(getPlannedRoutes()).rejects.toThrow(/datos no válidos/);
  memoryStorage.values.delete(key);
  await savePlannedRoute(route);
  expect(await getPlannedRoutes()).toEqual([route]);
});

test('propagates storage write failures and allows subsequent retries', async () => {
  memoryStorage.failWrites = true;
  await expect(savePlannedRoute(route)).rejects.toThrow(/disk full/);
  expect(await getPlannedRoutes()).toEqual([]);
  memoryStorage.failWrites = false;
  await savePlannedRoute(route);
  expect(await getPlannedRoutes()).toEqual([route]);
});

test('preserves selected route style and accepts older routes without one', async () => {
  await savePlannedRoute(route);
  await savePlannedRoute({ ...route, id: 'curvy', routeStyle: 'curvy' });
  const saved = await getPlannedRoutes();
  expect(saved[0].routeStyle).toBe('curvy');
  expect(saved[1].routeStyle).toBeUndefined();
  await expect(savePlannedRoute({ ...route, routeStyle: 'unknown' })).rejects.toThrow(/datos válidos/);
});

import { act, fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import { getPoisAlongRoute, OVERPASS_RETRY_DELAY_MS, PoiOfflineError } from '../src/services/poiService';
import { getRoutePois, ROUTE_POIS_MAX_AGE_MS } from '../src/services/routePoiStorage';
import { FuelAheadLine } from '../src/screens/components/tracker/FuelAheadLine';
import { OFFLINE_CHECK_MS, useFuelAhead } from '../src/screens/components/tracker/useFuelAhead';
import { calculateDistanceMeters } from '../src/utils/geo';
import { memoryStorage } from './helpers/memoryStorage';

jest.mock('@react-native-async-storage/async-storage', () => require('./helpers/memoryStorage').asyncStorageMock);
jest.mock('react-native/Libraries/Modal/Modal', () => {
  const { createElement } = require('react');
  const { View } = require('react-native');
  return { __esModule: true, default: ({ visible, children }) => (visible ? createElement(View, { testID: 'modal' }, children) : null) };
});

const KM_PER_DEGREE = calculateDistanceMeters({ latitude: 40, longitude: 0 }, { latitude: 40, longitude: 1 }) / 1000;
const atKm = (km, offsetKm = 0) => ({ latitude: 40 + offsetKm / 111.32, longitude: -3 + km / KM_PER_DEGREE });
/** A straight road east along latitude 40, one point per kilometre. */
const straightRoute = (km) => Array.from({ length: km + 1 }, (_, index) => atKm(index));
const station = (id, km, tags) => {
  const { latitude, longitude } = atKm(km, 0.2);
  return { type: 'node', id, lat: latitude, lon: longitude, tags: { amenity: 'fuel', ...tags } };
};
const overpass = (elements) => new Response(JSON.stringify({ elements }));
/** Runs a search that fails, letting the wait before its one retry pass; resolves to the error. */
async function failureAfterRetry(search) {
  jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
  const result = search().then(() => null, (error) => error);
  await jest.advanceTimersByTimeAsync(OVERPASS_RETRY_DELAY_MS);
  return result;
}
const queries = (requests) => requests.map((request) => decodeURIComponent(request.options.body.slice(5)));

const originalFetch = globalThis.fetch;
let requests;
beforeEach(() => {
  jest.spyOn(console, 'log').mockImplementation(() => {});
  memoryStorage.reset();
  requests = [];
});
afterEach(() => {
  jest.restoreAllMocks();
  globalThis.fetch = originalFetch;
  jest.useRealTimers();
});

describe('searching along the route (Overpass)', () => {
  test('one query around 800 m of the line; sorted by km, named by brand', async () => {
    globalThis.fetch = async (url, options) => {
      requests.push({ url, options });
      return overpass([
        station(1, 34, { brand: 'Repsol', name: 'E.S. Los Pinos' }),
        station(2, 12, { name: 'Gasolinera El Cruce' }),
        station(3, 50, {}),
      ]);
    };
    const pois = await getPoisAlongRoute(straightRoute(100), 'fuel');
    expect(queries(requests)).toHaveLength(1);
    expect(queries(requests)[0]).toMatch(/^\[out:json\]\[timeout:25\];nwr\(around:800,40\.00000,-3\.00000,40\.00000,-1\.82\d+\)\["amenity"="fuel"\];out center 200;$/);
    expect(pois.map((poi) => [poi.name, Math.round(poi.alongKm)])).toEqual([
      ['Gasolinera El Cruce', 12],
      ['Repsol', 34],
      ['Gasolinera sin nombre', 50],
    ]);
  });

  test('over 300 km goes in several queries, one after another, without repeating a place', async () => {
    let running = 0;
    globalThis.fetch = async (url, options) => {
      running += 1;
      expect(running).toBe(1);
      requests.push({ url, options });
      await new Promise((resolve) => setTimeout(resolve, 1));
      running -= 1;
      // The station at km 300 is where the two pieces meet: both find it.
      return overpass([station(9, 300, { brand: 'Cepsa' })]);
    };
    const pois = await getPoisAlongRoute(straightRoute(450), 'fuel');
    expect(requests).toHaveLength(2);
    expect(pois).toHaveLength(1);
    expect(pois[0].alongKm).toBeCloseTo(300, 0);
  });

  test('no coverage at all is told apart from a server error', async () => {
    globalThis.fetch = async () => {
      throw new TypeError('Network request failed');
    };
    await expect(getPoisAlongRoute(straightRoute(10), 'fuel')).rejects.toBeInstanceOf(PoiOfflineError);
    await expect(getPoisAlongRoute(straightRoute(10), 'fuel')).rejects.toThrow('Sin conexión');
    globalThis.fetch = async () => new Response('', { status: 429 });
    const error = await failureAfterRetry(() => getPoisAlongRoute(straightRoute(10), 'fuel'));
    expect(error).not.toBeInstanceOf(PoiOfflineError);
    expect(error.message).toBe('El servidor de mapas está saturado; inténtalo en un momento.');
  });
});

describe('cache per route', () => {
  test('the same route is not asked again, not even twice at the same time', async () => {
    globalThis.fetch = async (url, options) => {
      requests.push({ url, options });
      const isFuel = decodeURIComponent(options.body).includes('"amenity"="fuel"');
      return overpass(isFuel ? [station(1, 5, { brand: 'Galp' })] : []);
    };
    const route = straightRoute(20);
    const [first, second] = await Promise.all([getRoutePois(route, 'fuel'), getRoutePois(route, 'fuel')]);
    expect(requests).toHaveLength(1);
    expect(second).toBe(first);
    // A copy of the same line (e.g. the saved plan) comes from the cache.
    expect((await getRoutePois(route.map((point) => ({ ...point })), 'fuel'))[0].name).toBe('Galp');
    expect(requests).toHaveLength(1);
    expect(memoryStorage.json('@moto-routes/route-pois')[0]).toMatchObject({ type: 'fuel' });
    // Another category, or another route, is a new query.
    await getRoutePois(route, 'viewpoints');
    await getRoutePois(straightRoute(21), 'fuel');
    expect(requests).toHaveLength(3);
  });

  test('a failed search is not cached', async () => {
    globalThis.fetch = async (url, options) => {
      requests.push({ url, options });
      return new Response('', { status: 504 });
    };
    const route = straightRoute(20);
    expect(await failureAfterRetry(() => getRoutePois(route, 'fuel'))).toBeInstanceOf(Error);
    expect(memoryStorage.values.has('@moto-routes/route-pois')).toBe(false);
  });

  test('an expired search is refreshed, but still used when it cannot be', async () => {
    const route = straightRoute(20);
    globalThis.fetch = async (url, options) => {
      requests.push({ url, options });
      return overpass([station(1, 5, { brand: 'Galp' })]);
    };
    await getRoutePois(route, 'fuel');
    // A month and a day later.
    const later = Date.now() + ROUTE_POIS_MAX_AGE_MS + 24 * 60 * 60 * 1000;
    const now = jest.spyOn(Date, 'now').mockReturnValue(later);

    // Out of coverage, or the server busy: the old list rather than nothing.
    globalThis.fetch = async () => {
      throw new TypeError('Network request failed');
    };
    expect((await getRoutePois(route, 'fuel')).map((poi) => poi.name)).toEqual(['Galp']);
    globalThis.fetch = async () => new Response('', { status: 504 });
    const stale = await (async () => {
      jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask', 'Date'] });
      const pending = getRoutePois(route, 'fuel');
      await jest.advanceTimersByTimeAsync(OVERPASS_RETRY_DELAY_MS);
      return pending;
    })();
    expect(stale.map((poi) => poi.name)).toEqual(['Galp']);

    // Back online: refreshed, and the new list is kept.
    jest.useRealTimers();
    globalThis.fetch = async () => overpass([station(2, 7, { brand: 'Shell' })]);
    expect((await getRoutePois(route, 'fuel')).map((poi) => poi.name)).toEqual(['Shell']);
    globalThis.fetch = async () => {
      throw new TypeError('Network request failed');
    };
    expect((await getRoutePois(route, 'fuel')).map((poi) => poi.name)).toEqual(['Shell']);
    now.mockRestore();
  });
});

describe('Salida: next petrol station', () => {
  const route = straightRoute(100);
  const fix = (km, speed = 20) => ({ coords: { ...atKm(km), speed, accuracy: 5 }, timestamp: km });
  const withStations = () => {
    globalThis.fetch = async (url, options) => {
      requests.push({ url, options });
      return overpass([station(1, 12, { brand: 'Repsol' }), station(2, 34, { brand: 'Cepsa' })]);
    };
  };

  test('loaded once at the start; then worked out from each GPS fix without network', async () => {
    withStations();
    const { result, rerender } = await renderHook(({ riding, location }) => useFuelAhead(route, riding, location), {
      initialProps: { riding: false, location: fix(0) },
    });
    expect(result.current).toBeNull();
    expect(requests).toHaveLength(0);

    await rerender({ riding: true, location: fix(0) });
    await act(async () => {});
    expect(requests).toHaveLength(1);
    expect(result.current.next.station.name).toBe('Repsol');
    expect(result.current.next.distanceKm).toBeCloseTo(12, 0);

    await rerender({ riding: true, location: fix(22) });
    expect(result.current.next.station.name).toBe('Cepsa');
    expect(result.current.next.distanceKm).toBeCloseTo(12, 0);
    await rerender({ riding: true, location: fix(40) });
    expect(result.current.next).toBeNull();
    expect(requests).toHaveLength(1);
  });

  test('no coverage at the start: it waits and tries once more when the connection is back', async () => {
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
    let online = false;
    globalThis.fetch = async (url, options) => {
      requests.push({ url, options });
      if (!online) throw new TypeError('Network request failed');
      return new Response('', { status: 503 });
    };
    const { result } = await renderHook(() => useFuelAhead(route, true, fix(0)));
    await act(async () => {});
    const offlineTries = requests.length;
    expect(result.current).toBeNull();

    // Still no coverage: the quiet checks reach no server.
    await act(async () => jest.advanceTimersByTime(OFFLINE_CHECK_MS));
    expect(requests.length).toBeGreaterThan(offlineTries);

    // Coverage is back: one more try (with the search's own quick retry), and that is it even if it fails.
    online = true;
    await act(async () => jest.advanceTimersByTimeAsync(OFFLINE_CHECK_MS + OVERPASS_RETRY_DELAY_MS));
    const afterRetry = requests.length;
    await act(async () => jest.advanceTimersByTime(OFFLINE_CHECK_MS * 5));
    expect(requests.length).toBe(afterRetry);
    expect(result.current).toBeNull();
  });

  test('the line opens its details only with the motorcycle stopped', async () => {
    const fuel = {
      next: { station: { id: 'a', type: 'fuel', name: 'Repsol', alongKm: 34, coordinate: atKm(34) }, distanceKm: 12 },
      upcoming: [{ station: { id: 'a', type: 'fuel', name: 'Repsol', alongKm: 34, coordinate: atKm(34) }, distanceKm: 12 }],
    };
    const { rerender } = await render(<FuelAheadLine fuel={fuel} speedKmh={60} />);
    expect(screen.getByText('Próxima gasolinera: 12 km')).toBeOnTheScreen();
    expect(screen.queryByRole('button')).not.toBeOnTheScreen();

    await rerender(<FuelAheadLine fuel={fuel} speedKmh={null} />);
    expect(screen.queryByRole('button')).not.toBeOnTheScreen();

    await rerender(<FuelAheadLine fuel={fuel} speedKmh={2} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Próxima gasolinera: 12 km' }));
    expect(screen.getByText('Próximas gasolineras')).toBeOnTheScreen();
    expect(screen.getByText('A 12 km · km 34 de la ruta')).toBeOnTheScreen();

    // Setting off closes the details.
    await rerender(<FuelAheadLine fuel={fuel} speedKmh={8} />);
    expect(screen.queryByText('Próximas gasolineras')).not.toBeOnTheScreen();
  });
});

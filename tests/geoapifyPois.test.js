import { fireEvent, render, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';
import { PoiAttribution } from '../src/components/PoiAttribution';
import { POI_BUSY_MESSAGE, PoiOfflineError } from '../src/services/poiService';
import { poiProviderFor, poiServiceNames, searchNearbyPois, searchPoisAlongRoute } from '../src/services/poiSearch';
import { parsePlaces } from '../src/services/pois/geoapifyProvider';
import { getRoutePois, ROUTE_POIS_MAX_AGE_MS } from '../src/services/routePoiStorage';
import { routeGeometryKey } from '../src/utils/routeGeometry';
import { calculateDistanceMeters } from '../src/utils/geo';
import { memoryStorage } from './helpers/memoryStorage';

jest.mock('@react-native-async-storage/async-storage', () => require('./helpers/memoryStorage').asyncStorageMock);

const GEOAPIFY = 'https://api.geoapify.com/v2/places';
const OVERPASS = 'https://overpass-api.de/api/interpreter';
const KM_PER_DEGREE = calculateDistanceMeters({ latitude: 40, longitude: 0 }, { latitude: 40, longitude: 1 }) / 1000;
const atKm = (km, offsetKm = 0) => ({ latitude: 40 + offsetKm / 111.32, longitude: -3 + km / KM_PER_DEGREE });
/** A straight road east along latitude 40, one point per kilometre. */
const straightRoute = (km) => Array.from({ length: km + 1 }, (_, index) => atKm(index));

/** A place as Geoapify Places returns it (trimmed from a real answer). */
function feature(id, { latitude, longitude }, properties = {}) {
  return {
    type: 'Feature',
    properties: {
      name: 'Moeve',
      country: 'España',
      formatted: 'Moeve, Avenida de la Ciudad de Barcelona, 61, 28007 Madrid, España',
      categories: ['service', 'service.vehicle', 'service.vehicle.fuel'],
      datasource: { sourcename: 'openstreetmap', attribution: '© OpenStreetMap contributors', raw: { amenity: 'fuel' } },
      brand: 'Moeve',
      place_id: `place-${id}`,
      ...properties,
    },
    geometry: { type: 'Point', coordinates: [longitude, latitude] },
  };
}
const places = (features) => new Response(JSON.stringify({ type: 'FeatureCollection', features }));
const overpassPlaces = (elements) => new Response(JSON.stringify({ elements }));

const originalFetch = globalThis.fetch;
let requests;
let log;
beforeEach(() => {
  process.env.EXPO_PUBLIC_GEOAPIFY_KEY = 'test-key';
  delete process.env.EXPO_PUBLIC_POI_PROVIDER;
  log = jest.spyOn(console, 'log').mockImplementation(() => {});
  memoryStorage.reset();
  requests = [];
});
afterEach(() => {
  delete process.env.EXPO_PUBLIC_GEOAPIFY_KEY;
  delete process.env.EXPO_PUBLIC_POI_PROVIDER;
  log.mockRestore();
  globalThis.fetch = originalFetch;
  jest.useRealTimers();
});
/** Records each request and answers with `respond(url, body)`. */
function serve(respond) {
  globalThis.fetch = async (url, options) => {
    requests.push({ url, options });
    return respond(url, url === GEOAPIFY ? JSON.parse(options.body) : decodeURIComponent(options.body.slice(5)));
  };
}

describe('which service searches each category', () => {
  test('with a key: fuel and viewpoints on Geoapify, mountain passes on Overpass (Geoapify has no category for them)', () => {
    expect(poiProviderFor('fuel').id).toBe('geoapify');
    expect(poiProviderFor('viewpoints').id).toBe('geoapify');
    expect(poiProviderFor('passes').id).toBe('overpass');
    expect(poiServiceNames(['fuel', 'passes', 'viewpoints'])).toEqual(['Geoapify', 'Overpass']);
  });

  test('without a key, or with EXPO_PUBLIC_POI_PROVIDER=overpass, everything goes to Overpass', () => {
    delete process.env.EXPO_PUBLIC_GEOAPIFY_KEY;
    expect(poiProviderFor('fuel').id).toBe('overpass');
    process.env.EXPO_PUBLIC_GEOAPIFY_KEY = 'test-key';
    process.env.EXPO_PUBLIC_POI_PROVIDER = 'overpass';
    expect(poiServiceNames(['fuel', 'viewpoints'])).toEqual(['Overpass']);
  });
});

describe('Geoapify Places', () => {
  test('around the map: a 12 km circle, the key in a header (not in the address), brand before name', async () => {
    serve(() => places([
      feature(1, atKm(1), { city: 'Madrid' }),
      feature(2, atKm(2), { brand: undefined, name: 'Gasolinera El Cruce' }),
      feature(3, atKm(3), { brand: undefined, name: undefined }),
    ]));
    const pois = await searchNearbyPois({ latitude: 40, longitude: -3 }, 'fuel');

    expect(requests).toHaveLength(1);
    const [{ url, options }] = requests;
    expect(url).toBe(GEOAPIFY);
    expect(url).not.toContain('test-key');
    expect(options.method).toBe('POST');
    expect(options.headers['x-api-key']).toBe('test-key');
    expect(JSON.parse(options.body)).toEqual({
      categories: ['service.vehicle.fuel'],
      filter: { type: 'circle', lon: -3, lat: 40, radius: 12000 },
      bias: { type: 'proximity', lon: -3, lat: 40 },
      limit: 30,
      lang: 'es',
    });
    expect(pois.map((poi) => poi.name)).toEqual(['Moeve', 'Gasolinera El Cruce', 'Gasolinera sin nombre']);
    expect(pois[0]).toEqual({
      id: 'geoapify-place-1-fuel',
      type: 'fuel',
      name: 'Moeve',
      coordinate: atKm(1),
      source: 'geoapify',
      // The town, for the list: "Collado Villalba · 200 m de la ruta".
      locality: 'Madrid',
    });
  });

  test('viewpoints use their own category', async () => {
    serve(() => places([feature(1, atKm(1), {
      name: 'La Atalaya',
      brand: undefined,
      categories: ['tourism', 'tourism.attraction', 'tourism.attraction.viewpoint'],
    })]));
    const [viewpoint] = await searchNearbyPois({ latitude: 40, longitude: -3 }, 'viewpoints');
    expect(JSON.parse(requests[0].options.body).categories).toEqual(['tourism.attraction.viewpoint']);
    expect(viewpoint.name).toBe('La Atalaya');
  });

  test('an answer that is not what was asked for is refused', () => {
    expect(() => parsePlaces({ features: [] }, 'fuel')).toThrow('no es válida');
    expect(() => parsePlaces({ type: 'FeatureCollection', features: [feature(1, { latitude: 95, longitude: 0 })] }, 'fuel'))
      .toThrow('coordenadas no válidas');
    expect(() => parsePlaces({ type: 'FeatureCollection', features: [feature(1, atKm(1))] }, 'viewpoints'))
      .toThrow('otra categoría');
  });

  test('along the route: the line with a 1000 m buffer, then only what is within 800 m of the real road, by km', async () => {
    serve(() => places([
      feature('far', atKm(30, 0.95)),
      feature('b', atKm(34, 0.3), { brand: 'Repsol' }),
      feature('a', atKm(12, 0.2), { brand: 'Cepsa' }),
    ]));
    const pois = await searchPoisAlongRoute(straightRoute(50), 'fuel');

    const body = JSON.parse(requests[0].options.body);
    expect(body.filter.type).toBe('polyline');
    expect(body.filter.buffer).toBe(1000);
    expect(body.filter.geometry.type).toBe('LineString');
    // [longitude, latitude], and a straight road needs only its ends.
    expect(body.filter.geometry.coordinates).toEqual([[-3, 40], [Math.round(atKm(50).longitude * 1e5) / 1e5, 40]]);
    expect(body.limit).toBe(500);
    expect(pois.map((poi) => poi.name)).toEqual(['Cepsa', 'Repsol']);
    expect(pois[0].alongKm).toBeCloseTo(12, 1);
    expect(pois[1].alongKm).toBeCloseTo(34, 1);
    // How far from the road, for the list: "200 m de la ruta".
    expect(pois[0].offRouteMeters).toBeGreaterThan(180);
    expect(pois[0].offRouteMeters).toBeLessThan(220);
  });

  test('a full page asks for the next one', async () => {
    const page = Array.from({ length: 500 }, (_, index) => feature(index, atKm(index / 20)));
    serve((_url, body) => places(body.offset === 0 ? page : [feature('last', atKm(30), { brand: 'BP' })]));
    const pois = await searchPoisAlongRoute(straightRoute(50), 'fuel');
    expect(requests.map(({ options }) => JSON.parse(options.body).offset)).toEqual([0, 500]);
    expect(pois).toHaveLength(501);
  });
});

describe('when Geoapify fails', () => {
  test('quota used up (429): Overpass answers instead, with a short wait and no second round', async () => {
    serve((url, query) => url === GEOAPIFY
      ? new Response('{"statusCode":429}', { status: 429 })
      : overpassPlaces([{ type: 'node', id: 7, lat: 40.01, lon: -3.01, tags: { amenity: 'fuel', brand: 'Galp' } }]));
    const pois = await searchNearbyPois({ latitude: 40, longitude: -3 }, 'fuel');

    expect(requests.map(({ url }) => url)).toEqual([GEOAPIFY, OVERPASS]);
    // 6 s here, 4 s on the server, instead of 20 and 18.
    expect(decodeURIComponent(requests[1].options.body.slice(5))).toContain('[timeout:4]');
    expect(pois).toEqual([expect.objectContaining({ name: 'Galp', source: 'overpass' })]);
    expect(log).toHaveBeenCalledWith(expect.stringContaining('[Geoapify] 429'));
  });

  test('if Overpass fails too: "saturado" at once, without the 3 s retry', async () => {
    serve((url) => url === GEOAPIFY
      ? new Response('{"statusCode":401,"message":"Invalid apiKey"}', { status: 401 })
      : new Response('<html>busy</html>', { status: 200 }));
    await expect(searchNearbyPois({ latitude: 40, longitude: -3 }, 'fuel')).rejects.toThrow(POI_BUSY_MESSAGE);
    // Geoapify, then each Overpass server once.
    expect(requests).toHaveLength(3);
  });

  test('Overpass hanging does not keep the rider waiting: 6 s per server', async () => {
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
    globalThis.fetch = (url, options) => {
      requests.push({ url, options });
      if (url === GEOAPIFY) return Promise.resolve(new Response('', { status: 503 }));
      return new Promise((_resolve, reject) => options.signal.addEventListener('abort', () => reject(new Error('aborted'))));
    };
    const result = searchNearbyPois({ latitude: 40, longitude: -3 }, 'fuel').then(() => null, (error) => error);
    await jest.advanceTimersByTimeAsync(12_000);
    expect((await result).message).toBe(POI_BUSY_MESSAGE);
  });

  test('with no coverage at all it is still the offline error (Salida waits for the connection)', async () => {
    globalThis.fetch = async (url) => {
      requests.push({ url });
      throw new TypeError('Network request failed');
    };
    await expect(searchPoisAlongRoute(straightRoute(20), 'fuel')).rejects.toBeInstanceOf(PoiOfflineError);
  });

  test('along a route, when both fail, an expired search for the route is still used', async () => {
    const route = straightRoute(20);
    const old = new Date(Date.now() - ROUTE_POIS_MAX_AGE_MS - 1000).toISOString();
    // Saved before Geoapify: no "source", so it came from Overpass.
    memoryStorage.values.set('@moto-routes/route-pois', JSON.stringify([{
      routeKey: routeGeometryKey(route),
      type: 'fuel',
      savedAt: old,
      pois: [{ id: 'node-1-fuel', type: 'fuel', name: 'Galp', coordinate: atKm(5), alongKm: 5 }],
    }]));
    serve((url) => new Response('', { status: url === GEOAPIFY ? 429 : 504 }));
    const pois = await getRoutePois(route, 'fuel');
    expect(pois).toEqual([expect.objectContaining({ name: 'Galp', source: 'overpass' })]);
    expect(requests[0].url).toBe(GEOAPIFY);
  });
});

describe('credit', () => {
  test('"Powered by Geoapify" and © OpenStreetMap, as links, when the places came from Geoapify', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    await render(<PoiAttribution geoapify suffix="Centro del mapa enviado a Geoapify" />);
    expect(screen.getByText('Powered by Geoapify · © OpenStreetMap · Centro del mapa enviado a Geoapify')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Powered by Geoapify'));
    expect(openURL).toHaveBeenLastCalledWith('https://www.geoapify.com/');
    await fireEvent.press(screen.getByText('© OpenStreetMap'));
    expect(openURL).toHaveBeenLastCalledWith('https://www.openstreetmap.org/copyright');
    openURL.mockRestore();
  });

  test('only © OpenStreetMap when everything came from Overpass', async () => {
    await render(<PoiAttribution geoapify={false} />);
    expect(screen.queryByText('Powered by Geoapify')).not.toBeOnTheScreen();
    expect(screen.getByText('© OpenStreetMap')).toBeOnTheScreen();
  });
});

import { createOsrmProvider } from '../src/services/routing/osrmProvider';
import { createRoutingProvider, readRoutingConfig } from '../src/services/routing/routingConfig';
import { calculateRoadRoute, getRoutingAttribution, getRoutingProvider } from '../src/services/routingService';

const originalFetch = globalThis.fetch;
const waypoints = [
  { latitude: 40.1, longitude: -3.2 },
  { latitude: 41.3, longitude: -4.4 },
];
const legs = (...types) => [{ steps: types.map((type) => ({
  maneuver: { type, ...(type === 'turn' ? { modifier: 'right' } : {}) },
})) }];

afterEach(() => {
  globalThis.fetch = originalFetch;
});

test('requests full GeoJSON and converts coordinates, meters and seconds', async () => {
  let requestedUrl;
  let requestedSignal;
  globalThis.fetch = async (url, options) => {
    requestedUrl = url;
    requestedSignal = options.signal;
    return new Response(JSON.stringify({
      code: 'Ok',
      routes: [{
        distance: 12500,
        duration: 930,
        geometry: {
          type: 'LineString',
          coordinates: [[-3.2, 40.1], [-3.5, 40.5], [-4.4, 41.3]],
        },
        legs: legs('depart', 'turn', 'arrive'),
      }],
    }));
  };
  const controller = new AbortController();
  const result = await calculateRoadRoute(waypoints, controller.signal);
  expect(requestedUrl).toBe('https://router.project-osrm.org/route/v1/driving/-3.2,40.1;-4.4,41.3?overview=full&geometries=geojson&alternatives=true&steps=true');
  expect(requestedSignal).toBe(controller.signal);
  expect(result).toEqual({
    routeCoordinates: [
      { latitude: 40.1, longitude: -3.2 },
      { latitude: 40.5, longitude: -3.5 },
      { latitude: 41.3, longitude: -4.4 },
    ],
    distanceKm: 12.5,
    estimatedMinutes: 15.5,
    turnCount: 1,
    firstLegStepCount: 3,
  });
});

test('rejects too few or invalid waypoints before calling the service', async () => {
  globalThis.fetch = () => { throw new Error('fetch should not be called'); };
  await expect(calculateRoadRoute(waypoints.slice(0, 1))).rejects.toThrow(/dos puntos válidos/);
  await expect(calculateRoadRoute([...waypoints, { latitude: 91, longitude: 0 }])).rejects.toThrow(/dos puntos válidos/);
});

test('preserves cancellation instead of reporting a connection error', async () => {
  const controller = new AbortController();
  const aborted = new Error('aborted');
  globalThis.fetch = async () => {
    controller.abort();
    throw aborted;
  };
  await expect(calculateRoadRoute(waypoints, controller.signal)).rejects.toBe(aborted);
});

test('reports HTTP, network, OSRM and malformed response errors', async () => {
  globalThis.fetch = async () => new Response('', { status: 503 });
  await expect(calculateRoadRoute(waypoints)).rejects.toThrow(/503/);
  globalThis.fetch = async () => { throw new Error('offline'); };
  await expect(calculateRoadRoute(waypoints)).rejects.toThrow(/conexión/);
  globalThis.fetch = async () => new Response(JSON.stringify({ code: 'NoRoute' }));
  await expect(calculateRoadRoute(waypoints)).rejects.toThrow(/No se encontró/);
  globalThis.fetch = async () => new Response('not json');
  await expect(calculateRoadRoute(waypoints)).rejects.toThrow(/respuesta no válida/);
  globalThis.fetch = async () => new Response(JSON.stringify({
    code: 'Ok',
    routes: [{ distance: 1, duration: 2, geometry: { type: 'LineString', coordinates: [[999, 40], [0, 0]] } }],
  }));
  await expect(calculateRoadRoute(waypoints)).rejects.toThrow(/geometría no válida/);
  globalThis.fetch = async () => new Response(JSON.stringify({
    code: 'Ok',
    routes: [{ distance: 1, duration: 2, geometry: { type: 'LineString', coordinates: [[-3.2, 40.1], [-4.4, 41.3]] } }],
  }));
  await expect(calculateRoadRoute(waypoints)).rejects.toThrow(/pasos/);
});

test('route styles request alternatives and select the requested OSRM candidate', async () => {
  const urls = [];
  globalThis.fetch = async (url) => {
    urls.push(url);
    return new Response(JSON.stringify({
      code: 'Ok',
      routes: [10000, 16000, 13000].map((distance, index) => ({
        distance, duration: distance / 10,
        geometry: { type: 'LineString', coordinates: [[-3.2, 40.1], [-4.4, 41.3]] },
        legs: legs('depart', ...Array(index === 2 ? 3 : index).fill('turn'), 'arrive'),
      })),
    }));
  };
  expect((await calculateRoadRoute(waypoints, undefined, 'direct')).distanceKm).toBe(10);
  expect((await calculateRoadRoute(waypoints, undefined, 'balanced')).distanceKm).toBe(13);
  const curvy = await calculateRoadRoute(waypoints, undefined, 'curvy');
  expect(curvy.distanceKm).toBe(13);
  expect(curvy.turnCount).toBe(3);
  expect(urls.every((url) => url.includes('alternatives=true') && url.includes('steps=true'))).toBeTruthy();
});

test('counts turn maneuvers across legs without treating departure, arrival or straight steps as turns', async () => {
  globalThis.fetch = async () => new Response(JSON.stringify({
    code: 'Ok',
    routes: [{
      distance: 10000, duration: 900,
      geometry: { type: 'LineString', coordinates: [[-3.2, 40.1], [-4.4, 41.3]] },
      legs: [
        { steps: [{ maneuver: { type: 'depart', modifier: 'left' } }, { maneuver: { type: 'turn', modifier: 'left' } }, { maneuver: { type: 'continue', modifier: 'straight' } }, { maneuver: { type: 'arrive' } }] },
        { steps: [{ maneuver: { type: 'depart' } }, { maneuver: { type: 'fork', modifier: 'slight right' } }, { maneuver: { type: 'arrive', modifier: 'right' } }] },
      ],
    }],
  }));
  const result = await calculateRoadRoute([...waypoints, waypoints[1]], undefined, 'curvy');
  expect(result.firstLegStepCount).toBe(4);
  expect(result.turnCount).toBe(2);
  expect(result.notice).toBe(undefined);
});

test('balanced mode requests a bounded detour when OSRM supplies no alternatives', async () => {
  const urls = [];
  globalThis.fetch = async (url) => {
    urls.push(url);
    return new Response(JSON.stringify({
      code: 'Ok',
      routes: [{
        distance: urls.length === 1 ? 10000 : 10800,
        duration: 900,
        geometry: { type: 'LineString', coordinates: [[-3.2, 40.1], [-4.4, 41.3]] },
        legs: legs('depart', 'arrive'),
      }],
    }));
  };
  const result = await calculateRoadRoute(waypoints, undefined, 'balanced');
  expect(urls.length).toBe(2);
  expect(urls[0].includes('alternatives=true')).toBeTruthy();
  expect(urls[1].split('?')[0].split(';').length).toBe(3);
  expect(result.distanceKm).toBe(10.8);
  expect(result.notice).toMatch(/desvío/);
});

test('missing alternatives and unsuccessful detours are explicitly disclosed', async () => {
  let count = 0;
  globalThis.fetch = async () => {
    count++;
    if (count === 2) throw new Error('offline');
    return new Response(JSON.stringify({
      code: 'Ok',
      routes: [{
        distance: 10000, duration: 900,
        geometry: { type: 'LineString', coordinates: [[-3.2, 40.1], [-4.4, 41.3]] },
        legs: legs('depart', 'arrive'),
      }],
    }));
  };
  const balanced = await calculateRoadRoute(waypoints, undefined, 'balanced');
  expect(balanced.distanceKm).toBe(10);
  expect(balanced.notice).toMatch(/No se pudo calcular el desvío/);
  count = 0;
  const curvy = await calculateRoadRoute(waypoints, undefined, 'curvy');
  expect(curvy.notice).toBe(undefined);
  expect(count).toBe(1);
});

test('rejects an excessive detour instead of presenting it as a small deviation', async () => {
  let count = 0;
  globalThis.fetch = async () => new Response(JSON.stringify({
    code: 'Ok',
    routes: [{
      distance: ++count === 1 ? 10000 : 40000,
      duration: 900,
      geometry: { type: 'LineString', coordinates: [[-3.2, 40.1], [-4.4, 41.3]] },
      legs: legs('depart', 'arrive'),
    }],
  }));
  const result = await calculateRoadRoute(waypoints, undefined, 'balanced');
  expect(result.distanceKm).toBe(10);
  expect(result.notice).toMatch(/desvío pequeño/);
});

test('P1.8: OSRM is the default provider and its routes carry the OpenStreetMap credit', () => {
  const provider = getRoutingProvider();
  expect(provider.id).toBe('osrm');
  expect(getRoutingAttribution()).toMatch(/OpenStreetMap/);
  expect(getRoutingAttribution()).toMatch(/OSRM/);
});

test('P1.8: the provider and its API key come from EXPO_PUBLIC_ environment variables', () => {
  const saved = { ...process.env };
  try {
    delete process.env.EXPO_PUBLIC_ROUTING_PROVIDER;
    delete process.env.EXPO_PUBLIC_ROUTING_API_KEY;
    expect(readRoutingConfig()).toEqual({ provider: 'osrm', apiKey: null });
    process.env.EXPO_PUBLIC_ROUTING_PROVIDER = ' GraphHopper ';
    process.env.EXPO_PUBLIC_ROUTING_API_KEY = ' abc123 ';
    expect(readRoutingConfig()).toEqual({ provider: 'graphhopper', apiKey: 'abc123' });
    process.env.EXPO_PUBLIC_ROUTING_API_KEY = '   ';
    expect(readRoutingConfig().apiKey).toBe(null);
  } finally {
    process.env = saved;
  }
});

test('P1.8: an unknown provider fails with a clear message instead of a silent fallback', async () => {
  const provider = createRoutingProvider({ provider: 'mapbox', apiKey: 'key' });
  expect(provider.id).toBe('unavailable');
  expect(provider.attribution).toMatch(/OpenStreetMap/);
  await expect(provider.calculateRoute(waypoints, 'direct')).rejects.toThrow(/«mapbox»\) no está disponible/);
});

test('P1.8: the OSRM provider can point to another server (e.g. a self-hosted one)', async () => {
  const requested = [];
  globalThis.fetch = async (url) => {
    requested.push(url);
    return new Response(JSON.stringify({
      code: 'Ok',
      routes: [{ distance: 1000, duration: 60, geometry: { type: 'LineString', coordinates: [[-3.2, 40.1], [-4.4, 41.3]] }, legs: legs('depart', 'arrive') }],
    }));
  };
  const route = await createOsrmProvider('https://osrm.example.com').calculateRoute(waypoints, 'direct');
  expect(route.distanceKm).toBe(1);
  expect(requested[0].startsWith('https://osrm.example.com/route/v1/driving/')).toBeTruthy();
});

test('P1.8: no API key or provider name is written in the routing code', async () => {
  const { readFileSync, readdirSync } = require('fs');
  const folder = require('path').join(__dirname, '../src/services/routing');
  for (const file of readdirSync(folder)) {
    const source = readFileSync(require('path').join(folder, file), 'utf8');
    expect(source).not.toMatch(/(api[_-]?key|access_token|key)=[A-Za-z0-9]/i);
  }
});

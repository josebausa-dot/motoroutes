import { calculateDistanceMeters } from '../src/utils/geo';
import {
  locateOnRoute,
  measureRoute,
  nextAlongRoute,
  progressOnRoute,
  routeGeometryKey,
  routeQueryChunks,
  simplifyRouteLine,
} from '../src/utils/routeGeometry';

// At latitude 40, one degree of longitude is about 85.3 km.
const KM_PER_DEGREE = calculateDistanceMeters({ latitude: 40, longitude: 0 }, { latitude: 40, longitude: 1 }) / 1000;

/** A straight road east along latitude 40, one point every `stepKm`. */
function straightRoute(km, stepKm = 0.1) {
  const points = [];
  for (let distance = 0; distance <= km + 1e-9; distance += stepKm) {
    points.push({ latitude: 40, longitude: -3 + distance / KM_PER_DEGREE });
  }
  return points;
}

/** A twisty road: zigzags 1.5 km to each side every 3 km. */
function twistyRoute(km) {
  return straightRoute(km, 0.5).map((point, index) => ({
    latitude: point.latitude + (index % 6 < 3 ? 0 : 0.0135),
    longitude: point.longitude,
  }));
}

/** Farthest any original point is from the simplified line. */
function maxDeviation(original, simplified) {
  const line = measureRoute(simplified);
  return Math.max(...original.map((point) => locateOnRoute(line, point).offsetMeters));
}

describe('simplifying the route line for Overpass', () => {
  test('a straight road needs only its two ends', () => {
    const route = straightRoute(50);
    expect(simplifyRouteLine(route, 200)).toEqual([route[0], route.at(-1)]);
  });

  test('a bend further than the tolerance stays; nothing strays more than it', () => {
    const route = twistyRoute(30);
    const line = simplifyRouteLine(route, 200);
    expect(line.length).toBeGreaterThan(2);
    expect(line.length).toBeLessThan(route.length);
    expect(line[0]).toBe(route[0]);
    expect(line.at(-1)).toBe(route.at(-1));
    expect(maxDeviation(route, line)).toBeLessThanOrEqual(200);
  });

  test('up to 300 km in one query; a longer route is cut, and the pieces join', () => {
    expect(routeQueryChunks(straightRoute(250))).toHaveLength(1);
    const route = straightRoute(650);
    const chunks = routeQueryChunks(route);
    expect(chunks).toHaveLength(3);
    chunks.slice(1).forEach((chunk, index) => expect(chunk[0]).toBe(chunks[index].at(-1)));
    for (const chunk of chunks) {
      const km = measureRoute(chunk).cumulativeMeters.at(-1) / 1000;
      expect(km).toBeLessThanOrEqual(300.1);
    }
  });

  test('a twisty route gets shorter pieces instead of losing precision: ≤100 points and ≤200 m off', () => {
    const route = twistyRoute(280);
    const chunks = routeQueryChunks(route);
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) expect(chunk.length).toBeLessThanOrEqual(100);
    expect(maxDeviation(route, chunks.flat())).toBeLessThanOrEqual(200);
    expect(chunks[0][0]).toBe(route[0]);
    expect(chunks.at(-1).at(-1)).toBe(route.at(-1));
  });
});

describe('kilometre along the route', () => {
  const route = measureRoute(straightRoute(100));

  test('a station 300 m beside kilometre 34 is at km 34, 300 m off the road', () => {
    const point = { latitude: 40 + 0.3 / 111.32, longitude: -3 + 34 / KM_PER_DEGREE };
    const location = locateOnRoute(route, point);
    expect(location.alongMeters / 1000).toBeCloseTo(34, 1);
    expect(location.offsetMeters).toBeGreaterThan(280);
    expect(location.offsetMeters).toBeLessThan(320);
  });

  test('measured on the full route, not on the simplified line', () => {
    // The twisty road is longer than its straight simplification.
    const twisty = twistyRoute(30);
    const full = measureRoute(twisty);
    const end = locateOnRoute(full, twisty.at(-1)).alongMeters;
    expect(end).toBeCloseTo(full.cumulativeMeters.at(-1), 0);
    expect(end / 1000).toBeGreaterThan(30);
  });
});

describe('next petrol station', () => {
  const stations = [
    { id: 'a', name: 'Repsol', alongKm: 12 },
    { id: 'b', name: 'Cepsa', alongKm: 34 },
    { id: 'c', name: 'BP', alongKm: 80 },
  ];

  test('the first one still ahead, with the distance to it', () => {
    expect(nextAlongRoute(stations, 0)).toEqual({ place: stations[0], distanceKm: 12 });
    const next = nextAlongRoute(stations, 22_000);
    expect(next.place.name).toBe('Cepsa');
    expect(next.distanceKm).toBeCloseTo(12);
    expect(nextAlongRoute(stations, 34_000).place.name).toBe('BP');
    expect(nextAlongRoute(stations, 90_000)).toBeNull();
  });

  test('progress on the route: off it is null, and an out-and-back keeps going forward', () => {
    const outbound = straightRoute(20);
    const route = measureRoute([...outbound, ...outbound.slice(0, -1).reverse()]);
    const at5km = outbound[50];
    // Starting out: the outbound way.
    expect(progressOnRoute(route, at5km, null) / 1000).toBeCloseTo(5, 1);
    // On the way back, the same spot is km 35, not km 5.
    const backAt5km = progressOnRoute(route, at5km, 34_000);
    expect(backAt5km / 1000).toBeCloseTo(35, 1);
    // 3 km off the road.
    expect(progressOnRoute(route, { latitude: 40.03, longitude: at5km.longitude }, 5000)).toBeNull();
  });

  test('a route fingerprint changes with the line', () => {
    const route = straightRoute(10);
    expect(routeGeometryKey(route)).toBe(routeGeometryKey(route.map((point) => ({ ...point }))));
    expect(routeGeometryKey(route)).not.toBe(routeGeometryKey(route.slice(1)));
  });
});

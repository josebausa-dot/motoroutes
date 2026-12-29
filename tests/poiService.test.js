import { getNearbyPois, NEARBY_CLIENT_TIMEOUT_MS, OVERPASS_RETRY_DELAY_MS } from '../src/services/poiService';

const originalFetch = globalThis.fetch;
const position = { latitude: 40, longitude: -3 };
const primary = 'https://overpass-api.de/api/interpreter';
const backup = 'https://overpass.private.coffee/api/interpreter';
const emptyResponse = () => new Response(JSON.stringify({ elements: [] }));
// Development builds log each failed server; the tests check it where it matters.
let log;
beforeEach(() => {
  log = jest.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => {
  log.mockRestore();
  globalThis.fetch = originalFetch;
  jest.useRealTimers();
});

const fakeTimers = () => jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
/** Runs a search that fails, letting the wait before its one retry pass; resolves to the error. */
async function failureAfterRetry(search) {
  fakeTimers();
  const result = search().then(() => null, (error) => error);
  await jest.advanceTimersByTimeAsync(OVERPASS_RETRY_DELAY_MS);
  return result;
}

test('queries within 12 km, with an 18-second Overpass limit and a 30-result cap', async () => {
  const requests = [];
  globalThis.fetch = async (url, options) => {
    requests.push({ url, options });
    const tag = ['amenity', 'tourism', 'mountain_pass'][requests.length - 1];
    const value = ['fuel', 'viewpoint', 'yes'][requests.length - 1];
    return new Response(JSON.stringify({ elements: [
      { type: 'node', id: 1, lat: 40.1, lon: -3.1, tags: { [tag]: value, name: 'Lugar' } },
      { type: 'node', id: 2, lat: 40.2, lon: -3.2, tags: { [tag]: value } },
      { type: 'way', id: 3, center: { lat: 40.3, lon: -3.3 }, tags: { [tag]: value } },
      { type: 'way', id: 4, tags: { [tag]: value } },
    ] }));
  };
  for (const [type, tag, fallback] of [
    ['fuel', '"amenity"="fuel"', 'Gasolinera sin nombre'],
    ['viewpoints', '"tourism"="viewpoint"', 'Mirador sin nombre'],
    ['passes', '"mountain_pass"="yes"', 'Puerto sin nombre'],
  ]) {
    const result = await getNearbyPois(position, type);
    const request = requests.at(-1);
    expect(request.url).toBe(primary);
    expect(request.options.method).toBe('POST');
    expect(decodeURIComponent(request.options.body.slice(5))).toBe(`[out:json][timeout:18];nwr(around:12000,40,-3)[${tag}];out center 30;`);
    expect(result[0].name).toBe('Lugar');
    expect(result[0].type).toBe(type);
    expect(result[1].name).toBe(fallback);
    expect(result[2].coordinate).toEqual({ latitude: 40.3, longitude: -3.3 });
    expect(result.length).toBe(3);
  }
});

test('automatically uses backup after HTTP errors or malformed responses and reports both failures', async () => {
  let urls = [];
  globalThis.fetch = async (url) => {
    urls.push(url);
    return url === primary ? new Response('', { status: 503 }) : emptyResponse();
  };
  expect(await getNearbyPois(position, 'fuel')).toEqual([]);
  expect(urls).toEqual([primary, backup]);

  urls = [];
  globalThis.fetch = async (url) => {
    urls.push(url);
    return url === primary ? new Response(JSON.stringify({ elements: [], remark: 'timeout' })) : emptyResponse();
  };
  expect(await getNearbyPois(position, 'passes')).toEqual([]);
  expect(urls).toEqual([primary, backup]);
  globalThis.fetch = async () => new Response('invalid');
  expect((await failureAfterRetry(() => getNearbyPois(position, 'passes'))).message).toMatch(/No se pudieron cargar/);
});

test('waits 20 seconds, aborts the primary and starts the backup', async () => {
  fakeTimers();
  const requests = [];
  globalThis.fetch = (url, options) => {
    requests.push({ url, signal: options.signal });
    return url === primary ? new Promise(() => {}) : Promise.resolve(emptyResponse());
  };
  const pending = getNearbyPois(position, 'fuel');
  await jest.advanceTimersByTimeAsync(NEARBY_CLIENT_TIMEOUT_MS - 1);
  expect(requests.length).toBe(1);
  await jest.advanceTimersByTimeAsync(1);
  expect(requests[0].signal.aborted).toBe(true);
  expect(requests.map((request) => request.url)).toEqual([primary, backup]);
  expect(await pending).toEqual([]);
});

test('cancellation aborts the request without starting a backup', async () => {
  const requests = [];
  globalThis.fetch = (url, options) => {
    requests.push({ url, signal: options.signal });
    return new Promise(() => {});
  };
  const controller = new AbortController();
  const pending = getNearbyPois(position, 'fuel', controller.signal);
  controller.abort();
  await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  expect(requests.length).toBe(1);
  expect(requests[0].signal.aborted).toBe(true);
});

test('both servers out of time: busy, and no retry (the rider already waited 40 s)', async () => {
  fakeTimers();
  const signals = [];
  globalThis.fetch = (_url, options) => {
    signals.push(options.signal);
    return new Promise(() => {});
  };
  const result = getNearbyPois(position, 'fuel').then(() => null, (error) => error);
  await jest.advanceTimersByTimeAsync(NEARBY_CLIENT_TIMEOUT_MS * 2 + OVERPASS_RETRY_DELAY_MS * 2);
  expect((await result).message).toBe('El servidor de mapas está saturado; inténtalo en un momento.');
  expect(signals).toHaveLength(2);
  expect(signals.every((signal) => signal.aborted)).toBe(true);
});

test('both fail at once: one retry after a short wait, which can succeed', async () => {
  fakeTimers();
  const urls = [];
  globalThis.fetch = async (url) => {
    urls.push(url);
    return urls.length <= 2 ? new Response('', { status: 429 }) : emptyResponse();
  };
  const pending = getNearbyPois(position, 'viewpoints');
  await jest.advanceTimersByTimeAsync(OVERPASS_RETRY_DELAY_MS - 1);
  expect(urls).toEqual([primary, backup]);
  await jest.advanceTimersByTimeAsync(1);
  expect(await pending).toEqual([]);
  expect(urls).toEqual([primary, backup, primary]);
});

test('without coverage there is no retry here (Salida waits for the connection itself)', async () => {
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    throw new TypeError('Network request failed');
  };
  await expect(getNearbyPois(position, 'fuel')).rejects.toMatchObject({ name: 'PoiOfflineError' });
  expect(calls).toBe(2);
});

test('current servers, and a User-Agent that names the app (and nothing about the rider)', async () => {
  const requests = [];
  globalThis.fetch = async (url, options) => {
    requests.push({ url, options });
    return url === primary ? new Response('', { status: 500 }) : emptyResponse();
  };
  await getNearbyPois(position, 'fuel');
  expect(requests.map((request) => request.url)).toEqual([
    'https://overpass-api.de/api/interpreter',
    'https://overpass.private.coffee/api/interpreter',
  ]);
  for (const request of requests) expect(request.options.headers['User-Agent']).toBe('MotoRoutes/1.0 (iOS)');
});

test('busy: 429, 504, an HTML page or a stopped query say so instead of blaming the connection', async () => {
  const busy = 'El servidor de mapas está saturado; inténtalo en un momento.';
  const answers = [
    () => new Response('', { status: 429 }),
    () => new Response('', { status: 504 }),
    // What private.coffee sent: "JSON Parse error: <".
    () => new Response('<!DOCTYPE html><html><body>Too busy</body></html>', { headers: { 'Content-Type': 'text/html' } }),
    () => new Response(JSON.stringify({ elements: [], remark: 'runtime error: Query timed out in "query" at line 1' })),
  ];
  for (const answer of answers) {
    globalThis.fetch = async () => answer();
    expect((await failureAfterRetry(() => getNearbyPois(position, 'fuel'))).message).toBe(busy);
  }
  // Busy here and no answer there: still busy, the phone is online.
  globalThis.fetch = async (url) => {
    if (url === primary) return new Response('', { status: 429 });
    throw new TypeError('Network request failed');
  };
  expect((await failureAfterRetry(() => getNearbyPois(position, 'fuel'))).message).toBe(busy);
  // Any other error keeps the usual message.
  globalThis.fetch = async () => new Response('', { status: 500 });
  expect((await failureAfterRetry(() => getNearbyPois(position, 'fuel'))).message).toMatch(/Comprueba tu conexión/);
});

test('in development each failure is logged with server, HTTP code and reason, never the coordinates', async () => {
  globalThis.fetch = async (url) => {
    if (url === primary) return new Response('', { status: 504 });
    throw new TypeError('Network request failed');
  };
  await failureAfterRetry(() => getNearbyPois(position, 'fuel'));
  const lines = log.mock.calls.map(([line]) => line);
  const round = [
    `[Overpass] ${primary} · 504 · No se pudieron cargar los puntos de interés (504).`,
    `[Overpass] ${backup} · sin respuesta HTTP · Sin respuesta del servidor de puntos de interés. (Network request failed)`,
  ];
  expect(lines).toEqual([...round, ...round]);
  expect(lines.join(' ')).not.toMatch(/40|-3/);
});

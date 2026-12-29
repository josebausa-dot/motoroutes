import { act, renderHook } from '@testing-library/react-native';
import { useNearbyPois } from '../src/hooks/useNearbyPois';

jest.mock('../src/services/poiService', () => ({
  getNearbyPois: (position, type, signal) =>
    new Promise((resolve, reject) => globalThis.__poiRequests.push({ position, type, signal, resolve, reject })),
}));

const here = { latitude: 40, longitude: -3 };
const there = { latitude: 41, longitude: -4 };
let requests;

beforeEach(() => {
  globalThis.__poiRequests = [];
  requests = globalThis.__poiRequests;
});

const renderPois = (position, types) =>
  renderHook(({ position: current, types: selected }) => useNearbyPois(current, selected), {
    initialProps: { position, types },
  });
const settle = (callback) => act(async () => { await callback(); });

test('caches each category and zone, including empty results, when chips are toggled', async () => {
  const { result, rerender } = await renderPois(here, ['fuel', 'passes']);
  expect(result.current.fuel.isLoading).toBe(true);
  expect(result.current.passes.isLoading).toBe(true);
  expect(requests.map((request) => request.type)).toEqual(['passes', 'fuel']);
  await settle(() => {
    requests[0].resolve([]);
    requests[1].resolve([{ id: 'fuel-1' }]);
  });
  expect(result.current.passes.isEmpty).toBe(true);
  expect(result.current.fuel.pois[0].id).toBe('fuel-1');

  await rerender({ position: here, types: [] });
  await rerender({ position: here, types: ['fuel', 'passes'] });
  expect(result.current.fuel.isLoading).toBe(false);
  expect(result.current.passes.isEmpty).toBe(true);
  expect(result.current.fuel.pois[0].id).toBe('fuel-1');
  expect(requests).toHaveLength(2);

  await rerender({ position: there, types: ['fuel'] });
  expect(result.current.fuel.isLoading).toBe(true);
  expect(result.current.fuel.pois).toHaveLength(0);
  expect(requests).toHaveLength(3);
  await rerender({ position: here, types: ['fuel'] });
  expect(requests[2].signal.aborted).toBe(true);
  expect(result.current.fuel.pois[0].id).toBe('fuel-1');
});

test('cancels disabled categories and ignores stale results without interrupting other categories', async () => {
  const { result, rerender } = await renderPois(here, ['fuel', 'passes']);
  await rerender({ position: here, types: ['fuel'] });
  expect(requests[0].signal.aborted).toBe(true);
  expect(requests[1].signal.aborted).toBe(false);
  expect(result.current.fuel.isLoading).toBe(true);
  await settle(() => {
    requests[0].resolve([{ id: 'stale' }]);
    requests[1].resolve([{ id: 'current' }]);
  });
  expect(result.current.passes.pois).toHaveLength(0);
  expect(result.current.fuel.pois[0].id).toBe('current');
});

test('moving to another zone cancels the previous search and ignores its late response', async () => {
  const { result, rerender } = await renderPois(here, ['passes']);
  await rerender({ position: there, types: ['passes'] });
  expect(requests[0].signal.aborted).toBe(true);
  await settle(() => requests[0].resolve([{ id: 'old' }]));
  expect(result.current.passes.pois).toHaveLength(0);
  await settle(() => requests[1].resolve([{ id: 'new' }]));
  expect(result.current.passes.pois[0].id).toBe('new');
});

test('shows a category failure and permits retry without caching it as an empty result', async () => {
  const { result } = await renderPois(here, ['passes']);
  await settle(() => requests[0].reject(new Error('Sin conexión')));
  expect(result.current.passes.error).toBe('Sin conexión');
  expect(result.current.passes.isEmpty).toBe(false);
  await act(async () => result.current.passes.retry());
  expect(result.current.passes.isLoading).toBe(true);
  expect(requests).toHaveLength(2);
  await settle(() => requests[1].resolve([]));
  expect(result.current.passes.isEmpty).toBe(true);
});

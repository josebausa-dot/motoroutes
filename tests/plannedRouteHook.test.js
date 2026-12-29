import { act, renderHook } from '@testing-library/react-native';
import { usePlannedRoute } from '../src/hooks/usePlannedRoute';

jest.mock('../src/services/routingService', () => ({
  calculateRoadRoute: (points, signal, style) =>
    new Promise((resolve) => globalThis.__routeRequests.push({ points, signal, style, resolve })),
}));

const points = [{ latitude: 40, longitude: -3 }, { latitude: 41, longitude: -4 }];

beforeEach(() => {
  globalThis.__routeRequests = [];
  jest.useFakeTimers();
});
afterEach(() => jest.useRealTimers());

test('debounces requests, cancels stale ones and keeps only the latest route', async () => {
  const requests = globalThis.__routeRequests;
  const { result, rerender } = await renderHook(({ style }) => usePlannedRoute(points, style), {
    initialProps: { style: 'curvy' },
  });
  expect(result.current.isLoading).toBe(true);

  await act(async () => jest.advanceTimersByTime(350));
  expect(requests[0].style).toBe('curvy');

  await rerender({ style: 'direct' });
  expect(result.current.route).toBeNull();
  expect(requests[0].signal.aborted).toBe(true);
  await act(async () => jest.advanceTimersByTime(350));
  expect(requests[1].style).toBe('direct');

  await act(async () => requests[0].resolve({ distanceKm: 100 }));
  expect(result.current.route).toBeNull();
  await act(async () => requests[1].resolve({ distanceKm: 20 }));
  expect(result.current.route.distanceKm).toBe(20);
});

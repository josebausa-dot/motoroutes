import { act, renderHook } from '@testing-library/react-native';
import { useTrackerMap } from '../src/screens/components/tracker/useTrackerMap';
import { useRouteFraming } from '../src/screens/components/planner/useRouteFraming';

// A command sent to a map that is not ready, or that is gone, can crash iOS
// (Sentry: RCTMountingManager synchronouslyDispatchCommand). Salida and
// Planificar only move the map once it says it is ready.

const mapMethods = () => ({ animateToRegion: jest.fn(), fitToCoordinates: jest.fn() });
const at = (latitude) => ({ coords: { latitude, longitude: -3.7 } });
const line = [{ latitude: 40.4, longitude: -3.7 }, { latitude: 40.5, longitude: -3.8 }];

describe('Salida: the camera waits for the map', () => {
  const renderTracker = async (props) => {
    const hook = await renderHook((current) => useTrackerMap(current), {
      initialProps: { location: at(40.4), selectedRoute: null, plannedRoute: undefined, status: 'recording', insets: { top: 0, bottom: 0 }, ...props },
    });
    const map = mapMethods();
    hook.result.current.mapRef.current = map;
    return { ...hook, map };
  };

  test('following the rider: nothing before onMapReady, then it centres', async () => {
    const { result, rerender, map } = await renderTracker();
    await rerender({ location: at(40.41), selectedRoute: null, plannedRoute: undefined, status: 'recording', insets: { top: 0, bottom: 0 } });
    result.current.centerOnUser();
    expect(map.animateToRegion).not.toHaveBeenCalled();

    await act(async () => result.current.onMapReady());
    expect(map.animateToRegion).toHaveBeenCalledTimes(1);
  });

  test('once the map is gone, new positions do not move it', async () => {
    const { result, rerender, map } = await renderTracker();
    await act(async () => result.current.onMapReady());
    map.animateToRegion.mockClear();
    await act(async () => result.current.onMapGone());
    await rerender({ location: at(40.42), selectedRoute: null, plannedRoute: undefined, status: 'recording', insets: { top: 0, bottom: 0 } });
    expect(map.animateToRegion).not.toHaveBeenCalled();
  });

  test('a planned route is framed when the map is ready, not on the first layout', async () => {
    const plannedRoute = { routeCoordinates: line };
    const { result, map } = await renderTracker({ plannedRoute, status: 'idle' });
    result.current.fitDisplayedRoute(); // what a layout before the map is ready does
    expect(map.fitToCoordinates).not.toHaveBeenCalled();

    await act(async () => result.current.onMapReady());
    expect(map.fitToCoordinates).toHaveBeenCalledWith(line, expect.anything());
  });
});

describe('Planificar: framing the route waits for the map', () => {
  test('nothing until the map is ready; then the route is framed, and the button works', async () => {
    const map = mapMethods();
    const mapRef = { current: map };
    const { result, rerender } = await renderHook(
      ({ ready }) => useRouteFraming(mapRef, line, 'route-1', 400, ready),
      { initialProps: { ready: false } },
    );
    result.current();
    expect(map.fitToCoordinates).not.toHaveBeenCalled();

    await rerender({ ready: true });
    expect(map.fitToCoordinates).toHaveBeenCalledTimes(1);
    result.current();
    expect(map.fitToCoordinates).toHaveBeenCalledTimes(2);
  });
});

import { Text } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as Speech from 'expo-speech';
import { clientMock, createFakeSupabase } from './helpers/accountMocks';
import { daysFromNow, groupRideRow, member } from './helpers/groupRideRows';
import { memoryStorage } from './helpers/memoryStorage';
import { measureRoute } from '../src/utils/routeGeometry';
import { parseGroupRideRow, isGroupRide } from '../src/services/groupRides/groupRideGuards';
import { listGroupRides, setGroupRideRegroup } from '../src/services/groupRides/groupRideService';
import {
  REGROUP_ARRIVAL_TEXT,
  regroupDistance,
  regroupLine,
} from '../src/services/groupRides/live/groupRegroup';
import { applyPosition } from '../src/services/groupRides/live/groupLiveMath';
import {
  regroupedAlong,
  SIMULATED_RIDERS,
  startGroupSimulation,
  stopGroupSimulation,
} from '../src/services/groupRides/live/groupSimulation';
import { resetGroupAlertSettingsForTests } from '../src/services/groupRides/live/groupAlertSettings';
import { buildGroupView } from '../src/screens/components/tracker/groupLiveView';
import { useGroupRideLive } from '../src/screens/components/tracker/useGroupRideLive';
import { GroupRideSheet } from '../src/screens/components/tracker/GroupRideSheet';
import { snapToRoute } from '../src/screens/components/groupRides/GroupRideRegroup';
import { refreshGroupRides, resetGroupRidesForTests } from '../src/hooks/useGroupRides';
import { resetGroupLiveSessionForTests } from '../src/services/groupRides/live/groupLiveSession';
import GroupRideDetailScreen from '../src/screens/GroupRideDetailScreen';

jest.mock('@react-navigation/native', () => ({
  useFocusEffect: (effect) => require('react').useEffect(effect, [effect]),
}));
jest.mock('@react-native-async-storage/async-storage', () => require('./helpers/memoryStorage').asyncStorageMock);
jest.mock('expo-apple-authentication', () => require('./helpers/accountMocks').appleMock);
jest.mock('expo-crypto', () => require('./helpers/accountMocks').cryptoMock);
jest.mock('expo-speech', () => ({ speak: jest.fn() }));
jest.mock('react-native-maps', () => require('./helpers/mapsMock'));
jest.mock('../src/services/supabase/supabaseClient', () => require('./helpers/accountMocks').clientMock);
jest.mock('../src/services/backgroundLocation', () => ({
  setContinuousRideUpdates: jest.fn(),
  subscribeToRideLocations: () => () => {},
}));
jest.mock('../src/services/groupRides/live/groupLiveChannel', () => ({ listenToGroupRide: jest.fn(() => () => {}) }));

// A straight route north from (40, -4): about 22.2 km.
const METERS_PER_DEGREE = 111_195;
const line = Array.from({ length: 21 }, (_, index) => ({ latitude: 40 + index * 0.01, longitude: -4 }));
const route = measureRoute(line);
const at = (meters) => ({ latitude: 40 + meters / METERS_PER_DEGREE, longitude: -4 });
const T0 = 1_000_000;

let supabase;

beforeEach(() => {
  jest.clearAllMocks();
  memoryStorage.reset();
  resetGroupAlertSettingsForTests();
  resetGroupRidesForTests();
  resetGroupLiveSessionForTests();
  stopGroupSimulation();
  supabase = createFakeSupabase();
  clientMock.getSupabase.mockReturnValue(supabase);
  process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://abc.supabase.co';
  process.env.EXPO_PUBLIC_SUPABASE_KEY = 'sb_publishable_test';
  globalThis.fetch = jest.fn(async () => ({ ok: true, status: 202 }));
});

describe('the regroup point on the server', () => {
  test('read with the ride; missing columns (an older server) or an older cache mean no point', () => {
    const ride = parseGroupRideRow(groupRideRow({ regroup_latitude: 40.75, regroup_longitude: -4.15 }));
    expect(ride.regroup).toEqual({ latitude: 40.75, longitude: -4.15 });
    expect(parseGroupRideRow(groupRideRow()).regroup).toBeNull();
    expect(parseGroupRideRow(groupRideRow({ regroup_latitude: 120, regroup_longitude: -4 })).regroup).toBeNull();

    const { regroup: _ignored, ...cachedBefore } = ride;
    expect(isGroupRide(cachedBefore)).toBe(true);
    expect(isGroupRide(ride)).toBe(true);
    expect(isGroupRide({ ...ride, regroup: { latitude: 'x' } })).toBe(false);
  });

  test('the creator marks it (rounded) and the group gets a "regroup" ping with no data; null takes it away', async () => {
    supabase.setSession('user-1');
    await setGroupRideRegroup('ride-1', { latitude: 40.7512345, longitude: -4.1598765 });
    expect(supabase.rpc).toHaveBeenCalledWith('set_group_ride_regroup', { ride: 'ride-1', latitude: 40.75123, longitude: -4.15988 });
    await act(async () => {});
    expect(fetch).toHaveBeenCalledWith(
      'https://abc.supabase.co/realtime/v1/api/broadcast/group-ride%3Aride-1/events/regroup?private=true',
      expect.objectContaining({ method: 'POST', body: '{}' }),
    );

    await setGroupRideRegroup('ride-1', null);
    expect(supabase.rpc).toHaveBeenCalledWith('set_group_ride_regroup', { ride: 'ride-1', latitude: null, longitude: null });
  });

  test('the server refuses: the message in Spanish', async () => {
    supabase.rpc.mockResolvedValueOnce({ data: null, error: { message: 'not_creator' } });
    await expect(setGroupRideRegroup('ride-1', at(100))).rejects.toThrow('Solo quien creó la quedada puede hacer eso.');
    supabase.rpc.mockResolvedValueOnce({ data: null, error: { message: 'ride_over' } });
    await expect(setGroupRideRegroup('ride-1', at(100))).rejects.toThrow('La quedada ya ha terminado.');
  });

  test('before the migration is run, the list still loads (without the new columns)', async () => {
    const asked = [];
    supabase.from = jest.fn(() => {
      let columns = '';
      const builder = {
        select: (text) => { columns = text; asked.push(text); return builder; },
        order: async () => (columns.includes('regroup')
          ? { data: null, error: { code: '42703', message: 'column group_rides.regroup_latitude does not exist' } }
          : { data: [groupRideRow()], error: null }),
      };
      return builder;
    });
    const rides = await listGroupRides();
    expect(rides).toHaveLength(1);
    expect(rides[0].regroup).toBeNull();
    expect(asked).toHaveLength(2);
  });
});

describe('getting there', () => {
  test('how far: along the route while ahead, in a straight line once past it; the line for the card', () => {
    expect(regroupDistance(at(1000), at(5200), route, 1000)).toBeCloseTo(4200, -1);
    expect(regroupDistance(at(6000), at(5200), route, 6000)).toBeCloseTo(800, -1);
    expect(regroupDistance(at(1000), at(5200), null, null)).toBeCloseTo(4200, -1);
    expect(regroupLine(4200)).toBe('REAGRUPAR · 4,2 KM');
    expect(regroupLine(120)).toBe('REAGRUPAR · AQUÍ');
  });

  test('waiting stopped at the regroup point is not an alert', () => {
    const view = (regroup) => buildGroupView({
      me: { coordinate: at(3000), heading: null },
      meId: 'me',
      meMoving: true,
      members: [{ userId: 'ana', displayName: 'Ana', color: '#222222' }],
      companions: {
        ana: { ...applyPosition(undefined, { u: 'ana', ...{ lat: at(5000).latitude, lon: -4 }, s: 0, h: null, t: T0 }, T0), stoppedSince: T0 - 10 * 60_000 },
      },
      route,
      now: T0,
      thresholds: { behindKm: 2, stoppedMinutes: 3 },
      previousAlong: new Map(),
      regroup,
    });
    expect(view(null).alerts.map((alert) => alert.key)).toEqual(['ana:stopped']);
    const waiting = view(at(5100));
    expect(waiting.alerts).toEqual([]);
    expect(waiting.rows.find((row) => row.userId === 'ana').detail).toBe('en el reagrupamiento');
  });

  test('simulation: those behind ride to the point (Ana too) and wait; whoever is past it waits where they are', () => {
    const total = 22_000;
    const regroup = { alongMeters: 5000, setAt: T0 + 60_000 };
    const [carlos, ana, luis] = SIMULATED_RIDERS;
    // Ana is stopped since 45 s; marked at 60 s, she sets off again and gets there.
    const anaAtMark = regroupedAlong(ana, T0, T0 + 60_000, total, regroup);
    expect(regroupedAlong(ana, T0, T0 + 61_000, total, regroup).meters).toBeGreaterThan(anaAtMark.meters);
    expect(regroupedAlong(ana, T0, T0 + 600_000, total, regroup)).toEqual({ meters: 5000, waiting: true });
    expect(regroupedAlong(luis, T0, T0 + 600_000, total, regroup)).toEqual({ meters: 5000, waiting: true });
    // Carlos is past 5 km at 60 s: he waits there.
    const carlosAtMark = regroupedAlong(carlos, T0, T0 + 60_000, total, null).meters;
    expect(carlosAtMark).toBeGreaterThan(5000);
    expect(regroupedAlong(carlos, T0, T0 + 600_000, total, regroup)).toEqual({ meters: carlosAtMark, waiting: true });
  });
});

describe('in Salida (simulation)', () => {
  test('REAGRUPAR AQUÍ: the riders go there, "Llegas al reagrupamiento" is said once, nothing is sent', async () => {
    jest.useFakeTimers({ now: T0 });
    try {
      supabase.setSession('user-1');
      supabase.groupRideRows = [groupRideRow({
        starts_at: daysFromNow(5),
        route_line: line.map((point) => [point.latitude, point.longitude]),
        route_km: '22.2',
        group_ride_members: [member('user-1', 'José', 'going', '2026-12-08T09:00:00Z')],
      })];
      await act(() => refreshGroupRides());
      startGroupSimulation('ride-1');

      let live;
      function Probe() {
        live = useGroupRideLive('recording', null, undefined);
        return <Text>{live.alert?.text ?? 'sin avisos'}</Text>;
      }
      await render(<Probe />);
      await act(async () => jest.advanceTimersByTime(5_000));
      expect(live.regroup.canMark).toBe(true);
      expect(live.regroup.regroup).toBeNull();

      await act(async () => live.regroup.markHere());
      expect(live.regroup.regroup.line).toMatch(/^REAGRUPAR · /);
      expect(supabase.rpc).not.toHaveBeenCalledWith('set_group_ride_regroup', expect.anything());

      await act(async () => jest.advanceTimersByTime(120_000));
      expect(live.regroup.regroup.line).toBe('REAGRUPAR · AQUÍ');
      expect(screen.getByText(REGROUP_ARRIVAL_TEXT)).toBeOnTheScreen();
      expect(live.rows.filter((row) => row.detail === 'en el reagrupamiento').length).toBeGreaterThanOrEqual(3);
      await act(async () => jest.advanceTimersByTime(60_000));
      expect(Speech.speak.mock.calls.filter(([text]) => text === REGROUP_ARRIVAL_TEXT)).toHaveLength(1);
      expect(fetch).not.toHaveBeenCalled();

      await act(async () => live.regroup.clear());
      expect(live.regroup.regroup).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  test('VER GRUPO: REAGRUPAR AQUÍ only stopped, and QUITAR when there is one', async () => {
    const regroup = (extra) => ({
      line: 'REAGRUPAR · 4,2 KM', exists: true, canMark: true, stopped: true, busy: false, error: null,
      onMarkHere: jest.fn(), onClear: jest.fn(), ...extra,
    });
    const summary = { hasRoute: true, spanMeters: null, spreadMeters: null };
    const props = regroup();
    const view = await render(<GroupRideSheet visible rows={[]} riders={2} summary={summary} regroup={props} onShowOnMap={jest.fn()} onClose={jest.fn()} />);
    expect(screen.getByText('REAGRUPAR · 4,2 KM')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('REAGRUPAR AQUÍ (CAMBIAR)'));
    expect(props.onMarkHere).toHaveBeenCalled();
    await fireEvent.press(screen.getByText('QUITAR REAGRUPAMIENTO'));
    expect(props.onClear).toHaveBeenCalled();

    await view.rerender(<GroupRideSheet visible rows={[]} riders={2} summary={summary} regroup={regroup({ stopped: false })} onShowOnMap={jest.fn()} onClose={jest.fn()} />);
    expect(screen.getByText('Para marcar el punto de reagrupamiento, detente.')).toBeOnTheScreen();
    await view.rerender(<GroupRideSheet visible rows={[]} riders={2} summary={summary} regroup={regroup({ canMark: false })} onShowOnMap={jest.fn()} onClose={jest.fn()} />);
    expect(screen.queryByText('REAGRUPAR AQUÍ (CAMBIAR)')).not.toBeOnTheScreen();
    expect(screen.queryByText('QUITAR REAGRUPAMIENTO')).not.toBeOnTheScreen();
  });
});

describe('in the ride detail', () => {
  const navigation = { navigate: jest.fn(), goBack: jest.fn(), popTo: jest.fn(), setParams: jest.fn() };
  const props = { navigation, route: { params: { rideId: 'ride-1' } } };

  test('a tap is snapped onto the route, and off it does not count', () => {
    const snapped = snapToRoute(line, { latitude: 40.05, longitude: -4.002 });
    expect(snapped.point.longitude).toBeCloseTo(-4, 6);
    expect(snapped.km).toBeCloseTo(5.56, 1);
    expect(snapToRoute(line, { latitude: 40.05, longitude: -3.9 })).toBeNull();
  });

  test('its creator taps the route, confirms and it is marked; then takes it away', async () => {
    supabase.setSession('user-1');
    supabase.groupRideRows = [groupRideRow()];
    await act(() => refreshGroupRides());
    await render(<GroupRideDetailScreen {...props} />);
    expect(screen.getByText('Toca un punto de la ruta en el mapa para marcarlo.')).toBeOnTheScreen();

    await fireEvent(screen.getByTestId('map'), 'press', { nativeEvent: { coordinate: { latitude: 40.0, longitude: -3.5 } } });
    expect(screen.getByText('Toca justo sobre la línea de la ruta.')).toBeOnTheScreen();

    await fireEvent(screen.getByTestId('map'), 'press', { nativeEvent: { coordinate: { latitude: 40.7, longitude: -4.1 } } });
    expect(screen.getByText('¿Reagrupar aquí?')).toBeOnTheScreen();
    supabase.groupRideRows = [groupRideRow({ regroup_latitude: 40.7, regroup_longitude: -4.1 })];
    await fireEvent.press(screen.getByText('MARCAR'));
    expect(supabase.rpc).toHaveBeenCalledWith('set_group_ride_regroup', { ride: 'ride-1', latitude: 40.7, longitude: -4.1 });
    expect(await screen.findByTestId('regroup-marker')).toBeOnTheScreen();
    expect(screen.getByText(/^En el km .* de la ruta$/)).toBeOnTheScreen();

    await fireEvent.press(screen.getByText('Quitar el punto de reagrupamiento'));
    supabase.groupRideRows = [groupRideRow()];
    await fireEvent.press(screen.getByText('QUITAR'));
    expect(supabase.rpc).toHaveBeenCalledWith('set_group_ride_regroup', { ride: 'ride-1', latitude: null, longitude: null });
  });

  test('the others see the point but cannot mark it', async () => {
    supabase.setSession('user-2');
    supabase.groupRideRows = [groupRideRow({ regroup_latitude: 40.7, regroup_longitude: -4.1 })];
    await act(() => refreshGroupRides());
    await render(<GroupRideDetailScreen {...props} />);
    expect(screen.getByTestId('regroup-marker')).toBeOnTheScreen();
    expect(screen.getByText('PUNTO DE REAGRUPAMIENTO')).toBeOnTheScreen();
    expect(screen.queryByText(/Toca .* ruta/)).not.toBeOnTheScreen();
    expect(screen.queryByText('Quitar el punto de reagrupamiento')).not.toBeOnTheScreen();
    expect(screen.getByTestId('map').props.onPress).toBeUndefined();
  });
});

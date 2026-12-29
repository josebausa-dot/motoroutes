import { Text } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as Speech from 'expo-speech';
import { clientMock, createFakeSupabase } from './helpers/accountMocks';
import { daysFromNow, groupRideRow, member } from './helpers/groupRideRows';
import { memoryStorage } from './helpers/memoryStorage';
import { measureRoute } from '../src/utils/routeGeometry';
import { applyPosition, formatGap } from '../src/services/groupRides/live/groupLiveMath';
import { groupOrder, formatGroupDistance } from '../src/services/groupRides/live/groupOrder';
import {
  DEFAULT_GROUP_ALERTS,
  GROUP_ALERTS_KEY,
  loadGroupAlertSettings,
  resetGroupAlertSettingsForTests,
  saveGroupAlertSettings,
} from '../src/services/groupRides/live/groupAlertSettings';
import {
  simulatedMe,
  simulatedPositions,
  startGroupSimulation,
  stopGroupSimulation,
} from '../src/services/groupRides/live/groupSimulation';
import { buildGroupView, groupHeadline, pickDriveRows } from '../src/screens/components/tracker/groupLiveView';
import { useGroupRideLive } from '../src/screens/components/tracker/useGroupRideLive';
import { GroupAlertSettingsPanel } from '../src/screens/components/tracker/GroupAlertSettingsPanel';
import { GroupRideSheet } from '../src/screens/components/tracker/GroupRideSheet';
import { refreshGroupRides, resetGroupRidesForTests } from '../src/hooks/useGroupRides';
import { resetGroupLiveSessionForTests } from '../src/services/groupRides/live/groupLiveSession';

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

// A straight route north from (40, -4): 0.2° of latitude, about 22.2 km.
const METERS_PER_DEGREE = 111_195;
const line = Array.from({ length: 21 }, (_, index) => ({ latitude: 40 + index * 0.01, longitude: -4 }));
const route = measureRoute(line);
const at = (meters) => ({ latitude: 40 + meters / METERS_PER_DEGREE, longitude: -4 });
const T0 = 1_000_000;
const heardAt = (meters, speed, time = T0) => applyPosition(undefined, { u: 'x', lat: at(meters).latitude, lon: -4, s: speed, h: null, t: time }, time);
const members = [
  { userId: 'carlos', displayName: 'Carlos', color: '#111111' },
  { userId: 'ana', displayName: 'Ana', color: '#222222' },
  { userId: 'luis', displayName: 'Luis', color: '#333333' },
];

beforeEach(() => {
  jest.clearAllMocks();
  memoryStorage.reset();
  resetGroupAlertSettingsForTests();
  stopGroupSimulation();
});

describe('order of the group on the route', () => {
  test('place, %, gaps to the first, the last and the rider riding ahead', () => {
    const riders = [
      { userId: 'me', coordinate: at(6000) },
      { userId: 'carlos', coordinate: at(8000) },
      { userId: 'luis', coordinate: at(2000) },
    ];
    const order = groupOrder(riders, route);
    expect(order.hasRoute).toBe(true);
    const carlos = order.places.get('carlos');
    const luis = order.places.get('luis');
    expect(carlos.rank).toBe(1);
    expect(order.places.get('me').rank).toBe(2);
    expect(luis.rank).toBe(3);
    expect(carlos.percent).toBe(36);
    expect(luis.toFirstMeters).toBeCloseTo(6000, -1);
    expect(carlos.toLastMeters).toBeCloseTo(6000, -1);
    expect(luis.toAheadMeters).toBeCloseTo(4000, -1);
    expect(carlos.toAheadMeters).toBeNull();
    expect(order.spanMeters).toBeCloseTo(6000, -1);
  });

  test('a stopped rider ahead does not count: the gap is to the next one still riding', () => {
    const riders = [
      { userId: 'me', coordinate: at(6000) },
      { userId: 'ana', coordinate: at(3000) },
      { userId: 'luis', coordinate: at(2000) },
    ];
    expect(groupOrder(riders, route).places.get('luis').toAheadMeters).toBeCloseTo(1000, -1);
    expect(groupOrder(riders, route, new Map(), new Set(['ana'])).places.get('luis').toAheadMeters).toBeCloseTo(4000, -1);
  });

  test('over 1 km off the route: no place; without a route, only the spread', () => {
    const away = { userId: 'luis', coordinate: { latitude: 40.05, longitude: -3.97 } };
    expect(groupOrder([{ userId: 'me', coordinate: at(1000) }, away], route).places.get('luis').rank).toBeNull();
    const loose = groupOrder([{ userId: 'me', coordinate: at(0) }, { userId: 'luis', coordinate: at(3400) }], null);
    expect(loose.hasRoute).toBe(false);
    expect(formatGroupDistance(loose.spreadMeters)).toBe('3,4 km');
    expect(formatGroupDistance(990)).toBe('1,0 km');
    expect(formatGroupDistance(960)).toBe('950 m');
    expect(formatGap(990)).toBe('1,0 km');
    expect(groupHeadline(4, loose)).toBe('GRUPO · 4 MOTOS · REPARTIDO EN 3,4 KM');
  });
});

describe('the rows and the alerts with the rider thresholds', () => {
  const view = (companions, thresholds = DEFAULT_GROUP_ALERTS, now = T0 + 1000) => buildGroupView({
    me: { coordinate: at(6000), heading: 0 },
    meId: 'me',
    meMoving: true,
    members,
    companions,
    route,
    now,
    thresholds,
    previousAlong: new Map(),
  });

  test('left behind the rider ahead over the threshold (2 km by default, 3 km if chosen)', () => {
    const companions = { carlos: heardAt(8000, 70), ana: heardAt(5500, 60), luis: heardAt(3000, 50) };
    const group = view(companions);
    expect(group.rows.map((row) => row.name)).toEqual(['Carlos', 'Tú', 'Ana', 'Luis']);
    const luis = group.rows.find((row) => row.userId === 'luis');
    expect(luis.state).toBe('behind');
    expect(luis.detail).toBe('descolgado · 2,5 km');
    expect(group.alerts).toEqual([expect.objectContaining({ key: 'luis:behind', text: 'Luis se ha quedado 2,5 km detrás' })]);
    expect(group.rows.find((row) => row.userId === 'carlos').detail).toBe('en cabeza');
    expect(group.rows.find((row) => row.isMe).detail).toBe('a 2,0 km del 1.º');
    expect(view(companions, { behindKm: 3, stoppedMinutes: 3 }).alerts).toEqual([]);
  });

  test('stopped over the chosen minutes, and said with them', () => {
    const ana = { ...heardAt(5800, 0, T0), stoppedSince: T0 };
    const companions = { carlos: heardAt(8000, 70, T0 + 150_000), ana: { ...ana, heardAt: T0 + 150_000 } };
    expect(view(companions, DEFAULT_GROUP_ALERTS, T0 + 150_000).alerts).toEqual([]);
    const group = view(companions, { behindKm: 2, stoppedMinutes: 2 }, T0 + 150_000);
    expect(group.alerts).toEqual([expect.objectContaining({ key: 'ana:stopped', spoken: 'Ana lleva más de dos minutos sin moverse, a 200 metros.' })]);
  });

  test('riding, three rows at most: alerts first, then me, shown in the order of the group', () => {
    const companions = { carlos: heardAt(8000, 70), ana: heardAt(7000, 60), luis: heardAt(3000, 50) };
    const rows = view(companions).rows;
    expect(pickDriveRows(rows).map((row) => row.name)).toEqual(['Carlos', 'Tú', 'Luis']);
  });
});

describe('alert settings (on the phone)', () => {
  test('defaults, saved in order, and an unreadable value falls back to the defaults', async () => {
    expect(await loadGroupAlertSettings()).toEqual({ behindKm: 2, stoppedMinutes: 3 });
    await saveGroupAlertSettings({ behindKm: 5 });
    await saveGroupAlertSettings({ stoppedMinutes: 10 });
    expect(JSON.parse(memoryStorage.values.get(GROUP_ALERTS_KEY))).toEqual({ behindKm: 5, stoppedMinutes: 10 });
    await saveGroupAlertSettings({ behindKm: 7 });
    expect(JSON.parse(memoryStorage.values.get(GROUP_ALERTS_KEY)).behindKm).toBe(5);

    resetGroupAlertSettingsForTests();
    memoryStorage.values.set(GROUP_ALERTS_KEY, '{"behindKm":"mucho"}');
    expect(await loadGroupAlertSettings()).toEqual(DEFAULT_GROUP_ALERTS);
  });

  test('Controles de salida: choosing 1 km and 5 min', async () => {
    await render(<GroupAlertSettingsPanel />);
    await fireEvent.press(screen.getByLabelText('SE QUEDA ATRÁS MÁS DE: 1 kilómetros'));
    await fireEvent.press(screen.getByLabelText('PARADO MÁS DE: 5 minutos'));
    expect(screen.getByLabelText('SE QUEDA ATRÁS MÁS DE: 1 kilómetros')).toBeSelected();
    expect(JSON.parse(memoryStorage.values.get(GROUP_ALERTS_KEY))).toEqual({ behindKm: 1, stoppedMinutes: 5 });
  });
});

describe('VER GRUPO', () => {
  test('every rider with place, %, gaps to the first and the last; VER EN EL MAPA', async () => {
    const rows = buildGroupView({
      me: { coordinate: at(6000), heading: 0 }, meId: 'me', meMoving: true, members,
      companions: { carlos: heardAt(8000, 70), luis: heardAt(5000, 60) },
      route, now: T0 + 1000, thresholds: DEFAULT_GROUP_ALERTS, previousAlong: new Map(),
    }).rows;
    const onShowOnMap = jest.fn();
    await render(<GroupRideSheet visible rows={rows} riders={3} summary={{ hasRoute: true, spanMeters: 3000, spreadMeters: null }} onShowOnMap={onShowOnMap} onClose={() => {}} />);
    expect(screen.getByText('GRUPO · 3 MOTOS · 3,0 KM CABEZA–COLA')).toBeOnTheScreen();
    expect(screen.getByText('a 2,0 km del 1.º · a 1,0 km del último')).toBeOnTheScreen();
    expect(screen.getByText('en cabeza · a 3,0 km del último')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('VER EN EL MAPA'));
    expect(onShowOnMap).toHaveBeenCalled();
  });
});

describe('MODO SIMULACIÓN (development only)', () => {
  test('the fake riders: Luis drops back, Ana stops after 45 s, at the speed-up', () => {
    const early = simulatedPositions(route, T0, T0 + 10_000);
    expect(early.map((message) => message.u)).toEqual(['sim-carlos', 'sim-ana', 'sim-luis']);
    const later = simulatedPositions(route, T0, T0 + 75_000);
    const luisMeters = (later[2].lat - 40) * METERS_PER_DEGREE;
    const meMeters = (simulatedMe(route, T0, T0 + 75_000).latitude - 40) * METERS_PER_DEGREE;
    expect(meMeters - luisMeters).toBeGreaterThan(2000);
    expect(later[1].s).toBe(0);
    expect(early[1].s).toBe(60);
  });

  test('in Salida: the group card and the alert (said aloud), without sending or listening to anything', async () => {
    jest.useFakeTimers({ now: T0 });
    const supabase = createFakeSupabase();
    clientMock.getSupabase.mockReturnValue(supabase);
    process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://abc.supabase.co';
    process.env.EXPO_PUBLIC_SUPABASE_KEY = 'sb_publishable_test';
    globalThis.fetch = jest.fn(async () => ({ ok: true, status: 202 }));
    resetGroupLiveSessionForTests();
    resetGroupRidesForTests();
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
    expect(live.simulating).toBe(true);
    expect(live.riders).toBe(4);
    expect(live.rows.map((row) => row.name)).toEqual(['Carlos (sim)', 'Ana (sim)', 'Tú', 'Luis (sim)']);

    await act(async () => {
      jest.advanceTimersByTime(80_000);
    });
    // Luis drops back, and Ana (stopped at 45 s) is left over 2 km behind the group too.
    expect(screen.getByText(/se ha quedado .* km detrás$/)).toBeOnTheScreen();
    expect(Speech.speak).toHaveBeenCalledWith(expect.stringMatching(/^Luis \(sim\) se ha quedado/), { language: 'es-ES' });
    expect(Speech.speak).toHaveBeenCalledWith(expect.stringMatching(/^Ana \(sim\) se ha quedado/), { language: 'es-ES' });

    const { listenToGroupRide } = jest.requireMock('../src/services/groupRides/live/groupLiveChannel');
    expect(listenToGroupRide).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();

    await act(async () => live.leave());
    expect(live.simulating).toBe(false);
    expect(live.active).toBe(false);
    jest.useRealTimers();
  });
});

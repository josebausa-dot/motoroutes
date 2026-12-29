import { Text } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as Speech from 'expo-speech';
import { clientMock, createFakeSupabase } from './helpers/accountMocks';
import { daysFromNow, groupRideRow, member } from './helpers/groupRideRows';
import { memoryStorage } from './helpers/memoryStorage';
import {
  alertTexts,
  applyPosition,
  companionLine,
  companionState,
  formatGap,
  gapTo,
} from '../src/services/groupRides/live/groupLiveMath';
import {
  GROUP_LIVE_SESSION_KEY,
  isInLiveWindow,
  loadGroupLiveSession,
  resetGroupLiveSessionForTests,
  startGroupLiveSession,
  setGroupLiveSessionPaused,
} from '../src/services/groupRides/live/groupLiveSession';
import {
  isPositionDue,
  resetPositionSenderForTests,
  shareRideLocations,
} from '../src/services/groupRides/live/positionSender';
import { measureRoute } from '../src/utils/routeGeometry';
import { refreshGroupRides, resetGroupRidesForTests } from '../src/hooks/useGroupRides';
import { useGroupRideLive } from '../src/screens/components/tracker/useGroupRideLive';
import { GroupCompanionsCard } from '../src/screens/components/tracker/GroupRideLiveUI';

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
// The channel: the test plays the server, sending positions to the handlers.
jest.mock('../src/services/groupRides/live/groupLiveChannel', () => ({
  listenToGroupRide: jest.fn((rideId, handlers) => {
    globalThis.__channel = handlers;
    handlers.onStatus('connected');
    return () => {
      globalThis.__channel = null;
    };
  }),
}));

let supabase;
const URL = 'https://abc.supabase.co';

beforeEach(() => {
  jest.clearAllMocks();
  memoryStorage.reset();
  resetGroupLiveSessionForTests();
  resetPositionSenderForTests();
  resetGroupRidesForTests();
  supabase = createFakeSupabase();
  clientMock.getSupabase.mockReturnValue(supabase);
  process.env.EXPO_PUBLIC_SUPABASE_URL = URL;
  process.env.EXPO_PUBLIC_SUPABASE_KEY = 'sb_publishable_test';
  globalThis.fetch = jest.fn(async () => ({ ok: true, status: 202 }));
});

/** A GPS fix: speed in km/h. */
const fix = (latitude, longitude, speedKmh, timestamp = Date.now(), heading = 0) => ({
  coords: { latitude, longitude, speed: speedKmh / 3.6, heading, accuracy: 5 },
  timestamp,
});

describe('distances and alerts', () => {
  const me = { coordinate: { latitude: 40, longitude: -4 }, heading: 0 };

  test('without a route: straight line, ahead when in front of where I am heading', () => {
    const north = gapTo(me, { latitude: 40.0027, longitude: -4 }, null, null);
    expect(north.direction).toBe('ahead');
    expect(Math.round(north.meters / 10) * 10).toBe(300);
    expect(gapTo(me, { latitude: 39.99, longitude: -4 }, null, null).direction).toBe('behind');
    expect(gapTo({ ...me, heading: null }, { latitude: 40.01, longitude: -4 }, null, null).direction).toBeNull();
  });

  test('on the route: measured along it, whatever my heading', () => {
    const line = Array.from({ length: 21 }, (_, index) => ({ latitude: 40 + index * 0.001, longitude: -4 }));
    const route = measureRoute(line);
    const gap = gapTo({ ...me, heading: 180 }, line[15], route, 5 * 111);
    expect(gap.direction).toBe('ahead');
    expect(gap.meters).toBeGreaterThan(1000);
  });

  test('texts: list lines, banner and what is said', () => {
    expect(formatGap(20)).toBe('junto a ti');
    expect(formatGap(310)).toBe('300 m');
    expect(formatGap(1240)).toBe('1,2 km');
    expect(companionLine('Carlos', { meters: 300, direction: 'ahead' }, 'ok')).toBe('Carlos · 300 m delante');
    expect(companionLine('Ana', { meters: 1200, direction: 'behind' }, 'stopped')).toBe('Ana · sin moverse · 1,2 km detrás');
    expect(companionLine('Luis', { meters: 1200, direction: 'behind' }, 'noSignal')).toBe('Luis · sin señal');
    expect(alertTexts('Ana', { meters: 1200, direction: 'behind' }, 'stopped').text).toBe('Ana se ha parado · 1,2 km detrás');
    expect(alertTexts('Ana', { meters: 2300, direction: 'behind' }, 'behind')).toEqual({
      text: 'Ana se ha quedado 2,3 km detrás',
      spoken: 'Ana se ha quedado 2,3 kilómetros detrás.',
    });
  });

  test('stopped over 3 min, more than 2 km behind, no position in 2 min', () => {
    const t0 = 1_000_000;
    const position = (s, t) => ({ u: 'user-2', lat: 40, lon: -4, s, h: null, t });
    let ana = applyPosition(undefined, position(0, t0), t0);
    ana = applyPosition(ana, position(2, t0 + 60_000), t0 + 60_000);
    ana = applyPosition(ana, position(0, t0 + 170_000), t0 + 170_000);
    expect(ana.stoppedSince).toBe(t0);
    const near = { meters: 500, direction: 'behind' };
    expect(companionState(ana, near, t0 + 61_000)).toBe('ok');
    expect(companionState(ana, near, t0 + 181_000)).toBe('stopped');
    expect(companionState(applyPosition(ana, position(40, t0 + 190_000), t0 + 190_000), near, t0 + 191_000)).toBe('ok');
    const moving = applyPosition(undefined, position(80, t0), t0);
    expect(companionState(moving, { meters: 2100, direction: 'behind' }, t0 + 1000)).toBe('behind');
    expect(companionState(moving, { meters: 2100, direction: 'ahead' }, t0 + 1000)).toBe('ok');
    expect(companionState(moving, near, t0 + 121_000)).toBe('noSignal');
  });
});

describe('sharing window and session', () => {
  test('from 2 h before to 12 h after the start', () => {
    const start = new Date(2026, 11, 13, 9, 30).getTime();
    const iso = new Date(start).toISOString();
    expect(isInLiveWindow(iso, start - 2 * 3600_000 - 1)).toBe(false);
    expect(isInLiveWindow(iso, start - 2 * 3600_000)).toBe(true);
    expect(isInLiveWindow(iso, start + 12 * 3600_000)).toBe(true);
    expect(isInLiveWindow(iso, start + 12 * 3600_000 + 1)).toBe(false);
  });

  test('the session is kept on the phone (for the background task) and dropped when it expires', async () => {
    const startsAt = new Date().toISOString();
    await startGroupLiveSession('ride-1', 'user-1', startsAt);
    expect(memoryStorage.json(GROUP_LIVE_SESSION_KEY)).toMatchObject({ rideId: 'ride-1', userId: 'user-1', paused: false });

    resetGroupLiveSessionForTests();
    expect(await loadGroupLiveSession()).toMatchObject({ rideId: 'ride-1' });
    expect(await loadGroupLiveSession(Date.now() + 13 * 3600_000)).toBeNull();
    expect(memoryStorage.values.has(GROUP_LIVE_SESSION_KEY)).toBe(false);
  });
});

describe('sending positions (REST Broadcast, private channel)', () => {
  test('every 15 s moving, every 60 s stopped', () => {
    expect(isPositionDue(1000, 80, null)).toBe(true);
    expect(isPositionDue(15_000, 80, 1000)).toBe(false);
    expect(isPositionDue(16_000, 80, 1000)).toBe(true);
    expect(isPositionDue(40_000, 2, 1000)).toBe(false);
    expect(isPositionDue(61_000, 0, 1000)).toBe(true);
  });

  test('nothing is sent without a session or while paused', async () => {
    await shareRideLocations([fix(40, -4, 80)]);
    expect(fetch).not.toHaveBeenCalled();
    supabase.setSession('user-1');
    await startGroupLiveSession('ride-1', 'user-1', new Date().toISOString());
    await setGroupLiveSessionPaused(true);
    await shareRideLocations([fix(40, -4, 80)]);
    expect(fetch).not.toHaveBeenCalled();
  });

  test("the newest fix goes to the ride's private channel with the rider's token, then waits 15 s", async () => {
    supabase.setSession('user-1');
    await startGroupLiveSession('ride-1', 'user-1', new Date().toISOString());
    const now = Date.now();
    await shareRideLocations([fix(39, -3, 50, now - 3000), fix(40.1234567, -4.7654321, 82.4, now, 91.6)], now);

    expect(fetch).toHaveBeenCalledWith(
      `${URL}/realtime/v1/api/broadcast/group-ride%3Aride-1/events/position?private=true`,
      expect.objectContaining({
        method: 'POST',
        headers: { apikey: 'sb_publishable_test', Authorization: 'Bearer token-user-1', 'Content-Type': 'application/json' },
      }),
    );
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ u: 'user-1', lat: 40.12346, lon: -4.76543, s: 82, h: 92, t: now });

    await shareRideLocations([fix(40, -4, 80, now + 10_000)], now + 10_000);
    expect(fetch).toHaveBeenCalledTimes(1);
    await shareRideLocations([fix(40, -4, 80, now + 15_000)], now + 15_000);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  test('refused by the server (removed, cancelled, out of the window): it stops sharing', async () => {
    supabase.setSession('user-1');
    await startGroupLiveSession('ride-1', 'user-1', new Date().toISOString());
    fetch.mockResolvedValueOnce({ ok: false, status: 403 });
    await shareRideLocations([fix(40, -4, 80)]);
    expect(await loadGroupLiveSession()).toBeNull();
  });

  test('12 hours after the start it stops by itself and tells the group', async () => {
    supabase.setSession('user-1');
    const startsAt = new Date(Date.now() - 12 * 3600_000 + 1000).toISOString();
    await startGroupLiveSession('ride-1', 'user-1', startsAt);
    await shareRideLocations([fix(40, -4, 80)], Date.now() + 2000);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0][0]).toContain('/events/leave?private=true');
    expect(memoryStorage.values.has(GROUP_LIVE_SESSION_KEY)).toBe(false);
  });
});

describe('Salida with the group', () => {
  let live;
  function Probe({ status, location }) {
    live = useGroupRideLive(status, location, undefined);
    return <Text>{live.alert?.text ?? 'sin avisos'}</Text>;
  }

  async function startSharing() {
    supabase.setSession('user-1');
    supabase.groupRideRows = [groupRideRow({
      starts_at: daysFromNow(0, new Date().getHours(), 0),
      group_ride_members: [
        member('user-1', 'José', 'going', '2026-12-08T09:00:00Z'),
        member('user-2', 'Ana', 'going', '2026-12-08T10:00:00Z'),
        member('user-3', 'Luis', 'not_going', '2026-12-08T11:00:00Z'),
      ],
    })];
    await act(() => refreshGroupRides());
    await startGroupLiveSession('ride-1', 'user-1', new Date().toISOString());
  }

  test('shows the companions who go, alerts and says them once; pausing stops sharing', async () => {
    await startSharing();
    const here = fix(40, -4, 60);
    const view = await render(<Probe status="recording" location={here} />);
    expect(live.sharing).toBe(true);
    expect(live.riders).toBe(2);

    await act(async () => {
      globalThis.__channel.onPosition({ u: 'user-2', lat: 39.97, lon: -4, s: 70, h: 0, t: Date.now() });
      // Luis said NO VOY: ignored even if something arrives.
      globalThis.__channel.onPosition({ u: 'user-3', lat: 40.001, lon: -4, s: 70, h: 0, t: Date.now() });
    });
    expect(live.companions.map((companion) => companion.line)).toEqual(['Ana · 3,3 km detrás']);
    expect(screen.getByText('Ana se ha quedado 3,3 km detrás')).toBeOnTheScreen();
    expect(Speech.speak).toHaveBeenCalledTimes(1);
    expect(Speech.speak).toHaveBeenCalledWith('Ana se ha quedado 3,3 kilómetros detrás.', { language: 'es-ES' });

    // A new position with the same alert does not repeat it.
    await act(async () => {
      globalThis.__channel.onPosition({ u: 'user-2', lat: 39.969, lon: -4, s: 70, h: 0, t: Date.now() });
    });
    expect(Speech.speak).toHaveBeenCalledTimes(1);

    fetch.mockClear();
    await view.rerender(<Probe status="paused" location={here} />);
    await act(async () => {});
    expect(live.sharing).toBe(false);
    expect(live.companions).toEqual([]);
    expect((await loadGroupLiveSession()).paused).toBe(true);
    expect(fetch.mock.calls.some(([url]) => url.includes('/events/leave'))).toBe(true);
  });

  test('voice alerts off: the banner shows but nothing is said', async () => {
    memoryStorage.values.set('@moto-routes/group-ride-voice', 'false');
    await startSharing();
    await render(<Probe status="recording" location={fix(40, -4, 60)} />);
    await act(async () => {
      globalThis.__channel.onPosition({ u: 'user-2', lat: 39.97, lon: -4, s: 70, h: 0, t: Date.now() });
    });
    expect(screen.getByText('Ana se ha quedado 3,3 km detrás')).toBeOnTheScreen();
    expect(Speech.speak).not.toHaveBeenCalled();
  });

  test('finishing the ride ends the group ride', async () => {
    await startSharing();
    const view = await render(<Probe status="recording" location={fix(40, -4, 60)} />);
    await view.rerender(<Probe status="idle" location={fix(40, -4, 0)} />);
    await act(async () => {});
    expect(await loadGroupLiveSession()).toBeNull();
    expect(live.active).toBe(false);
  });

  test('riding, nothing to touch; stopped, VER GRUPO and SALIR DEL GRUPO', async () => {
    const rows = [
      { userId: 'user-2', name: 'Ana', isMe: false, color: '#A78BFA', state: 'ok', rank: 1, percent: 42, toFirstMeters: 0, toLastMeters: 1200, detail: 'en cabeza' },
      { userId: 'user-1', name: 'Tú', isMe: true, color: null, state: 'ok', rank: 2, percent: 41, toFirstMeters: 1200, toLastMeters: 0, detail: 'a 1,2 km del 1.º' },
    ];
    const summary = { hasRoute: true, spanMeters: 1200, spreadMeters: null };
    const onLeave = jest.fn();
    const onViewGroup = jest.fn();
    const card = (speedKmh) => <GroupCompanionsCard rows={rows} riders={2} summary={summary} speedKmh={speedKmh} onViewGroup={onViewGroup} onLeave={onLeave} />;
    const view = await render(card(60));
    expect(screen.getByText('GRUPO · 2 MOTOS · 1,2 KM CABEZA–COLA')).toBeOnTheScreen();
    expect(screen.getByLabelText('Ana: 42 % de la ruta, en cabeza')).toBeOnTheScreen();
    expect(screen.getByLabelText('Tú: 41 % de la ruta, a 1,2 km del 1.º')).toBeOnTheScreen();
    expect(screen.getByText('En marcha solo se mira. Para reagrupar o salir, detente.')).toBeOnTheScreen();
    expect(screen.queryByText('SALIR DEL GRUPO')).not.toBeOnTheScreen();

    await view.rerender(card(3));
    await fireEvent.press(screen.getByText('SALIR DEL GRUPO'));
    expect(onLeave).toHaveBeenCalled();
    await fireEvent.press(screen.getByText('VER GRUPO'));
    expect(onViewGroup).toHaveBeenCalled();
  });
});

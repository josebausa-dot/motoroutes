import { clientMock, createFakeSupabase } from './helpers/accountMocks';
import { groupRideRow, member } from './helpers/groupRideRows';
import { memoryStorage } from './helpers/memoryStorage';
import { formatInviteCode, parseInviteCode, typingInviteCode } from '../src/services/groupRides/inviteCode';
import { appleMapsUrl, dateBadge, googleMapsUrl, meetingMapsUrl, shareMessage } from '../src/services/groupRides/groupRideText';
import { isGroupRide, parseGroupRideRow } from '../src/services/groupRides/groupRideGuards';
import { shareableRoute } from '../src/services/groupRides/groupRideRoute';
import { createGroupRide, joinGroupRide } from '../src/services/groupRides/groupRideService';
import { GROUP_RIDES_CACHE_KEY } from '../src/services/groupRides/groupRideCache';
import { getGroupRidesSnapshot, refreshGroupRides, resetGroupRides, resetGroupRidesForTests } from '../src/hooks/useGroupRides';

jest.mock('@react-native-async-storage/async-storage', () => require('./helpers/memoryStorage').asyncStorageMock);
jest.mock('expo-apple-authentication', () => require('./helpers/accountMocks').appleMock);
jest.mock('expo-crypto', () => require('./helpers/accountMocks').cryptoMock);
jest.mock('../src/services/supabase/supabaseClient', () => require('./helpers/accountMocks').clientMock);

let supabase;

beforeEach(() => {
  jest.clearAllMocks();
  memoryStorage.reset();
  resetGroupRidesForTests();
  supabase = createFakeSupabase();
  clientMock.getSupabase.mockReturnValue(supabase);
});

describe('invite code', () => {
  test('six easy characters, shown and typed as K7M-42Q', () => {
    expect(formatInviteCode('K7M42Q')).toBe('K7M-42Q');
    expect(parseInviteCode(' k7m-42q ')).toBe('K7M42Q');
    expect(parseInviteCode('K7M 42Q')).toBe('K7M42Q');
    // O, 0, 1, I, L, 5, S, 8, B and Z are never in a code.
    expect(parseInviteCode('K7M42O')).toBeNull();
    expect(parseInviteCode('K7M4')).toBeNull();
    expect(typingInviteCode('k7m4')).toBe('K7M-4');
    expect(typingInviteCode('k7m-42qxyz')).toBe('K7M-42Q');
  });
});

describe('what the server sends', () => {
  test('a valid row: the creator first, km from text, names from the profiles', () => {
    const ride = parseGroupRideRow(groupRideRow());
    expect(ride).toMatchObject({
      id: 'ride-1',
      creatorId: 'user-1',
      meeting: { name: 'Gasolinera Repsol, Collado Villalba', coordinate: { latitude: 40.63, longitude: -4.01 } },
      route: { distanceKm: 128, style: 'curvy' },
      inviteCode: 'K7M42Q',
      cancelledAt: null,
    });
    expect(ride.route.line).toHaveLength(3);
    expect(ride.members).toEqual([
      { userId: 'user-1', displayName: 'José', response: 'going' },
      { userId: 'user-2', displayName: 'Carlos', response: 'going' },
    ]);
    expect(isGroupRide(ride)).toBe(true);
  });

  test('bad data is left out: a broken route, a wrong code, a member without a name gets "Motero"', () => {
    expect(parseGroupRideRow(groupRideRow({ route_line: [[95, 0], [40, -4]] }))).toBeNull();
    expect(parseGroupRideRow(groupRideRow({ invite_code: 'K7M-42Q' }))).toBeNull();
    expect(parseGroupRideRow(groupRideRow({ meeting_latitude: 'x' }))).toBeNull();
    const ride = parseGroupRideRow(groupRideRow({
      route_line: null,
      route_km: null,
      group_ride_members: [{ user_id: 'user-1', response: 'going', profiles: null }, { user_id: 'user-3', response: 'removed' }],
    }));
    expect(ride.route).toBeNull();
    expect(ride.members).toEqual([{ userId: 'user-1', displayName: 'Motero', response: 'going' }]);
  });
});

describe('texts', () => {
  const ride = parseGroupRideRow(groupRideRow({ starts_at: new Date(2026, 11, 13, 9, 30).toISOString() }));

  test('the WhatsApp text has the name, day, time, meeting point and code', () => {
    const text = shareMessage(ride, new Date(2026, 11, 8));
    expect(text).toContain('Ruta de los puertos');
    expect(text).toContain('domingo 13 de diciembre, a las 09:30');
    expect(text).toContain('Encuentro: Gasolinera Repsol, Collado Villalba');
    expect(text).toContain('Curvas · 128 km');
    expect(text).toContain('K7M-42Q');
    // The meeting point as a Google Maps link: it opens on iPhone and on Android.
    expect(text).toContain('📍 Encuentro: Gasolinera Repsol, Collado Villalba\nhttps://www.google.com/maps/search/?api=1&query=40.63%2C-4.01');
  });

  test('the card badge, and "Abrir en Mapas": Apple Maps on iPhone, Google Maps on Android', () => {
    expect(dateBadge(ride.startsAt)).toEqual({ weekday: 'DOM', day: '13', month: 'DIC' });
    expect(appleMapsUrl(ride)).toBe('https://maps.apple.com/?ll=40.63,-4.01&q=Gasolinera%20Repsol%2C%20Collado%20Villalba');
    expect(meetingMapsUrl(ride, 'ios')).toBe(appleMapsUrl(ride));
    expect(meetingMapsUrl(ride, 'android')).toBe(googleMapsUrl(ride));
  });
});

test('a shared route keeps at most 200 points, its km and style, and nothing else', () => {
  const routeCoordinates = Array.from({ length: 3000 }, (_, index) => ({
    latitude: 40 + index * 0.0005,
    longitude: -4 + Math.sin(index / 20) * 0.01,
  }));
  const shared = shareableRoute({
    id: 'route-1', name: 'Puertos', waypoints: [routeCoordinates[0], routeCoordinates[2999]], routeCoordinates,
    distanceKm: 128.4, estimatedMinutes: 150, routeStyle: 'curvy', createdAt: '2026-12-01T10:00:00Z',
  });
  expect(shared.line.length).toBeLessThanOrEqual(200);
  expect(shared.line[0]).toEqual(routeCoordinates[0]);
  expect(shared.line[shared.line.length - 1]).toEqual(routeCoordinates[2999]);
  expect(shared).toEqual({ line: expect.any(Array), distanceKm: 128.4, style: 'curvy' });
});

describe('server functions', () => {
  test('create sends the line as [lat, lon] pairs with 5 decimals and returns the id', async () => {
    supabase.rpc.mockResolvedValueOnce({ data: 'ride-9', error: null });
    const startsAt = new Date(2026, 11, 14, 9, 30);
    const id = await createGroupRide({
      name: '  Ruta de los puertos ',
      startsAt,
      meeting: { name: 'Repsol', coordinate: { latitude: 40.6312345, longitude: -4.0098765 } },
      route: { line: [{ latitude: 40.1234567, longitude: -4.1 }, { latitude: 40.2, longitude: -4.2 }], distanceKm: 128.44, style: 'curvy' },
    });
    expect(id).toBe('ride-9');
    expect(supabase.rpc).toHaveBeenCalledWith('create_group_ride', {
      ride_name: 'Ruta de los puertos',
      starts: startsAt.toISOString(),
      meeting: 'Repsol',
      latitude: 40.63123,
      longitude: -4.00988,
      line: [[40.12346, -4.1], [40.2, -4.2]],
      km: 128.4,
      style: 'curvy',
    });
  });

  test('server errors come back in Spanish', async () => {
    supabase.rpc.mockResolvedValueOnce({ data: null, error: { message: 'too_many_created', code: 'P0001' } });
    await expect(createGroupRide({
      name: 'X', startsAt: new Date(), meeting: { name: 'Y', coordinate: { latitude: 1, longitude: 1 } }, route: null,
    })).rejects.toThrow('Ya tienes 5 quedadas próximas creadas');
  });

  test('joining: a code that cannot be one never reaches the server; an unknown one says so', async () => {
    await expect(joinGroupRide('ABC')).rejects.toThrow('6 letras y números');
    expect(supabase.rpc).not.toHaveBeenCalled();

    supabase.rpc.mockResolvedValueOnce({ data: null, error: null });
    await expect(joinGroupRide('k7m-42q')).rejects.toThrow('no corresponde a ninguna quedada');
    expect(supabase.rpc).toHaveBeenCalledWith('join_group_ride', { code: 'K7M42Q' });

    supabase.rpc.mockResolvedValueOnce({ data: null, error: { message: 'ride_full' } });
    await expect(joinGroupRide('K7M42Q')).rejects.toThrow('30 motos');
  });
});

describe('the list and its copy on the phone', () => {
  test('loaded lists are saved; without connection the saved one shows, with when it was saved', async () => {
    supabase.setSession('user-1');
    supabase.groupRideRows = [groupRideRow()];
    await refreshGroupRides();
    expect(getGroupRidesSnapshot()).toMatchObject({ userId: 'user-1', offlineSince: null, error: null });
    expect(memoryStorage.json(GROUP_RIDES_CACHE_KEY)).toMatchObject({ userId: 'user-1', rides: [{ id: 'ride-1' }] });

    resetGroupRidesForTests();
    supabase.groupRidesError = { message: 'Network request failed' };
    await refreshGroupRides();
    const state = getGroupRidesSnapshot();
    expect(state.rides.map((ride) => ride.id)).toEqual(['ride-1']);
    expect(state.offlineSince).toEqual(expect.any(String));
  });

  test("another rider's copy is never shown, and signing out deletes it", async () => {
    supabase.setSession('user-1');
    supabase.groupRideRows = [groupRideRow({ group_ride_members: [member('user-1', 'José', 'going', '2026-12-08T09:00:00Z')] })];
    await refreshGroupRides();

    resetGroupRidesForTests();
    supabase.setSession('user-2');
    supabase.groupRidesError = { message: 'Network request failed' };
    await refreshGroupRides();
    expect(getGroupRidesSnapshot().rides).toEqual([]);

    await resetGroupRides();
    expect(memoryStorage.values.has(GROUP_RIDES_CACHE_KEY)).toBe(false);
    expect(getGroupRidesSnapshot().userId).toBeNull();
  });
});

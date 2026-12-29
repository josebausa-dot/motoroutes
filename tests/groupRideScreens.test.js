import { Alert, Linking, Share } from 'react-native';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { clientMock, createFakeSupabase } from './helpers/accountMocks';
import { daysFromNow, groupRideRow, member } from './helpers/groupRideRows';
import { memoryStorage } from './helpers/memoryStorage';
import { resetAccountForTests } from '../src/hooks/useAccount';
import { getGroupRidesSnapshot, refreshGroupRides, resetGroupRidesForTests } from '../src/hooks/useGroupRides';
import { getActivePlannedRoute, setActivePlannedRoute } from '../src/hooks/useActivePlannedRoute';
import { setContinuousRideUpdates } from '../src/services/backgroundLocation';
import { loadGroupLiveSession, readVoiceAlerts, resetGroupLiveSessionForTests, startGroupLiveSession } from '../src/services/groupRides/live/groupLiveSession';
import GroupRidesScreen from '../src/screens/GroupRidesScreen';
import GroupRideDetailScreen from '../src/screens/GroupRideDetailScreen';
import GroupRideFormScreen from '../src/screens/GroupRideFormScreen';
import JoinGroupRideScreen from '../src/screens/JoinGroupRideScreen';
import { getGroupRideReminders, setGroupRideReminder } from '../src/services/notifications/groupRideReminderStorage';

jest.mock('@react-navigation/native', () => ({
  useFocusEffect: (effect) => require('react').useEffect(effect, [effect]),
}));
jest.mock('@react-native-async-storage/async-storage', () => require('./helpers/memoryStorage').asyncStorageMock);
jest.mock('react-native-maps', () => require('./helpers/mapsMock'));
jest.mock('@react-native-community/datetimepicker', () => ({
  __esModule: true,
  default: (props) => require('react').createElement(require('react-native').View, { testID: props.testID }),
}));
jest.mock('expo-apple-authentication', () => require('./helpers/accountMocks').appleMock);
jest.mock('expo-crypto', () => require('./helpers/accountMocks').cryptoMock);
jest.mock('../src/services/supabase/supabaseClient', () => require('./helpers/accountMocks').clientMock);
jest.mock('../src/services/backgroundLocation', () => ({ setContinuousRideUpdates: jest.fn() }));

let supabase;
const navigation = { navigate: jest.fn(), goBack: jest.fn(), popTo: jest.fn(), setParams: jest.fn() };

beforeEach(() => {
  jest.clearAllMocks();
  memoryStorage.reset();
  resetAccountForTests();
  resetGroupRidesForTests();
  resetGroupLiveSessionForTests();
  setActivePlannedRoute(null);
  supabase = createFakeSupabase();
  clientMock.getSupabase.mockReturnValue(supabase);
  supabase.profiles.set('user-1', { id: 'user-1', display_name: 'José' });
  supabase.profiles.set('user-2', { id: 'user-2', display_name: 'Carlos' });
  jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });
  jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
});

afterEach(() => jest.restoreAllMocks());

/** Signed in as `userId`, with the server's rows loaded into the shared list. */
async function signedInAs(userId, rows) {
  supabase.setSession(userId);
  supabase.groupRideRows = rows;
  await act(() => refreshGroupRides());
}

/** The HUD confirmation is open with this title; its button with this label, pressed. */
async function confirmHud(title, label) {
  expect(screen.getByText(title)).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: label }));
}

const hoursAgo = (hours) => new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();

describe('Quedadas list', () => {
  test('a ride joined with a code but not answered: "Te ha invitado…" and VOY / NO VOY', async () => {
    supabase.setSession('user-2');
    supabase.groupRideRows = [groupRideRow({
      group_ride_members: [member('user-1', 'José', 'going', '2026-12-08T09:00:00Z'), member('user-2', 'Carlos', 'pending', '2026-12-08T10:00:00Z')],
    })];
    supabase.rpc.mockResolvedValue({ data: null, error: null });
    await render(<GroupRidesScreen navigation={navigation} />);

    expect(await screen.findByText('PRÓXIMAS')).toBeOnTheScreen();
    expect(screen.getByText('Te ha invitado José · 1 va')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('VOY'));
    expect(supabase.rpc).toHaveBeenCalledWith('respond_group_ride', { ride: 'ride-1', answer: 'going' });

    await fireEvent.press(screen.getByText('+ NUEVA'));
    expect(navigation.navigate).toHaveBeenCalledWith('GroupRideForm');
    await fireEvent.press(screen.getByText('UNIRSE CON CÓDIGO'));
    expect(navigation.navigate).toHaveBeenCalledWith('JoinGroupRide');
  });

  test('a cancelled ride leaves PRÓXIMAS: under PASADAS (folded), greyed, CANCELADA and no VOY / NO VOY', async () => {
    supabase.setSession('user-2');
    supabase.groupRideRows = [
      groupRideRow({
        cancelled_at: new Date().toISOString(),
        group_ride_members: [member('user-1', 'José', 'going', '2026-12-08T09:00:00Z'), member('user-2', 'Carlos', 'pending', '2026-12-08T10:00:00Z')],
      }),
      groupRideRow({ id: 'ride-2', name: 'Vuelta al embalse', invite_code: 'ACDEFG' }),
    ];
    await render(<GroupRidesScreen navigation={navigation} />);

    expect(await screen.findByText('PASADAS · 1')).toBeOnTheScreen();
    // Folded: only the header until it is opened.
    expect(screen.queryByText('Ruta de los puertos')).not.toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Pasadas, 1' }));
    const cancelled = screen.getByLabelText(/^Ruta de los puertos, cancelada\./);
    expect(within(cancelled).getByText('CANCELADA')).toBeOnTheScreen();
    expect(screen.queryByText('NO VOY')).not.toBeOnTheScreen();
    expect(screen.queryByText(/Te ha invitado/)).not.toBeOnTheScreen();
    // PRÓXIMAS keeps only the other ride, above PASADAS.
    const texts = screen.getAllByText(/^(PRÓXIMAS|PASADAS · 1|Ruta de los puertos|Vuelta al embalse)$/).map((node) => node.props.children);
    expect(texts.map((text) => (Array.isArray(text) ? text.join('') : text))).toEqual(['PRÓXIMAS', 'Vuelta al embalse', 'PASADAS · 1', 'Ruta de los puertos']);

    await fireEvent.press(cancelled);
    expect(navigation.navigate).toHaveBeenCalledWith('GroupRideDetail', { rideId: 'ride-1' });
  });

  test('after cancelling, a short "Quedada cancelada" notice that goes away', async () => {
    supabase.setSession('user-1');
    await render(<GroupRidesScreen navigation={navigation} route={{ params: { notice: 'cancelled' } }} />);
    expect(screen.getByText('Quedada cancelada')).toBeOnTheScreen();
    await waitFor(() => expect(navigation.setParams).toHaveBeenCalledWith({ notice: undefined }), { timeout: 4500 });
  });

  test('4 hours after the start a ride goes to PASADAS; before that it stays in PRÓXIMAS', async () => {
    supabase.setSession('user-1');
    supabase.groupRideRows = [
      groupRideRow({ starts_at: hoursAgo(5), name: 'Sierra de Madrid' }),
      groupRideRow({ id: 'ride-2', starts_at: hoursAgo(3), name: 'Vuelta al embalse', invite_code: 'ACDEFG' }),
    ];
    await render(<GroupRidesScreen navigation={navigation} />);
    expect(await screen.findByText('PASADAS · 1')).toBeOnTheScreen();
    expect(screen.getByText('Vuelta al embalse')).toBeOnTheScreen();
    expect(screen.queryByText('Sierra de Madrid')).not.toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Pasadas, 1' }));
    expect(screen.getByText('Sierra de Madrid')).toBeOnTheScreen();
  });

  test('without upcoming rides, how to start', async () => {
    supabase.setSession('user-1');
    const past = new Date();
    past.setDate(past.getDate() - 9);
    supabase.groupRideRows = [groupRideRow({ starts_at: past.toISOString(), name: 'Sierra de Madrid' })];
    await render(<GroupRidesScreen navigation={navigation} />);
    expect(await screen.findByText('PASADAS · 1')).toBeOnTheScreen();
    expect(screen.getByText('No tienes quedadas próximas')).toBeOnTheScreen();
  });

  test('the bin of a past ride: the creator deletes it for everyone, after confirming', async () => {
    supabase.setSession('user-1');
    supabase.groupRideRows = [groupRideRow({ starts_at: hoursAgo(6) })];
    await render(<GroupRidesScreen navigation={navigation} />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Pasadas, 1' }));

    await fireEvent.press(screen.getByRole('button', { name: 'Borrar: Ruta de los puertos' }));
    expect(screen.getByText(/se borrará para todos los del grupo/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'CANCELAR' }));
    expect(supabase.rpc).not.toHaveBeenCalledWith('delete_group_ride', expect.anything());

    await fireEvent.press(screen.getByRole('button', { name: 'Borrar: Ruta de los puertos' }));
    await confirmHud('¿Borrar la quedada?', 'BORRAR');
    expect(supabase.rpc).toHaveBeenCalledWith('delete_group_ride', { ride: 'ride-1' });
  });

  test('the bin of a past ride: anyone else takes it off their list (and its reminder goes)', async () => {
    await setGroupRideReminder('ride-1', true);
    supabase.setSession('user-2');
    supabase.groupRideRows = [groupRideRow({ starts_at: hoursAgo(6) })];
    await render(<GroupRidesScreen navigation={navigation} />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Pasadas, 1' }));

    await fireEvent.press(screen.getByRole('button', { name: 'Quitar de mi lista: Ruta de los puertos' }));
    await confirmHud('¿Quitarla de tu lista?', 'QUITAR');
    expect(supabase.rpc).toHaveBeenCalledWith('leave_group_ride', { ride: 'ride-1' });
    expect(supabase.rpc).not.toHaveBeenCalledWith('delete_group_ride', expect.anything());
    expect(await getGroupRideReminders()).toEqual([]);
  });

  test('deleting the ride whose group ride is on ends that session on the phone', async () => {
    await startGroupLiveSession('ride-1', 'user-1', hoursAgo(6));
    supabase.setSession('user-1');
    supabase.groupRideRows = [groupRideRow({ starts_at: hoursAgo(6) })];
    await render(<GroupRidesScreen navigation={navigation} />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Pasadas, 1' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Borrar: Ruta de los puertos' }));
    await confirmHud('¿Borrar la quedada?', 'BORRAR');
    await waitFor(async () => expect(await loadGroupLiveSession()).toBeNull());
  });

  test('the server refuses to delete a ride that has not passed: the message says why', async () => {
    supabase.setSession('user-1');
    supabase.groupRideRows = [groupRideRow({ starts_at: hoursAgo(6) })];
    supabase.rpc.mockImplementation(async (name) => (name === 'delete_group_ride'
      ? { data: null, error: { message: 'not_past' } }
      : { data: null, error: null }));
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await render(<GroupRidesScreen navigation={navigation} />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Pasadas, 1' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Borrar: Ruta de los puertos' }));
    await confirmHud('¿Borrar la quedada?', 'BORRAR');
    expect(await screen.findByText(/Solo se puede borrar una quedada cancelada o que ya ha pasado/)).toBeOnTheScreen();
  });
});

describe('Group ride detail', () => {
  const props = { navigation, route: { params: { rideId: 'ride-1' } } };

  test('the creator shares it, opens Apple Maps, removes someone and cancels it', async () => {
    await signedInAs('user-1', [groupRideRow()]);
    await render(<GroupRideDetailScreen {...props} />);

    expect(screen.getByText('QUIÉN VA · 2')).toBeOnTheScreen();
    expect(screen.getByText('K7M-42Q')).toBeOnTheScreen();
    expect(screen.getByTestId('meeting-marker')).toBeOnTheScreen();

    await fireEvent.press(screen.getByText('COMPARTIR POR WHATSAPP'));
    expect(Share.share).toHaveBeenCalledWith({ message: expect.stringContaining('K7M-42Q') });
    await fireEvent.press(screen.getByText('Abrir en Mapas'));
    expect(Linking.openURL).toHaveBeenCalledWith(expect.stringContaining('https://maps.apple.com/?ll=40.63,-4.01'));

    await fireEvent.press(screen.getByLabelText('Carlos, va'));
    await confirmHud('¿Quitar a Carlos?', 'QUITAR');
    expect(supabase.rpc).toHaveBeenCalledWith('remove_group_ride_member', { ride: 'ride-1', member: 'user-2' });

    expect(screen.queryByText('Salirme de la quedada')).not.toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Cancelar quedada'));
    await confirmHud('¿Cancelar la quedada?', 'CANCELAR QUEDADA');
    expect(supabase.rpc).toHaveBeenCalledWith('cancel_group_ride', { ride: 'ride-1' });
    // Back to the list, with the notice.
    expect(navigation.popTo).toHaveBeenCalledWith('GroupRidesHome', { notice: 'cancelled' });

    await fireEvent.press(screen.getByText('Editar quedada'));
    expect(navigation.navigate).toHaveBeenCalledWith('GroupRideForm', { rideId: 'ride-1' });
  });

  test('a member answers and can leave, but cannot edit, cancel or remove anyone', async () => {
    await signedInAs('user-2', [groupRideRow()]);
    await render(<GroupRideDetailScreen {...props} />);

    expect(screen.queryByText('Editar quedada')).not.toBeOnTheScreen();
    expect(screen.queryByText('Cancelar quedada')).not.toBeOnTheScreen();
    expect(screen.queryByLabelText('José, creó la quedada, va')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'José, creó la quedada, va' })).not.toBeOnTheScreen();

    await fireEvent.press(screen.getByText('NO VOY'));
    expect(supabase.rpc).toHaveBeenCalledWith('respond_group_ride', { ride: 'ride-1', answer: 'not_going' });

    await fireEvent.press(screen.getByText('Salirme de la quedada'));
    await confirmHud('¿Salirte de la quedada?', 'SALIRME');
    expect(supabase.rpc).toHaveBeenCalledWith('leave_group_ride', { ride: 'ride-1' });
    expect(navigation.goBack).toHaveBeenCalled();
  });

  test('a cancelled or past ride: the creator deletes it, anyone else takes it off their list', async () => {
    for (const row of [groupRideRow({ cancelled_at: new Date().toISOString() }), groupRideRow({ starts_at: hoursAgo(5) })]) {
      for (const [userId, button, title, label, call] of [
        ['user-2', 'Quitar de mi lista', '¿Quitarla de tu lista?', 'QUITAR', 'leave_group_ride'],
        ['user-1', 'Borrar quedada', '¿Borrar la quedada?', 'BORRAR', 'delete_group_ride'],
      ]) {
        navigation.goBack.mockClear();
        supabase.rpc.mockClear();
        await signedInAs(userId, [row]);
        const view = await render(<GroupRideDetailScreen {...props} />);

        expect(screen.queryByText('VOY')).not.toBeOnTheScreen();
        expect(screen.queryByText('COMPARTIR POR WHATSAPP')).not.toBeOnTheScreen();
        expect(screen.queryByText('Salirme de la quedada')).not.toBeOnTheScreen();
        expect(screen.queryByText('Cancelar quedada')).not.toBeOnTheScreen();
        expect(screen.queryByText('Editar quedada')).not.toBeOnTheScreen();

        await fireEvent.press(screen.getByText(button));
        await confirmHud(title, label);
        expect(supabase.rpc).toHaveBeenCalledWith(call, { ride: 'ride-1' });
        expect(navigation.goBack).toHaveBeenCalled();
        await view.unmount();
      }
    }
  });

  test('the day of the ride, those who go start the group ride after agreeing to share', async () => {
    const today = groupRideRow({ starts_at: daysFromNow(0, new Date().getHours(), 0) });
    await signedInAs('user-2', [today]);
    await render(<GroupRideDetailScreen {...props} />);

    await fireEvent.press(screen.getByText('EMPEZAR SALIDA EN GRUPO'));
    expect(screen.getByText('Compartir tu ubicación')).toBeOnTheScreen();
    expect(screen.getByText(/la otra persona que va a esta quedada verán en su mapa dónde estás/)).toBeOnTheScreen();
    expect(screen.getByText(/no se guarda en el servidor/)).toBeOnTheScreen();
    expect(await loadGroupLiveSession()).toBeNull();

    await fireEvent(screen.getByLabelText('Avisos por voz'), 'valueChange', false);
    await fireEvent.press(screen.getByText('COMPARTIR Y EMPEZAR'));
    expect(await loadGroupLiveSession()).toMatchObject({ rideId: 'ride-1', userId: 'user-2', paused: false });
    expect(await readVoiceAlerts()).toBe(false);
    expect(setContinuousRideUpdates).toHaveBeenCalledWith(true);
    expect(getActivePlannedRoute()).toMatchObject({ name: 'Ruta de los puertos' });
    expect(navigation.navigate).toHaveBeenCalledWith('Salida', { screen: 'TrackerHome', params: { groupRideId: 'ride-1' } });

    // Back in the detail while sharing: it only goes back to Salida.
    expect(screen.getByText('VOLVER A LA SALIDA EN GRUPO')).toBeOnTheScreen();
  });

  test('no group ride button before the day, for those who do not go, or after cancelling the consent', async () => {
    await signedInAs('user-2', [groupRideRow()]);
    const view = await render(<GroupRideDetailScreen {...props} />);
    expect(screen.queryByText('EMPEZAR SALIDA EN GRUPO')).not.toBeOnTheScreen();
    await view.unmount();

    const today = daysFromNow(0, new Date().getHours(), 0);
    await signedInAs('user-2', [groupRideRow({
      starts_at: today,
      group_ride_members: [member('user-1', 'José', 'going', '2026-12-08T09:00:00Z'), member('user-2', 'Carlos', 'not_going', '2026-12-08T10:00:00Z')],
    })]);
    const notGoing = await render(<GroupRideDetailScreen {...props} />);
    expect(screen.queryByText('EMPEZAR SALIDA EN GRUPO')).not.toBeOnTheScreen();
    await notGoing.unmount();

    await signedInAs('user-1', [groupRideRow({ starts_at: today })]);
    await render(<GroupRideDetailScreen {...props} />);
    await fireEvent.press(screen.getByText('EMPEZAR SALIDA EN GRUPO'));
    await fireEvent.press(screen.getByText('Cancelar'));
    expect(await loadGroupLiveSession()).toBeNull();
    expect(navigation.navigate).not.toHaveBeenCalledWith('Salida', expect.anything());
  });

  test('if VOY fails on the server, it says why: an alert and a message next to the buttons', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    await signedInAs('user-2', [groupRideRow({
      group_ride_members: [member('user-1', 'José', 'going', '2026-12-08T09:00:00Z'), member('user-2', 'Carlos', 'pending', '2026-12-08T10:00:00Z')],
    })]);
    await render(<GroupRideDetailScreen {...props} />);
    supabase.rpc.mockResolvedValueOnce({ data: null, error: { code: 'PGRST202', message: 'Could not find the function' } });

    await fireEvent.press(screen.getByText('VOY'));
    const message = 'No se pudo conectar. Comprueba tu conexión y vuelve a intentarlo.';
    expect(alert).toHaveBeenCalledWith('No se ha podido hacer', message);
    expect(screen.getByText(message)).toBeOnTheScreen();
    // In development the terminal shows what the server said.
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('[quedadas]'), expect.stringContaining('PGRST202'));
  });

  test('if the ride cannot be reloaded, the detail says it may be out of date', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    await signedInAs('user-2', [groupRideRow()]);
    supabase.groupRidesError = { message: 'Network request failed' };
    await render(<GroupRideDetailScreen {...props} />);
    expect(await screen.findByText(/No se ha podido actualizar/)).toBeOnTheScreen();
    expect(screen.getByText('Ruta de los puertos')).toBeOnTheScreen();
  });

  test('a reload already under way when VOY is saved does not leave the old answer on screen', async () => {
    const pending = groupRideRow({
      group_ride_members: [member('user-1', 'José', 'going', '2026-12-08T09:00:00Z'), member('user-2', 'Carlos', 'pending', '2026-12-08T10:00:00Z')],
    });
    await signedInAs('user-2', [pending]);
    // A slow load (from before the change) that will answer with the old rows.
    let answerOld;
    const realFrom = supabase.from.getMockImplementation();
    supabase.from.mockImplementationOnce((name) => ({
      select: () => ({ order: () => new Promise((resolve) => { answerOld = () => resolve({ data: [pending], error: null }); }) }),
      name,
    }));
    const slow = refreshGroupRides();
    await act(async () => {});
    supabase.from.mockImplementation(realFrom);
    supabase.groupRideRows = [groupRideRow()];
    const afterChange = refreshGroupRides();
    await act(async () => {
      answerOld();
      await slow;
      await afterChange;
    });
    const ride = getGroupRidesSnapshot().rides[0];
    expect(ride.members.find((item) => item.userId === 'user-2').response).toBe('going');
  });

  test('a ride that is no longer there says so', async () => {
    await signedInAs('user-2', []);
    await render(<GroupRideDetailScreen {...props} />);
    expect(screen.getByText(/ya no está disponible/)).toBeOnTheScreen();
  });
});

describe('Joining with a code', () => {
  test('the code is tidied while typing; joining opens the ride', async () => {
    supabase.setSession('user-2');
    supabase.rpc.mockResolvedValueOnce({ data: 'ride-1', error: null });
    await render(<JoinGroupRideScreen navigation={navigation} />);

    expect(screen.getByText('UNIRME')).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText('Código de la quedada'), 'k7m42q');
    expect(screen.getByLabelText('Código de la quedada').props.value).toBe('K7M-42Q');
    await fireEvent.press(screen.getByText('UNIRME'));

    expect(supabase.rpc).toHaveBeenCalledWith('join_group_ride', { code: 'K7M42Q' });
    expect(navigation.navigate).toHaveBeenCalledWith('GroupRideDetail', { rideId: 'ride-1' });
  });

  test('on Android the code stays as typed (no rewriting while the keyboard composes) and still joins', async () => {
    jest.replaceProperty(require('react-native').Platform, 'OS', 'android');
    supabase.setSession('user-2');
    supabase.rpc.mockResolvedValueOnce({ data: 'ride-1', error: null });
    await render(<JoinGroupRideScreen navigation={navigation} />);
    const field = screen.getByLabelText('Código de la quedada');
    expect(field.props.keyboardType).toBe('visible-password');
    expect(field.props.autoCapitalize).toBe('characters');
    await fireEvent.changeText(field, 'k7m 42q');
    expect(screen.getByLabelText('Código de la quedada').props.value).toBe('k7m 42q');
    await fireEvent.press(screen.getByText('UNIRME'));
    expect(supabase.rpc).toHaveBeenCalledWith('join_group_ride', { code: 'K7M42Q' });
  });

  test('a wrong code says so and stays', async () => {
    supabase.setSession('user-2');
    supabase.rpc.mockResolvedValueOnce({ data: null, error: null });
    await render(<JoinGroupRideScreen navigation={navigation} />);
    await fireEvent.changeText(screen.getByLabelText('Código de la quedada'), 'K7M42Q');
    await fireEvent.press(screen.getByText('UNIRME'));
    expect(await screen.findByText(/no corresponde a ninguna quedada/)).toBeOnTheScreen();
    expect(navigation.navigate).not.toHaveBeenCalled();
  });
});

describe('New group ride', () => {
  test('waits for a name and a meeting point; creates it with the chosen route, opens it and shares it', async () => {
    const routeCoordinates = [{ latitude: 40.6, longitude: -4 }, { latitude: 40.7, longitude: -4.1 }];
    memoryStorage.values.set('@moto-routes/planned-routes', JSON.stringify([{
      id: 'route-1', name: 'Puertos', waypoints: routeCoordinates, routeCoordinates,
      distanceKm: 128, estimatedMinutes: 150, routeStyle: 'curvy', createdAt: '2026-12-01T10:00:00.000Z',
    }]));
    await signedInAs('user-1', []);
    supabase.rpc.mockImplementation(async (name) => {
      if (name !== 'create_group_ride') return { data: null, error: null };
      supabase.groupRideRows = [groupRideRow({ id: 'ride-9' })];
      return { data: 'ride-9', error: null };
    });

    const view = await render(<GroupRideFormScreen navigation={navigation} route={{ params: undefined }} />);
    expect(screen.getByText('CREAR Y COMPARTIR')).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText('Nombre de la quedada'), 'Ruta de los puertos');
    expect(screen.getByText('CREAR Y COMPARTIR')).toBeDisabled();

    await fireEvent.press(screen.getByLabelText('Punto de encuentro: sin elegir'));
    expect(navigation.navigate).toHaveBeenCalledWith('MeetingPointPicker', undefined);
    // The pickers come back through the params.
    await view.rerender(<GroupRideFormScreen navigation={navigation} route={{ params: {
      pickedMeeting: { latitude: 40.63, longitude: -4.01, name: 'Repsol Villalba' },
      pickedRouteId: 'route-1',
    } }} />);
    expect(await screen.findByText('Puertos · 128 km')).toBeOnTheScreen();
    expect(screen.getByText('Repsol Villalba')).toBeOnTheScreen();

    await fireEvent.press(screen.getByText('CREAR Y COMPARTIR'));
    expect(supabase.rpc).toHaveBeenCalledWith('create_group_ride', expect.objectContaining({
      ride_name: 'Ruta de los puertos',
      meeting: 'Repsol Villalba',
      latitude: 40.63,
      longitude: -4.01,
      line: [[40.6, -4], [40.7, -4.1]],
      km: 128,
      style: 'curvy',
    }));
    expect(navigation.navigate).toHaveBeenCalledWith('GroupRideDetail', { rideId: 'ride-9' });
    expect(Share.share).toHaveBeenCalledWith({ message: expect.stringContaining('K7M-42Q') });
  });

  test('editing keeps the ride data and saves with update_group_ride', async () => {
    await signedInAs('user-1', [groupRideRow()]);
    supabase.rpc.mockResolvedValue({ data: null, error: null });
    await render(<GroupRideFormScreen navigation={navigation} route={{ params: { rideId: 'ride-1' } }} />);

    expect(screen.getByText('Editar quedada')).toBeOnTheScreen();
    expect(screen.getByLabelText('Nombre de la quedada').props.value).toBe('Ruta de los puertos');
    await fireEvent.changeText(screen.getByLabelText('Nombre de la quedada'), 'Puertos de Madrid');
    await fireEvent.press(screen.getByText('GUARDAR CAMBIOS'));
    expect(supabase.rpc).toHaveBeenCalledWith('update_group_ride', expect.objectContaining({
      ride: 'ride-1', ride_name: 'Puertos de Madrid', meeting: 'Gasolinera Repsol, Collado Villalba', km: 128,
    }));
    expect(navigation.goBack).toHaveBeenCalled();
    expect(Share.share).not.toHaveBeenCalled();
  });
});

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { NotificationPrimer, PRIMER_DELAY_MS } from '../src/components/NotificationPrimer';
import { NotificationSettingsPanel } from '../src/components/NotificationSettingsPanel';
import { GroupRideReminderToggle } from '../src/screens/components/groupRides/GroupRideReminderToggle';
import { saveGroupRideCache } from '../src/services/groupRides/groupRideCache';
import { savePaperExpiry, saveMaintenanceTask } from '../src/services/maintenanceStorage';
import { deleteMotorcycle, saveMotorcycle } from '../src/services/motorcycleStorage';
import { getGroupRideReminders } from '../src/services/notifications/groupRideReminderStorage';
import { askForNotifications } from '../src/services/notifications/notificationPrimer';
import { afterRideKilometres, syncDateNotifications } from '../src/services/notifications/notificationScheduler';
import { getNotificationSettings, updateNotificationSettings } from '../src/services/notifications/notificationSettingsStorage';
import { requestNotificationSync, setNotificationSyncHandler } from '../src/services/notifications/notificationSync';
import { memoryStorage } from './helpers/memoryStorage';

jest.mock('@react-native-async-storage/async-storage', () => require('./helpers/memoryStorage').asyncStorageMock);

const ios = () => globalThis.__notifications;
const NOW = new Date(2026, 11, 10, 12, 0);
const moto = { id: 'm1', brand: 'Yamaha', model: 'MT-07', year: 2021, plate: '', odometerKm: 9300 };
const ours = () => ios().scheduled.filter((item) => item.identifier.startsWith('mr:'));
const titles = () => ours().map((item) => `${item.content.title} · ${item.content.body}`);

beforeEach(() => {
  memoryStorage.reset();
  ios().reset();
  setNotificationSyncHandler(null);
});

describe('date notices follow the saved data', () => {
  beforeEach(async () => {
    ios().permission = { granted: true, canAskAgain: false };
    await saveMotorcycle(moto);
  });

  test('ITV saved: three notices; a new date replaces them; deleting the motorcycle removes them', async () => {
    await savePaperExpiry('m1', 'itv', new Date(2027, 2, 14, 12).toISOString());
    // Someone else's notice is never touched.
    ios().scheduled.push({ identifier: 'other', content: { title: 'x', body: 'y' }, trigger: null });
    await syncDateNotifications(NOW);
    expect(titles()).toEqual([
      'ITV de la MT-07 · Caduca en 30 días, el 14 mar 2027.',
      'ITV de la MT-07 · Caduca en 7 días, el 14 mar 2027.',
      'ITV de la MT-07 · Caduca hoy.',
    ]);
    expect(ours()[0].trigger).toEqual({ type: 'date', date: new Date(2027, 1, 12, 10, 0) });

    await savePaperExpiry('m1', 'itv', new Date(2027, 4, 2, 12).toISOString());
    await syncDateNotifications(NOW);
    expect(titles()).toHaveLength(3);
    expect(titles()[0]).toBe('ITV de la MT-07 · Caduca en 30 días, el 2 may 2027.');

    await deleteMotorcycle('m1');
    await syncDateNotifications(NOW);
    expect(ours()).toEqual([]);
    expect(ios().scheduled.map((item) => item.identifier)).toEqual(['other']);
  });

  test('a renamed motorcycle gets its notices rewritten; turning the dates off removes them', async () => {
    await savePaperExpiry('m1', 'insurance', new Date(2027, 0, 30, 12).toISOString());
    await syncDateNotifications(NOW);
    await saveMotorcycle({ ...moto, model: 'Tracer 7' });
    await syncDateNotifications(NOW);
    expect(titles().every((title) => title.startsWith('Seguro de la Tracer 7'))).toBe(true);
    await updateNotificationSettings({ dates: false });
    await syncDateNotifications(NOW);
    expect(ours()).toEqual([]);
  });

  test('without permission nothing is scheduled', async () => {
    ios().permission = { granted: false, canAskAgain: true };
    await savePaperExpiry('m1', 'itv', new Date(2027, 2, 14, 12).toISOString());
    await syncDateNotifications(NOW);
    expect(ours()).toEqual([]);
  });

  test('every saved change asks for a check, merged while one runs', async () => {
    const runs = [];
    setNotificationSyncHandler(async () => { runs.push('sync'); });
    await savePaperExpiry('m1', 'itv', new Date(2027, 2, 14, 12).toISOString());
    await requestNotificationSync();
    expect(runs.length).toBeGreaterThanOrEqual(1);
    runs.length = 0;
    await Promise.all([requestNotificationSync(), requestNotificationSync(), requestNotificationSync()]);
    expect(runs).toEqual(['sync', 'sync']);
  });
});

describe('asking for the permission at the right moment, with an explanation first', () => {
  const answer = async (label) => {
    await act(async () => { jest.advanceTimersByTime(PRIMER_DELAY_MS); });
    await fireEvent.press(screen.getByLabelText(label));
  };

  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test('never by itself: the explanation, then the iOS prompt only if the rider wants', async () => {
    await render(<NotificationPrimer />);
    expect(screen.queryByText('ACTIVAR AVISOS')).not.toBeOnTheScreen();
    let granted;
    await act(async () => { void askForNotifications('dates').then((value) => { granted = value; }); });
    await act(async () => { jest.advanceTimersByTime(PRIMER_DELAY_MS); });
    expect(screen.getByText('¿Te avisamos a tiempo?')).toBeOnTheScreen();
    expect(screen.getByText(/no pasan por ningún servidor/)).toBeOnTheScreen();
    expect(ios().requests).toBe(0);
    await fireEvent.press(screen.getByLabelText('ACTIVAR AVISOS'));
    await waitFor(() => expect(granted).toBe(true));
    expect(ios().requests).toBe(1);
    expect(screen.queryByText('¿Te avisamos a tiempo?')).not.toBeOnTheScreen();
  });

  test('"Ahora no" does not use up the iOS prompt and is not asked again', async () => {
    await render(<NotificationPrimer />);
    let granted;
    await act(async () => { void askForNotifications('groupRide').then((value) => { granted = value; }); });
    await answer('Ahora no');
    await waitFor(() => expect(granted).toBe(false));
    expect(ios().requests).toBe(0);
    expect((await getNotificationSettings()).primerAnswered).toBe(true);
    await act(async () => { granted = await askForNotifications('dates'); });
    expect(granted).toBe(false);
    await act(async () => { jest.advanceTimersByTime(PRIMER_DELAY_MS); });
    expect(screen.queryByText('ACTIVAR AVISOS')).not.toBeOnTheScreen();
  });

  test('with the permission already given, no explanation', async () => {
    ios().permission = { granted: true, canAskAgain: false };
    await expect(askForNotifications('maintenanceKm')).resolves.toBe(true);
  });
});

describe('maintenance by km after saving a ride', () => {
  const oil = { id: 't1', motorcycleId: 'm1', name: 'Aceite y filtro', intervalKm: 6000, intervalMonths: 12, lastDoneKm: 4000, lastDoneDate: NOW.toISOString() };

  test('a notice when the ride takes a task into "close"', async () => {
    ios().permission = { granted: true, canAskAgain: false };
    await saveMaintenanceTask(oil);
    await afterRideKilometres(moto, 9300, 200);
    expect(ios().shown).toEqual([{ title: 'Mantenimiento de la MT-07', body: 'Aceite y filtro: faltan 500 km.' }]);
  });

  test('nothing with the km notices off', async () => {
    ios().permission = { granted: true, canAskAgain: false };
    await saveMaintenanceTask(oil);
    await updateNotificationSettings({ maintenanceKm: false });
    await afterRideKilometres(moto, 9300, 200);
    expect(ios().shown).toEqual([]);
  });
});

describe('Avisos settings', () => {
  test('without permission: ACTIVAR AVISOS goes straight to the iOS prompt (this screen explains)', async () => {
    await render(<NotificationSettingsPanel />);
    await fireEvent.press(await screen.findByLabelText('ACTIVAR AVISOS'));
    expect(ios().requests).toBe(1);
    await waitFor(() => expect(screen.getByText('PERMISO / CONCEDIDO')).toBeOnTheScreen());
  });

  test('denied in iOS: says so and opens Settings; switches save each kind', async () => {
    ios().permission = { granted: false, canAskAgain: false };
    const { Linking } = require('react-native');
    const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
    await render(<NotificationSettingsPanel />);
    expect(await screen.findByText('Los avisos están desactivados en los Ajustes de iOS.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText('ABRIR AJUSTES'));
    expect(openSettings).toHaveBeenCalled();
    await fireEvent(screen.getByLabelText('Quedadas'), 'valueChange', false);
    await waitFor(async () => expect((await getNotificationSettings()).groupRides).toBe(false));
    await fireEvent(screen.getByLabelText('Avisos'), 'valueChange', false);
    await waitFor(() => expect(screen.getByLabelText('Mantenimiento por km').props.disabled).toBe(true));
  });
});

describe('group ride reminder', () => {
  const ride = {
    id: 'g1', creatorId: 'u2', name: 'Vuelta a la sierra', startsAt: new Date(Date.now() + 3 * 24 * 3600 * 1000).toISOString(),
    meeting: { name: 'Galapagar', coordinate: { latitude: 40, longitude: -4 } }, route: null, inviteCode: 'K7M42Q',
    cancelledAt: null, members: [{ userId: 'u1', displayName: 'Yo', response: 'going' }],
  };

  test('"Recordarme 1 h antes" schedules a notice an hour before; off removes it', async () => {
    ios().permission = { granted: true, canAskAgain: false };
    setNotificationSyncHandler(() => syncDateNotifications());
    await saveGroupRideCache('u1', [ride]);
    await render(<GroupRideReminderToggle rideId="g1" />);
    await fireEvent(screen.getByLabelText('Recordarme 1 hora antes'), 'valueChange', true);
    await waitFor(() => expect(titles()).toEqual(['Quedada en 1 hora · Vuelta a la sierra · Galapagar, a las ' +
      `${String(new Date(ride.startsAt).getHours()).padStart(2, '0')}:${String(new Date(ride.startsAt).getMinutes()).padStart(2, '0')}.`]));
    expect(await getGroupRideReminders()).toEqual(['g1']);
    await fireEvent(screen.getByLabelText('Recordarme 1 hora antes'), 'valueChange', false);
    await waitFor(() => expect(ours()).toEqual([]));
  });

  test('without permission it stays on and says why it will not sound', async () => {
    ios().permission = { granted: false, canAskAgain: false };
    await render(<GroupRideReminderToggle rideId="g1" />);
    await fireEvent(screen.getByLabelText('Recordarme 1 hora antes'), 'valueChange', true);
    expect(await screen.findByText(/no están permitidos/)).toBeOnTheScreen();
    expect(screen.getByLabelText('Recordarme 1 hora antes').props.value).toBe(true);
  });
});

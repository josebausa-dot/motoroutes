import { kmNotifications, MAX_SCHEDULED, plannedDateNotifications } from '../src/utils/notificationPlan';

const NOW = new Date(2026, 11, 10, 12, 0); // 10 Dec 2026, 12:00 local
const moto = { id: 'm1', brand: 'Yamaha', model: 'MT-07', year: 2021, plate: '', odometerKm: 10000 };
const allOn = { enabled: true, maintenanceKm: true, dates: true, groupRides: true };
const base = { motorcycles: [moto], tasks: [], papers: [], groupRides: [], userId: 'u1', reminderRideIds: [], settings: allOn, now: NOW };
const plan = (overrides) => plannedDateNotifications({ ...base, ...overrides });
const at10 = (y, m, d) => new Date(y, m, d, 10, 0);

describe('date notices', () => {
  test('ITV: 30 and 7 days before and on the day, at 10:00', () => {
    const notices = plan({ papers: [{ motorcycleId: 'm1', itvExpires: new Date(2027, 2, 14, 12).toISOString(), insuranceExpires: null }] });
    expect(notices.map((notice) => notice.date)).toEqual([at10(2027, 1, 12), at10(2027, 2, 7), at10(2027, 2, 14)]);
    expect(notices[0]).toMatchObject({ title: 'ITV de la MT-07', body: 'Caduca en 30 días, el 14 mar 2027.' });
    expect(notices[2].body).toBe('Caduca hoy.');
    expect(notices.every((notice) => notice.id.startsWith('mr:paper:m1:itv:'))).toBe(true);
  });

  test('only the ones still ahead; a new date is a new notice', () => {
    const soon = plan({ papers: [{ motorcycleId: 'm1', itvExpires: null, insuranceExpires: new Date(2026, 11, 15, 12).toISOString() }] });
    expect(soon.map((notice) => notice.body)).toEqual(['Caduca hoy.']);
    expect(soon[0].title).toBe('Seguro de la MT-07');
    const later = plan({ papers: [{ motorcycleId: 'm1', itvExpires: null, insuranceExpires: new Date(2026, 11, 16, 12).toISOString() }] });
    expect(later[0].id).not.toBe(soon[0].id);
  });

  test('tasks by months from the last time done; tasks by km only have no date', () => {
    const notices = plan({ tasks: [
      { id: 't1', motorcycleId: 'm1', name: 'Líquido de frenos', intervalKm: null, intervalMonths: 24, lastDoneKm: 0, lastDoneDate: new Date(2025, 0, 20).toISOString() },
      { id: 't2', motorcycleId: 'm1', name: 'Engrase de cadena', intervalKm: 800, intervalMonths: null, lastDoneKm: 0, lastDoneDate: NOW.toISOString() },
    ] });
    expect(notices.map((notice) => notice.date)).toEqual([at10(2026, 11, 21), at10(2027, 0, 13), at10(2027, 0, 20)]);
    expect(notices[0]).toMatchObject({ title: 'Mantenimiento de la MT-07', body: 'Líquido de frenos: toca en 30 días, el 20 ene 2027.' });
  });

  test('nothing for a deleted motorcycle, or with notices off', () => {
    const papers = [{ motorcycleId: 'gone', itvExpires: new Date(2027, 5, 1).toISOString(), insuranceExpires: null }];
    expect(plan({ papers })).toEqual([]);
    const mine = [{ motorcycleId: 'm1', itvExpires: new Date(2027, 5, 1).toISOString(), insuranceExpires: null }];
    expect(plan({ papers: mine, settings: { ...allOn, enabled: false } })).toEqual([]);
    expect(plan({ papers: mine, settings: { ...allOn, dates: false } })).toEqual([]);
  });

  test('group rides: 1 hour before, only if asked, going and not cancelled', () => {
    const ride = (id, overrides = {}) => ({
      id, creatorId: 'u2', name: 'Vuelta a la sierra', startsAt: new Date(2026, 11, 13, 9, 30).toISOString(),
      meeting: { name: 'Gasolinera de Galapagar', coordinate: { latitude: 40, longitude: -4 } }, route: null, inviteCode: 'K7M42Q',
      cancelledAt: null, members: [{ userId: 'u1', displayName: 'Yo', response: 'going' }], ...overrides,
    });
    const notices = plan({
      reminderRideIds: ['a', 'b', 'c'],
      groupRides: [
        ride('a'),
        ride('b', { cancelledAt: NOW.toISOString() }),
        ride('c', { members: [{ userId: 'u1', displayName: 'Yo', response: 'not_going' }] }),
        ride('d'),
      ],
    });
    expect(notices).toEqual([{
      id: `mr:group:a:${new Date(2026, 11, 13, 8, 30).getTime()}`,
      title: 'Quedada en 1 hora',
      body: 'Vuelta a la sierra · Gasolinera de Galapagar, a las 09:30.',
      date: new Date(2026, 11, 13, 8, 30),
    }]);
    expect(plan({ reminderRideIds: ['a'], groupRides: [ride('a')], settings: { ...allOn, groupRides: false } })).toEqual([]);
  });

  test('at most 60, the soonest', () => {
    const papers = Array.from({ length: 30 }, (_, index) => ({
      motorcycleId: `m${index}`, itvExpires: new Date(2027, index % 12, 15).toISOString(), insuranceExpires: null,
    }));
    const motorcycles = papers.map(({ motorcycleId }) => ({ ...moto, id: motorcycleId }));
    const notices = plan({ papers, motorcycles });
    expect(notices).toHaveLength(MAX_SCHEDULED);
    expect(notices.every((notice, index) => index === 0 || notice.date >= notices[index - 1].date)).toBe(true);
  });
});

describe('km notices after a ride', () => {
  const task = (overrides) => ({ id: 't', motorcycleId: 'm1', name: 'Aceite y filtro', intervalKm: 6000, intervalMonths: 12, lastDoneKm: 4000, lastDoneDate: NOW.toISOString(), ...overrides });

  test('announces the task that gets close (same 10 % as the page) and the one that goes overdue', () => {
    expect(kmNotifications([task()], moto, 9300, 9500)).toEqual([{ title: 'Mantenimiento de la MT-07', body: 'Aceite y filtro: faltan 500 km.' }]);
    expect(kmNotifications([task()], moto, 9900, 10120)).toEqual([{ title: 'Mantenimiento de la MT-07', body: 'Aceite y filtro: pasado por 120 km.' }]);
  });

  test('once: no notice if it was already close or overdue, nor for other motorcycles or tasks by time', () => {
    expect(kmNotifications([task()], moto, 9500, 9600)).toEqual([]);
    expect(kmNotifications([task()], moto, 10100, 10300)).toEqual([]);
    expect(kmNotifications([task({ motorcycleId: 'm2' })], moto, 9300, 9500)).toEqual([]);
    expect(kmNotifications([task({ intervalKm: null })], moto, 9300, 9500)).toEqual([]);
  });
});

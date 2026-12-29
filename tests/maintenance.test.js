import { memoryStorage } from './helpers/memoryStorage';
import {
  addMonths,
  daysBetween,
  maintenanceAlerts,
  paperStatus,
  taskStatus,
} from '../src/utils/maintenance';
import { averageConsumption, averagePrice, monthlySpend, pricePerLiter, spentInMonth } from '../src/utils/fuel';
import { formatDayMonthYear, formatEuros, parseDecimal } from '../src/shared/lib/format';
import {
  completeMaintenanceTask,
  countMotorcycleRecords,
  deleteFuelLog,
  deleteMaintenanceTask,
  deleteMotorcycleRecords,
  FUEL_LOGS_STORAGE_KEY,
  getAllMaintenance,
  getFuelLogs,
  loadMotorcycleMaintenance,
  MAINTENANCE_STORAGE_KEY,
  saveFuelLog,
  saveMaintenanceTask,
  savePaperExpiry,
} from '../src/services/maintenanceStorage';
import { getSavedMotorcycles, raiseMotorcycleOdometer, saveMotorcycle } from '../src/services/motorcycleStorage';

jest.mock('@react-native-async-storage/async-storage', () => require('./helpers/memoryStorage').asyncStorageMock);

const NOW = new Date(2026, 11, 9, 10, 0);
const task = (overrides = {}) => ({
  id: 't1',
  motorcycleId: 'm1',
  name: 'Aceite y filtro',
  intervalKm: 6000,
  intervalMonths: 12,
  lastDoneKm: 12000,
  lastDoneDate: new Date(2026, 10, 1).toISOString(),
  ...overrides,
});
const fuel = (id, odometerKm, liters, totalEuros, fullTank, date = new Date(2026, 11, 1).toISOString(), motorcycleId = 'm1') =>
  ({ id, motorcycleId, date, liters, totalEuros, odometerKm, station: 'Repsol', fullTank });

beforeEach(() => memoryStorage.reset());

describe('maintenance tasks: what is left, and when it turns orange', () => {
  test('by km: the bar fills with the odometer; under 10 % left it is due; past it, overdue', () => {
    const fresh = taskStatus(task(), 13500, NOW);
    expect(fresh).toMatchObject({ figure: '4.500 km', caption: 'faltan', due: false, overdue: false });
    expect(fresh.usedFraction).toBeCloseTo(0.25);

    expect(taskStatus(task(), 17520, NOW)).toMatchObject({ figure: '480 km', due: true, summary: 'Aceite y filtro: faltan 480 km' });
    expect(taskStatus(task(), 18120, NOW)).toMatchObject({
      figure: '120 km', caption: 'pasado', due: true, overdue: true, usedFraction: 1, summary: 'Aceite y filtro: pasado por 120 km',
    });
  });

  test('by time, and with both the one that runs out first', () => {
    const brakeFluid = task({ name: 'Líquido de frenos', intervalKm: null, intervalMonths: 24, lastDoneDate: new Date(2025, 0, 15).toISOString() });
    expect(taskStatus(brakeFluid, 0, NOW)).toMatchObject({ figure: '37 días', due: true, summary: 'Líquido de frenos: faltan 37 días' });
    // Few km but almost a year: the time counts.
    const oldOil = task({ lastDoneDate: new Date(2026, 0, 1).toISOString() });
    expect(taskStatus(oldOil, 12500, NOW)).toMatchObject({ figure: '23 días', due: true });
  });

  test('months and days in calendar terms', () => {
    expect(addMonths(new Date(2026, 0, 31), 1)).toEqual(new Date(2026, 1, 28));
    expect(addMonths(new Date(2026, 2, 15), 12)).toEqual(new Date(2027, 2, 15));
    expect(daysBetween(new Date(2026, 11, 9, 23), new Date(2026, 11, 10, 1))).toBe(1);
  });

  test('ITV and insurance: days left, orange under 30 days, expired', () => {
    expect(paperStatus('itv', new Date(2027, 2, 14).toISOString(), NOW)).toMatchObject({ daysLeft: 95, due: false, caption: 'en 95 días' });
    expect(paperStatus('insurance', new Date(2027, 0, 2).toISOString(), NOW)).toMatchObject({ due: true, caption: 'en 24 días', summary: 'Seguro: caduca en 24 días' });
    expect(paperStatus('itv', new Date(2026, 11, 6).toISOString(), NOW)).toMatchObject({ expired: true, caption: 'caducó hace 3 días', summary: 'ITV: caducada hace 3 días' });
    expect(formatDayMonthYear(new Date(2027, 2, 14, 12).toISOString())).toBe('14 mar 2027');
  });

  test('the notice lists what needs attention, most urgent first', () => {
    const tasks = [
      task(),
      task({ id: 't2', name: 'Engrase de cadena', intervalKm: 800, intervalMonths: null, lastDoneKm: 17000 }),
      task({ id: 't3', name: 'Pastillas de freno', intervalKm: 10000, intervalMonths: null, lastDoneKm: 16000 }),
    ];
    const papers = { motorcycleId: 'm1', itvExpires: new Date(2026, 11, 6).toISOString(), insuranceExpires: new Date(2027, 5, 1).toISOString() };
    expect(maintenanceAlerts(tasks, papers, 18120, NOW)).toEqual([
      'Engrase de cadena: pasado por 320 km',
      'Aceite y filtro: pasado por 120 km',
      'ITV: caducada hace 3 días',
    ]);
    expect(maintenanceAlerts([task()], null, 13000, NOW)).toEqual([]);
  });
});

describe('refuels: real consumption, spend and price', () => {
  const logs = [
    fuel('a', 1000, 10, 16, true, new Date(2026, 9, 3).toISOString()),
    fuel('b', 1150, 5, 8, false, new Date(2026, 10, 2).toISOString()),
    fuel('c', 1300, 8, 13, true, new Date(2026, 10, 20).toISOString()),
    fuel('d', 1500, 9, 15, true, new Date(2026, 11, 4).toISOString()),
  ];

  test('full tank to full tank: the litres after the first full one, partial refuels too, over the km', () => {
    // 5 + 8 + 9 = 22 l in 500 km.
    expect(averageConsumption(logs)).toBeCloseTo(4.4);
    // Order does not matter: by odometer.
    expect(averageConsumption([...logs].reverse())).toBeCloseTo(4.4);
    expect(averageConsumption([logs[0], logs[1]])).toBeNull();
    expect(averageConsumption([])).toBeNull();
  });

  test('€ per litre, this month, the average price and the last 6 months', () => {
    expect(pricePerLiter(13.2, 21.4)).toBeCloseTo(1.621);
    expect(pricePerLiter(0, 10)).toBeNull();
    expect(spentInMonth(logs, NOW)).toBe(15);
    expect(averagePrice(logs)).toBeCloseTo(52 / 32);
    expect(monthlySpend(logs, NOW)).toEqual([
      { label: 'jul', total: 0, current: false },
      { label: 'ago', total: 0, current: false },
      { label: 'sep', total: 0, current: false },
      { label: 'oct', total: 16, current: false },
      { label: 'nov', total: 21, current: false },
      { label: 'dic', total: 15, current: true },
    ]);
  });

  test('numbers typed with comma or dot, and euros in Spanish', () => {
    expect(parseDecimal('13,2')).toBe(13.2);
    expect(parseDecimal(' 21.40 ')).toBe(21.4);
    expect(parseDecimal('12a')).toBeNull();
    expect(parseDecimal('')).toBeNull();
    expect(formatEuros(21.4)).toBe('21,40 €');
  });
});

describe('stored only on the phone, validated and in a write queue', () => {
  test('the default tasks are created once, from the odometer and today; deleting them does not bring them back', async () => {
    const { tasks, papers } = await loadMotorcycleMaintenance('m1', 18420, NOW);
    expect(tasks.map((item) => item.name)).toEqual([
      'Aceite y filtro', 'Engrase de cadena', 'Neumático delantero', 'Neumático trasero',
      'Pastillas de freno', 'Líquido de frenos', 'Filtro de aire',
    ]);
    expect(tasks.every((item) => item.lastDoneKm === 18420 && item.lastDoneDate === NOW.toISOString())).toBe(true);
    expect(tasks[0]).toMatchObject({ intervalKm: 6000, intervalMonths: 12 });
    expect(papers).toEqual({ motorcycleId: 'm1', itvExpires: null, insuranceExpires: null });

    const again = await loadMotorcycleMaintenance('m1', 18420, NOW);
    expect(again.tasks.map((item) => item.id)).toEqual(tasks.map((item) => item.id));

    await Promise.all(tasks.map((item) => deleteMaintenanceTask(item.id)));
    expect((await loadMotorcycleMaintenance('m1', 18420, NOW)).tasks).toEqual([]);
  });

  test('"Hecho" restarts a task from the odometer and date; invalid tasks are refused', async () => {
    await saveMaintenanceTask(task());
    await completeMaintenanceTask('t1', 18420, NOW);
    expect((await getAllMaintenance()).tasks[0]).toMatchObject({ lastDoneKm: 18420, lastDoneDate: NOW.toISOString() });
    await expect(saveMaintenanceTask(task({ intervalKm: null, intervalMonths: null }))).rejects.toThrow('La tarea no es válida.');
    await expect(saveMaintenanceTask(task({ name: '  ' }))).rejects.toThrow();
  });

  test('changes made at the same time are not lost (write queue)', async () => {
    memoryStorage.delayMs = 3;
    await Promise.all([
      saveMaintenanceTask(task({ id: 'x1' })),
      saveMaintenanceTask(task({ id: 'x2' })),
      savePaperExpiry('m1', 'itv', new Date(2027, 2, 14).toISOString()),
      savePaperExpiry('m1', 'insurance', new Date(2027, 0, 2).toISOString()),
      saveFuelLog(fuel('f1', 1000, 10, 16, true)),
      saveFuelLog(fuel('f2', 1200, 9, 15, true)),
    ]);
    const stored = memoryStorage.json(MAINTENANCE_STORAGE_KEY);
    expect(stored.tasks.map((item) => item.id)).toEqual(['x1', 'x2']);
    expect(stored.papers).toEqual([{ motorcycleId: 'm1', itvExpires: expect.any(String), insuranceExpires: expect.any(String) }]);
    expect(memoryStorage.json(FUEL_LOGS_STORAGE_KEY)).toHaveLength(2);
  });

  test('broken records go to the quarantine instead of breaking the screen', async () => {
    memoryStorage.values.set(FUEL_LOGS_STORAGE_KEY, JSON.stringify([fuel('ok', 1000, 10, 16, true), { id: 'bad', liters: -3 }]));
    expect((await getFuelLogs('m1')).map((log) => log.id)).toEqual(['ok']);
    expect(memoryStorage.json('@moto-routes/quarantine')).toEqual(expect.anything());
    await expect(saveFuelLog(fuel('neg', 1000, 0, 16, true))).rejects.toThrow('El repostaje no es válido.');
  });

  test('deleting a motorcycle takes its tasks, papers and refuels, and only its own', async () => {
    await loadMotorcycleMaintenance('m1', 1000, NOW);
    await loadMotorcycleMaintenance('m2', 500, NOW);
    await savePaperExpiry('m1', 'itv', new Date(2027, 2, 14).toISOString());
    await saveFuelLog(fuel('f1', 1000, 10, 16, true));
    await saveFuelLog(fuel('f2', 600, 8, 13, true, NOW.toISOString(), 'm2'));
    expect(await countMotorcycleRecords('m1')).toEqual({ tasks: 7, fuelLogs: 1 });

    await deleteMotorcycleRecords('m1');
    const left = await getAllMaintenance();
    expect(new Set(left.tasks.map((item) => item.motorcycleId))).toEqual(new Set(['m2']));
    expect(left.papers).toEqual([]);
    expect(await getFuelLogs('m1')).toEqual([]);
    expect(await getFuelLogs('m2')).toHaveLength(1);
    await deleteFuelLog('f2');
    expect(await getFuelLogs('m2')).toEqual([]);
  });

  test('a refuel with a higher odometer raises the motorcycle; never lowers it', async () => {
    await saveMotorcycle({ id: 'm1', brand: 'Yamaha', model: 'MT-07', year: 2021, plate: '', odometerKm: 18420 });
    expect(await raiseMotorcycleOdometer('m1', 18500)).toBe(true);
    expect(await raiseMotorcycleOdometer('m1', 18000)).toBe(false);
    expect((await getSavedMotorcycles())[0].odometerKm).toBe(18500);
  });
});

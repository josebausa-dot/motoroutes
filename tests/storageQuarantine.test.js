import { getSavedMotorcycles, saveMotorcycle } from '../src/services/motorcycleStorage';
import { memoryStorage } from './helpers/memoryStorage';

jest.mock('@react-native-async-storage/async-storage', () => require('./helpers/memoryStorage').asyncStorageMock);

const MOTORCYCLES_KEY = '@moto-routes/motorcycles';
const QUARANTINE_KEY = '@moto-routes/quarantine';
const bike = { id: 'm1', brand: 'Honda', model: 'CB', year: 2020, plate: '1234', odometerKm: 100 };

beforeEach(() => memoryStorage.reset());

test('loads valid motorcycles and quarantines invalid ones', async () => {
  const broken = { ...bike, id: 'm2', odometerKm: -5 };
  memoryStorage.values.set(MOTORCYCLES_KEY, JSON.stringify([bike, broken]));

  expect(await getSavedMotorcycles()).toEqual([bike]);
  expect(memoryStorage.json(QUARANTINE_KEY, []).map((e) => [e.source, e.record.id]))
    .toEqual([[MOTORCYCLES_KEY, 'm2']]);
});

test('still rejects an unreadable blob and fails if the quarantine cannot be written', async () => {
  memoryStorage.values.set(MOTORCYCLES_KEY, '{');
  await expect(getSavedMotorcycles()).rejects.toThrow(/no es válido/);
  expect(memoryStorage.values.get(MOTORCYCLES_KEY)).toBe('{');

  const original = JSON.stringify([bike, { id: 'broken' }]);
  memoryStorage.values.set(MOTORCYCLES_KEY, original);
  memoryStorage.failWrites = true;
  await expect(saveMotorcycle({ ...bike, id: 'm3' })).rejects.toThrow(/disk full/);
  expect(memoryStorage.values.get(MOTORCYCLES_KEY)).toBe(original);
});

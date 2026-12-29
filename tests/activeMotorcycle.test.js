import { getActiveMotorcycleId, setActiveMotorcycleId } from '../src/services/motorcycleStorage';
import { resolveActiveMotorcycleId } from '../src/utils/activeMotorcycle';
import { memoryStorage } from './helpers/memoryStorage';

jest.mock('@react-native-async-storage/async-storage', () => require('./helpers/memoryStorage').asyncStorageMock);

const moto = (id) => ({ id, brand: 'Honda', model: 'CB', year: 2020, plate: '', odometerKm: 0 });

beforeEach(() => memoryStorage.reset());

describe('which motorcycle is in use', () => {
  test('the stored one while it is in the garage', () => {
    expect(resolveActiveMotorcycleId([moto('a'), moto('b')], 'b')).toBe('b');
  });

  test('otherwise the first one, so a single motorcycle is always the one in use', () => {
    expect(resolveActiveMotorcycleId([moto('a')], null)).toBe('a');
    expect(resolveActiveMotorcycleId([moto('a'), moto('b')], 'deleted')).toBe('a');
  });

  test('none with an empty garage', () => {
    expect(resolveActiveMotorcycleId([], 'a')).toBeNull();
  });
});

test('the motorcycle in use is stored under its own key; the last choice wins', async () => {
  expect(await getActiveMotorcycleId()).toBeNull();
  memoryStorage.delayMs = 5;
  await Promise.all([setActiveMotorcycleId('a'), setActiveMotorcycleId('b')]);
  expect(await getActiveMotorcycleId()).toBe('b');
  expect(memoryStorage.values.get('@moto-routes/active-motorcycle')).toBe('b');
  await expect(setActiveMotorcycleId('')).rejects.toThrow('La moto en uso no es válida.');
});

test('an empty stored value reads as no motorcycle in use', async () => {
  memoryStorage.values.set('@moto-routes/active-motorcycle', '');
  expect(await getActiveMotorcycleId()).toBeNull();
});

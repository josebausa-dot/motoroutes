import {
  addMotorcycleDistance,
  deleteMotorcycle,
  getSavedMotorcycles,
  saveMotorcycle,
} from '../src/services/motorcycleStorage';
import { memoryStorage } from './helpers/memoryStorage';

jest.mock('@react-native-async-storage/async-storage', () => require('./helpers/memoryStorage').asyncStorageMock);

const moto = (id) => ({ id, brand: 'Honda', model: 'CB', year: 2020, plate: id, odometerKm: 0 });
const ids = async () => (await getSavedMotorcycles()).map((m) => m.id);

beforeEach(() => {
  memoryStorage.reset();
  // Each storage call waits a little, so concurrent writes really interleave.
  memoryStorage.delayMs = 5;
});

test('concurrent saveMotorcycle/deleteMotorcycle calls do not lose motorcycles', async () => {
  await Promise.all([saveMotorcycle(moto('a')), saveMotorcycle(moto('b')), saveMotorcycle(moto('c'))]);
  expect((await ids()).sort()).toEqual(['a', 'b', 'c']);
  await Promise.all([deleteMotorcycle('a'), saveMotorcycle(moto('d')), deleteMotorcycle('b')]);
  expect((await ids()).sort()).toEqual(['c', 'd']);
});

test('a failed write does not block the next queued operation', async () => {
  memoryStorage.values.set('@moto-routes/motorcycles', 'not json');
  await expect(saveMotorcycle(moto('a'))).rejects.toThrow();
  memoryStorage.values.delete('@moto-routes/motorcycles');
  await saveMotorcycle(moto('b'));
  expect(await ids()).toEqual(['b']);
});

test('B2: concurrent rides add their kilometres to the odometer without losing any', async () => {
  await saveMotorcycle(moto('a'));
  await Promise.all([
    addMotorcycleDistance('a', 12.34),
    addMotorcycleDistance('a', 0.05),
    addMotorcycleDistance('a', 100),
  ]);
  const [bike] = await getSavedMotorcycles();
  expect(bike.odometerKm).toBeCloseTo(112.4, 9);
  expect(await addMotorcycleDistance('gone', 5)).toBe(false);
  await expect(addMotorcycleDistance('a', -1)).rejects.toThrow(/no es válida/);
});

test('editing a motorcycle keeps its place in the list and invalid data is rejected', async () => {
  await saveMotorcycle(moto('a'));
  await saveMotorcycle(moto('b'));
  await saveMotorcycle({ ...moto('a'), model: 'CB650R', odometerKm: 5000 });
  const motorcycles = await getSavedMotorcycles();
  expect(motorcycles.map((m) => [m.id, m.model, m.odometerKm])).toEqual([['b', 'CB', 0], ['a', 'CB650R', 5000]]);
  await expect(saveMotorcycle({ ...moto('c'), odometerKm: -5 })).rejects.toThrow(/no contiene datos válidos/);
});

import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { memoryStorage } from './helpers/memoryStorage';
import FuelLogFormScreen from '../src/screens/FuelLogFormScreen';
import GarageScreen from '../src/screens/GarageScreen';
import MaintenanceTaskFormScreen from '../src/screens/MaintenanceTaskFormScreen';
import MotorcycleDetailScreen from '../src/screens/MotorcycleDetailScreen';
import {
  FUEL_LOGS_STORAGE_KEY,
  getAllMaintenance,
  getFuelLogs,
  loadMotorcycleMaintenance,
  saveFuelLog,
  saveMaintenanceTask,
} from '../src/services/maintenanceStorage';
import { getSavedMotorcycles, saveMotorcycle } from '../src/services/motorcycleStorage';

jest.mock('@react-native-async-storage/async-storage', () => require('./helpers/memoryStorage').asyncStorageMock);
// Outside a navigator: a focus effect runs once, when the screen mounts.
jest.mock('@react-navigation/native', () => ({
  useFocusEffect: (effect) => require('react').useEffect(effect, [effect]),
}));
jest.mock('@react-native-community/datetimepicker', () => ({
  __esModule: true,
  default: (props) => require('react').createElement(require('react-native').View, { testID: props.testID }),
}));
jest.mock('../src/services/rideStorage', () => ({
  getSavedRoutes: jest.fn(async () => []),
  getMotorcycleYearStats: jest.fn(async () => ({ distanceKm: 0, rides: 0, maxSpeedKmh: 0 })),
}));
jest.mock('../src/services/poiSearch', () => ({ searchNearbyPois: jest.fn() }));
jest.mock('../src/components/LocationProvider', () => ({ useLocation: jest.fn() }));

const { searchNearbyPois } = jest.requireMock('../src/services/poiSearch');
const { useLocation } = jest.requireMock('../src/components/LocationProvider');

const HERE = { latitude: 40.64, longitude: -4.0 };
const motorcycle = { id: 'm1', brand: 'Yamaha', model: 'MT-07', year: 2021, plate: '', odometerKm: 18420 };
const navigation = { navigate: jest.fn(), goBack: jest.fn(), popTo: jest.fn() };
const props = (params) => ({ navigation, route: { key: 'k', name: 'x', params } });

let alertSpy;
beforeEach(async () => {
  jest.clearAllMocks();
  memoryStorage.reset();
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  useLocation.mockReturnValue({ location: { coords: HERE } });
  searchNearbyPois.mockResolvedValue([]);
  await saveMotorcycle(motorcycle);
});
afterEach(() => alertSpy.mockRestore());

/** The default tasks, with the oil change 400 km from due. */
async function seedDueOil() {
  const { tasks } = await loadMotorcycleMaintenance('m1', 18420, new Date());
  const oil = tasks.find((task) => task.name === 'Aceite y filtro');
  await saveMaintenanceTask({ ...oil, lastDoneKm: 18420 - 5600 });
  return oil;
}

describe('motorcycle detail: Mantenimiento and Repostajes', () => {
  test('the tasks with their bars, the orange notice and "Hecho" after a confirmation', async () => {
    const oil = await seedDueOil();
    await render(<MotorcycleDetailScreen {...props({ motorcycleId: 'm1' })} />);

    expect(await screen.findByText('MT-07')).toBeTruthy();
    expect(screen.getByText('Aceite y filtro: faltan 400 km')).toBeTruthy();
    expect(screen.getByTestId(`bar-${oil.id}`)).toBeTruthy();
    expect(screen.getByLabelText('ITV: añadir fecha')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Marcar Aceite y filtro como hecho'));
    const [title, , buttons] = alertSpy.mock.calls.at(-1);
    expect(title).toBe('¿Aceite y filtro hecho hoy?');
    buttons.find((button) => button.text === 'Hecho').onPress();

    await waitFor(() => expect(screen.queryByText('Aceite y filtro: faltan 400 km')).toBeNull());
    expect((await getAllMaintenance()).tasks.find((task) => task.id === oil.id).lastDoneKm).toBe(18420);
    expect(screen.queryByLabelText('Marcar Aceite y filtro como hecho')).toBeNull();
  });

  test('Repostajes: consumption, this month and the chart; the button opens Repostar', async () => {
    const today = new Date().toISOString();
    await saveFuelLog({ id: 'a', motorcycleId: 'm1', date: today, liters: 10, totalEuros: 16, odometerKm: 18000, station: 'Repsol', fullTank: true });
    await saveFuelLog({ id: 'b', motorcycleId: 'm1', date: today, liters: 9, totalEuros: 15, odometerKm: 18200, station: 'Cepsa', fullTank: true });
    await render(<MotorcycleDetailScreen {...props({ motorcycleId: 'm1' })} />);

    await fireEvent.press(await screen.findByRole('tab', { name: 'Repostajes' }));
    expect(screen.getByLabelText('L/100 KM: 4,5')).toBeTruthy();
    expect(screen.getByLabelText('ESTE MES: 31 €')).toBeTruthy();
    expect(screen.getByText('ÚLTIMOS REPOSTAJES')).toBeTruthy();
    expect(screen.getByText('Cepsa')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: /REPOSTAR/ }));
    expect(navigation.navigate).toHaveBeenCalledWith('FuelLogForm', { motorcycleId: 'm1' });
  });
});

describe('Repostar', () => {
  test('€/l calculated, the nearest station suggested, and the odometer raised on save', async () => {
    searchNearbyPois.mockResolvedValue([
      { id: 'far', name: 'Lejana', coordinate: { latitude: 40.7, longitude: -4.0 } },
      { id: 'near', name: 'Repsol', locality: 'Collado Villalba', coordinate: { latitude: 40.641, longitude: -4.0 } },
    ]);
    await render(<FuelLogFormScreen {...props({ motorcycleId: 'm1' })} />);

    expect(await screen.findByDisplayValue('18420')).toBeTruthy();
    expect(await screen.findByDisplayValue('Repsol · Collado Villalba')).toBeTruthy();
    expect(screen.getByText('cerca de ti')).toBeTruthy();
    expect(searchNearbyPois).toHaveBeenCalledWith(HERE, 'fuel', expect.anything());

    await fireEvent.changeText(screen.getByLabelText('LITROS'), '13,2');
    await fireEvent.changeText(screen.getByLabelText('TOTAL (€)'), '21,40');
    expect(screen.getByLabelText('€ / LITRO: 1,621 (calculado)')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('ODÓMETRO'), '18706');
    await fireEvent.press(screen.getByRole('button', { name: 'GUARDAR' }));

    await waitFor(() => expect(navigation.goBack).toHaveBeenCalled());
    expect(await getFuelLogs('m1')).toEqual([
      expect.objectContaining({ liters: 13.2, totalEuros: 21.4, odometerKm: 18706, station: 'Repsol · Collado Villalba', fullTank: true }),
    ]);
    expect((await getSavedMotorcycles())[0].odometerKm).toBe(18706);
  });

  test('without litres it does not save and says why', async () => {
    await render(<FuelLogFormScreen {...props({ motorcycleId: 'm1' })} />);
    await screen.findByDisplayValue('18420');
    await fireEvent.press(screen.getByRole('button', { name: 'GUARDAR' }));
    expect(await screen.findByText('Escribe los litros (por ejemplo 13,2).')).toBeTruthy();
    expect(memoryStorage.values.has(FUEL_LOGS_STORAGE_KEY)).toBe(false);
  });
});

describe('a custom task', () => {
  test('a new task with its own interval, from the odometer', async () => {
    await render(<MaintenanceTaskFormScreen {...props({ motorcycleId: 'm1' })} />);
    await screen.findByDisplayValue('18420');
    await fireEvent.changeText(screen.getByLabelText('TAREA'), 'Bujías');
    await fireEvent.changeText(screen.getByLabelText('CADA (KM)'), '16000');
    await fireEvent.press(screen.getByRole('button', { name: 'GUARDAR' }));

    await waitFor(() => expect(navigation.goBack).toHaveBeenCalled());
    // Next to the default ones.
    const { tasks } = await getAllMaintenance();
    expect(tasks).toHaveLength(8);
    expect(tasks.at(-1)).toMatchObject({ motorcycleId: 'm1', name: 'Bujías', intervalKm: 16000, intervalMonths: null, lastDoneKm: 18420 });
  });
});

test('the Garage card shows the most urgent notice and opens the detail', async () => {
  await seedDueOil();
  await render(<GarageScreen navigation={navigation} />);
  expect(await screen.findByText('Aceite y filtro: faltan 400 km')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText(/Yamaha MT-07\. Aceite y filtro: faltan 400 km/));
  expect(navigation.navigate).toHaveBeenCalledWith('MotorcycleDetail', { motorcycleId: 'm1' });
});

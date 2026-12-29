import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { Alert } from 'react-native';
import GarageScreen from '../src/screens/GarageScreen';
import MotorcycleFormScreen from '../src/screens/MotorcycleFormScreen';
import RidesScreen from '../src/screens/RidesScreen';
import { colors, fonts } from '../src/shared/theme';

// Outside a navigator: a focus effect runs once, when the screen mounts.
jest.mock('@react-navigation/native', () => ({
  useFocusEffect: (effect) => require('react').useEffect(effect, [effect]),
}));
jest.mock('../src/services/rideStorage', () => ({
  getSavedRoutes: jest.fn(),
  deleteRoute: jest.fn(),
  getMotorcycleYearStats: jest.fn(),
}));
jest.mock('../src/services/maintenanceStorage', () => ({
  getAllMaintenance: jest.fn(),
  countMotorcycleRecords: jest.fn(),
  deleteMotorcycleRecords: jest.fn(),
}));
jest.mock('../src/services/motorcycleStorage', () => ({
  getSavedMotorcycles: jest.fn(),
  deleteMotorcycle: jest.fn(),
  saveMotorcycle: jest.fn(),
  getActiveMotorcycleId: jest.fn(),
  setActiveMotorcycleId: jest.fn(),
}));

const rideStorage = jest.requireMock('../src/services/rideStorage');
const motorcycleStorage = jest.requireMock('../src/services/motorcycleStorage');
const maintenanceStorage = jest.requireMock('../src/services/maintenanceStorage');
const ride = { id: 'r1', name: 'Sierra', points: [], distanceKm: 10, durationSeconds: 600, date: '2026-01-01T10:00:00.000Z' };
const motorcycle = { id: 'm1', brand: 'Honda', model: 'CB500', year: 2020, plate: '1234ABC', odometerKm: 1000 };
const navigation = { navigate: jest.fn(), goBack: jest.fn(), popTo: jest.fn() };

let alertSpy;
beforeEach(() => {
  jest.clearAllMocks();
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  rideStorage.getSavedRoutes.mockResolvedValue([ride]);
  rideStorage.deleteRoute.mockResolvedValue(undefined);
  rideStorage.getMotorcycleYearStats.mockResolvedValue({ distanceKm: 3240, rides: 27, maxSpeedKmh: 141.6 });
  motorcycleStorage.getSavedMotorcycles.mockResolvedValue([motorcycle]);
  motorcycleStorage.deleteMotorcycle.mockResolvedValue(undefined);
  maintenanceStorage.getAllMaintenance.mockResolvedValue({ tasks: [], papers: [] });
  maintenanceStorage.countMotorcycleRecords.mockResolvedValue({ tasks: 7, fuelLogs: 3 });
  maintenanceStorage.deleteMotorcycleRecords.mockResolvedValue(undefined);
  motorcycleStorage.saveMotorcycle.mockResolvedValue(undefined);
  motorcycleStorage.getActiveMotorcycleId.mockResolvedValue(null);
  motorcycleStorage.setActiveMotorcycleId.mockResolvedValue(undefined);
});
afterEach(() => alertSpy.mockRestore());

const lastAlert = () => {
  const [title, message, buttons] = alertSpy.mock.calls.at(-1);
  return { title, message, buttons };
};
const pressAlertButton = (text) => act(async () => {
  lastAlert().buttons.find((button) => button.text === text).onPress?.();
});

/** B5: deleting asks first; Cancelar keeps the item and Eliminar removes it. */
async function checkConfirmation({ label, title, deleteMock }) {
  await waitFor(() => expect(screen.getByLabelText(label)).toBeOnTheScreen());
  await fireEvent.press(screen.getByLabelText(label));
  expect(deleteMock).not.toHaveBeenCalled();
  expect(lastAlert().title).toBe(title);
  expect(lastAlert().buttons.map((button) => [button.text, button.style]))
    .toEqual([['Cancelar', 'cancel'], ['Eliminar', 'destructive']]);

  await pressAlertButton('Cancelar');
  expect(deleteMock).not.toHaveBeenCalled();
  expect(screen.getByLabelText(label)).toBeOnTheScreen();

  await fireEvent.press(screen.getByLabelText(label));
  await pressAlertButton('Eliminar');
  expect(deleteMock).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(screen.queryByLabelText(label)).not.toBeOnTheScreen());
}

test('deleting a motorcycle, from its edit screen, asks for confirmation first (B5), with its tasks and refuels', async () => {
  await render(<MotorcycleFormScreen navigation={navigation} route={{ params: { motorcycleId: 'm1' } }} />);
  const label = 'Eliminar Honda CB500';
  await waitFor(() => expect(screen.getByLabelText(label)).toBeOnTheScreen());
  await fireEvent.press(screen.getByLabelText(label));
  await waitFor(() => expect(alertSpy).toHaveBeenCalled());
  expect(lastAlert().title).toBe('¿Eliminar moto?');
  expect(lastAlert().message).toBe('La Honda CB500 se borrará del garaje para siempre, con sus 7 tareas de mantenimiento y 3 repostajes.');
  expect(lastAlert().buttons.map((button) => [button.text, button.style]))
    .toEqual([['Cancelar', 'cancel'], ['Eliminar', 'destructive']]);
  await pressAlertButton('Cancelar');
  expect(motorcycleStorage.deleteMotorcycle).not.toHaveBeenCalled();
  alertSpy.mockClear();
  await fireEvent.press(screen.getByLabelText(label));
  await waitFor(() => expect(alertSpy).toHaveBeenCalled());
  await pressAlertButton('Eliminar');
  expect(motorcycleStorage.deleteMotorcycle).toHaveBeenCalledWith('m1');
  await waitFor(() => expect(maintenanceStorage.deleteMotorcycleRecords).toHaveBeenCalledWith('m1'));
  // Its detail is gone too: straight back to the list.
  expect(navigation.popTo).toHaveBeenCalledWith('GarageList');
});

test('P2.1: tapping a motorcycle card opens its maintenance and refuels with only the motorcycle ID', async () => {
  await render(<GarageScreen navigation={navigation} />);
  await waitFor(() => expect(screen.getByLabelText('Honda CB500')).toBeOnTheScreen());
  await fireEvent.press(screen.getByLabelText('Honda CB500'));
  expect(navigation.navigate).toHaveBeenCalledWith('MotorcycleDetail', { motorcycleId: 'm1' });
  await fireEvent.press(screen.getByText('AÑADIR MOTO'));
  expect(navigation.navigate).toHaveBeenLastCalledWith('MotorcycleForm');
});

test('editing a motorcycle keeps its ID, saves the new data and closes the form', async () => {
  await render(<MotorcycleFormScreen navigation={navigation} route={{ params: { motorcycleId: 'm1' } }} />);
  await waitFor(() => expect(screen.getByLabelText('Kilometraje actual').props.value).toBe('1000'));
  expect(screen.getByText('Editar moto')).toBeOnTheScreen();
  await fireEvent.changeText(screen.getByLabelText('Kilometraje actual'), '1250,5');
  await fireEvent.press(screen.getByText('GUARDAR CAMBIOS'));
  await waitFor(() => expect(motorcycleStorage.saveMotorcycle).toHaveBeenCalledWith({ ...motorcycle, odometerKm: 1250.5 }));
  expect(navigation.goBack).toHaveBeenCalled();
});

test('adding a motorcycle checks the form before saving', async () => {
  await render(<MotorcycleFormScreen navigation={navigation} route={{ params: undefined }} />);
  expect(screen.getByText('Añadir moto')).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('GUARDAR EN GARAJE'));
  expect(screen.getByText('Indica la marca y el modelo de la moto.')).toBeOnTheScreen();
  expect(motorcycleStorage.saveMotorcycle).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByLabelText('Marca'), 'Yamaha');
  await fireEvent.changeText(screen.getByLabelText('Modelo'), 'MT-07');
  await fireEvent.changeText(screen.getByLabelText('Año'), '2022');
  await fireEvent.press(screen.getByText('GUARDAR EN GARAJE'));
  await waitFor(() => expect(motorcycleStorage.saveMotorcycle).toHaveBeenCalledWith(
    expect.objectContaining({ brand: 'Yamaha', model: 'MT-07', year: 2022, odometerKm: 0 }),
  ));
  expect(navigation.goBack).toHaveBeenCalled();
});

test('P2.4: Rodadas and Garaje show their lists in a FlatList', async () => {
  await render(<RidesScreen navigation={navigation} route={{ params: undefined }} />);
  await waitFor(() => expect(screen.getByText('Sierra')).toBeOnTheScreen());
  expect(screen.getByText('KM TOTALES')).toBeOnTheScreen();
  // Deleting a ride happens in its detail screen, not in the list.
  expect(screen.queryByLabelText('Eliminar Sierra')).not.toBeOnTheScreen();
  // P2.3: the ride opens its own detail screen with only its ID (not the recording screen).
  await fireEvent.press(screen.getByLabelText('Ver el detalle de Sierra'));
  expect(navigation.navigate).toHaveBeenCalledWith('RideDetail', { rideId: 'r1' });

  await render(<GarageScreen navigation={navigation} />);
  await waitFor(() => expect(screen.getByText('CB500')).toBeOnTheScreen());
  expect(screen.getByText('AÑADIR MOTO')).toBeOnTheScreen();
});

describe('Garaje (Figma) and the motorcycle in use', () => {
  const flat = (style) => require('react-native').StyleSheet.flatten(style) ?? {};
  const second = { id: 'm2', brand: 'Yamaha', model: 'Tracer 9', year: 2023, plate: '5678KPR', odometerKm: 6150 };

  test('title with the count, and each card with its number, brand · year, model, odometer and plate', async () => {
    motorcycleStorage.getSavedMotorcycles.mockResolvedValue([motorcycle, second]);
    await render(<GarageScreen navigation={navigation} />);
    expect(await screen.findByText('INVENTARIO / 2 MOTOS')).toBeOnTheScreen();
    expect(screen.getByRole('header')).toHaveTextContent('Garaje');
    expect(screen.getByText('02 / YAMAHA · 2023')).toBeOnTheScreen();
    expect(flat(screen.getByText('Tracer 9').props.style)).toMatchObject({ fontSize: 30, fontFamily: fonts.display });
    expect(screen.getByText('6.150')).toBeOnTheScreen();
    expect(screen.getByLabelText('Matrícula 5678KPR')).toBeOnTheScreen();
  });

  test('with one motorcycle, it is the one in use: big card, EN USO in lime, odometer, plate and its two links', async () => {
    await render(<GarageScreen navigation={navigation} />);
    expect(await screen.findByText('INVENTARIO / 1 MOTO')).toBeOnTheScreen();
    expect(screen.getByTestId('motorcycle-card-in-use')).toBeOnTheScreen();
    expect(flat(screen.getByText('EN USO').props.style).color).toBe(colors.data);
    expect(flat(screen.getByText('1.000').props.style)).toMatchObject({ color: colors.data, fontFamily: fonts.figures });
    expect(screen.getByText('MÁQUINA ACTIVA')).toBeOnTheScreen();
    // The drawing is decorative: hidden from VoiceOver.
    expect(screen.getByTestId('moto-logo', { includeHiddenElements: true })).toBeOnTheScreen();
    expect(screen.queryByTestId('moto-logo')).not.toBeOnTheScreen();
    // Its links open one tab or the other of its detail.
    await fireEvent.press(screen.getByRole('button', { name: 'Repostajes' }));
    expect(navigation.navigate).toHaveBeenLastCalledWith('MotorcycleDetail', { motorcycleId: 'm1', tab: 'fuel' });
    await fireEvent.press(screen.getByRole('button', { name: 'Mantenimiento' }));
    expect(navigation.navigate).toHaveBeenLastCalledWith('MotorcycleDetail', { motorcycleId: 'm1', tab: 'maintenance' });
  });

  test("under the motorcycle in use, this year's figures in lime", async () => {
    await render(<GarageScreen navigation={navigation} />);
    await screen.findByText('INVENTARIO / 1 MOTO');
    expect(rideStorage.getMotorcycleYearStats).toHaveBeenCalledWith('m1');
    expect(screen.getByLabelText('KM ESTE AÑO: 3.240')).toBeOnTheScreen();
    expect(screen.getByLabelText('SALIDAS: 27')).toBeOnTheScreen();
    expect(screen.getByLabelText('MÁX. KM/H: 142')).toBeOnTheScreen();
    expect(flat(screen.getByText('3.240').props.style).color).toBe(colors.data);
  });

  test('if the figures cannot be read, the garage still shows, without the strip', async () => {
    rideStorage.getMotorcycleYearStats.mockRejectedValue(new Error('SQLite'));
    await render(<GarageScreen navigation={navigation} />);
    expect(await screen.findByText('INVENTARIO / 1 MOTO')).toBeOnTheScreen();
    expect(screen.queryByTestId('garage-year-stats')).not.toBeOnTheScreen();
  });

  test('empty garage (Figma "Garaje vacío"): the motorcycle drawing and SIN MOTO ACTIVA', async () => {
    motorcycleStorage.getSavedMotorcycles.mockResolvedValue([]);
    await render(<GarageScreen navigation={navigation} />);
    expect(await screen.findByText('Tu garaje está vacío')).toBeOnTheScreen();
    expect(screen.getByText('INVENTARIO / SIN MOTOS')).toBeOnTheScreen();
    expect(screen.getByText('SIN MOTO ACTIVA')).toBeOnTheScreen();
    expect(screen.getByTestId('moto-logo', { includeHiddenElements: true })).toBeOnTheScreen();
    expect(rideStorage.getMotorcycleYearStats).not.toHaveBeenCalled();
  });

  test('the stored motorcycle in use gets the tag; the others do not', async () => {
    motorcycleStorage.getSavedMotorcycles.mockResolvedValue([motorcycle, second]);
    motorcycleStorage.getActiveMotorcycleId.mockResolvedValue('m2');
    await render(<GarageScreen navigation={navigation} />);
    await waitFor(() => expect(screen.getAllByText('EN USO')).toHaveLength(1));
    // Only the one in use gets the big card (with MÁQUINA ACTIVA); the other is compact.
    expect(within(screen.getByTestId('motorcycle-card-in-use')).getByText('Tracer 9')).toBeOnTheScreen();
    expect(within(screen.getByTestId('motorcycle-card')).getByText('CB500')).toBeOnTheScreen();
    expect(screen.getAllByText('MÁQUINA ACTIVA')).toHaveLength(1);
  });

  test('the edit screen marks another motorcycle as the one in use', async () => {
    motorcycleStorage.getSavedMotorcycles.mockResolvedValue([motorcycle, second]);
    await render(<MotorcycleFormScreen navigation={navigation} route={{ params: { motorcycleId: 'm2' } }} />);
    await fireEvent.press(await screen.findByLabelText('Usar Yamaha Tracer 9 como moto en uso'));
    expect(motorcycleStorage.setActiveMotorcycleId).toHaveBeenCalledWith('m2');
    expect(await screen.findByText('EN USO')).toBeOnTheScreen();
    expect(screen.queryByText('USAR ESTA MOTO')).not.toBeOnTheScreen();
  });

  test('the edit screen of the motorcycle in use says so; adding has no such actions', async () => {
    await render(<MotorcycleFormScreen navigation={navigation} route={{ params: { motorcycleId: 'm1' } }} />);
    expect(await screen.findByText('Salida la elige por defecto.')).toBeOnTheScreen();
    await render(<MotorcycleFormScreen navigation={navigation} route={{ params: undefined }} />);
    expect(screen.queryByText('USAR ESTA MOTO')).not.toBeOnTheScreen();
    expect(screen.queryByText('ELIMINAR MOTO')).not.toBeOnTheScreen();
  });
});

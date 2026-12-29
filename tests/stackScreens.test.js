import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import {
  getActivePlannedRoute,
  setActivePlannedRoute,
  useActivePlannedRoute,
} from '../src/hooks/useActivePlannedRoute';
import RideDetailScreen from '../src/screens/RideDetailScreen';
import SaveRideScreen from '../src/screens/SaveRideScreen';
import { colors } from '../src/shared/theme';

jest.mock('@react-native-async-storage/async-storage', () => require('./helpers/memoryStorage').asyncStorageMock);
jest.mock('react-native-maps', () => require('./helpers/mapsMock'));
jest.mock('../src/services/rideStorage', () => ({
  getRide: jest.fn(),
  getSavedRoute: jest.fn(),
  saveRoute: jest.fn(),
  deleteRoute: jest.fn(),
}));
jest.mock('../src/services/motorcycleStorage', () => ({
  getSavedMotorcycles: jest.fn(),
  addMotorcycleDistance: jest.fn(),
}));

const rideStorage = jest.requireMock('../src/services/rideStorage');
const motorcycleStorage = jest.requireMock('../src/services/motorcycleStorage');
const moto = { id: 'm1', brand: 'Honda', model: 'CB500', year: 2020, plate: '', odometerKm: 1000 };
const ride = {
  id: 'r1', name: 'Ruta del 1/5/2026', distanceKm: 12.34, durationSeconds: 300, maxSpeedKmh: 92.4,
  motorcycleId: 'm1', date: '2026-05-01T10:00:00.000Z',
  points: [{ latitude: 40, longitude: -3, timestamp: 1, speed: 0 }, { latitude: 40.1, longitude: -3.1, timestamp: 2, speed: 50 }],
};
const navigation = { goBack: jest.fn(), popTo: jest.fn() };

beforeEach(() => {
  jest.clearAllMocks();
  rideStorage.getRide.mockResolvedValue(ride);
  rideStorage.getSavedRoute.mockResolvedValue(ride);
  rideStorage.saveRoute.mockResolvedValue(true);
  rideStorage.deleteRoute.mockResolvedValue(undefined);
  motorcycleStorage.getSavedMotorcycles.mockResolvedValue([moto]);
  motorcycleStorage.addMotorcycleDistance.mockResolvedValue(true);
});

describe('SaveRide screen (P2.1)', () => {
  const renderSave = () => render(<SaveRideScreen navigation={navigation} route={{ params: { rideId: 'r1' } }} />);

  test('loads the ride by ID and shows its motorcycle', async () => {
    await renderSave();
    await waitFor(() => expect(screen.getByLabelText('Nombre de la ruta').props.value).toBe('Ruta del 1/5/2026'));
    expect(rideStorage.getRide).toHaveBeenCalledWith('r1');
    expect(screen.getByText('12.34 km · 00:05:00 · Honda CB500')).toBeOnTheScreen();
  });

  test('B2: saving adds the km to the motorcycle once and returns the ride to Salida', async () => {
    await renderSave();
    await waitFor(() => expect(screen.getByLabelText('Nombre de la ruta')).toBeOnTheScreen());
    await fireEvent.changeText(screen.getByLabelText('Nombre de la ruta'), '  Puerto de Navacerrada ');
    await fireEvent.press(screen.getByText('GUARDAR RUTA'));
    await waitFor(() => expect(navigation.popTo).toHaveBeenCalled());
    expect(rideStorage.saveRoute).toHaveBeenCalledWith({ ...ride, name: 'Puerto de Navacerrada' });
    expect(motorcycleStorage.addMotorcycleDistance).toHaveBeenCalledWith('m1', 12.34);
    expect(navigation.popTo).toHaveBeenCalledWith('TrackerHome', { savedRideId: 'r1', odometerFailed: false }, { merge: true });
  });

  test('B2: a ride already in the history does not add its km twice', async () => {
    rideStorage.saveRoute.mockResolvedValue(false);
    await renderSave();
    await waitFor(() => expect(screen.getByLabelText('Nombre de la ruta')).toBeOnTheScreen());
    await fireEvent.press(screen.getByText('GUARDAR RUTA'));
    await waitFor(() => expect(navigation.popTo).toHaveBeenCalled());
    expect(motorcycleStorage.addMotorcycleDistance).not.toHaveBeenCalled();
  });

  test('a failed odometer update still saves the ride and tells Salida', async () => {
    motorcycleStorage.addMotorcycleDistance.mockRejectedValue(new Error('disk full'));
    await renderSave();
    await waitFor(() => expect(screen.getByLabelText('Nombre de la ruta')).toBeOnTheScreen());
    await fireEvent.press(screen.getByText('GUARDAR RUTA'));
    await waitFor(() => expect(navigation.popTo).toHaveBeenCalledWith(
      'TrackerHome', { savedRideId: 'r1', odometerFailed: true }, { merge: true },
    ));
  });

  test('a failed save keeps the screen open with the error; "Ahora no" goes back', async () => {
    rideStorage.saveRoute.mockRejectedValue(new Error('No se pudo escribir en el móvil.'));
    await renderSave();
    await waitFor(() => expect(screen.getByLabelText('Nombre de la ruta')).toBeOnTheScreen());
    await fireEvent.press(screen.getByText('GUARDAR RUTA'));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('No se pudo escribir en el móvil.'));
    expect(navigation.popTo).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText('AHORA NO'));
    expect(navigation.goBack).toHaveBeenCalled();
  });

  test('a missing ride says so instead of saving nothing', async () => {
    rideStorage.getRide.mockResolvedValue(null);
    await renderSave();
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/No se encontró la salida/));
  });
});

describe('RideDetail screen (P2.3, Figma "Rodadas · Detalle")', () => {
  const renderDetail = (rideId = 'r1') => render(<RideDetailScreen navigation={navigation} route={{ params: { rideId } }} />);

  test('opens a saved ride by ID: its name as the header, the map with start and end, and the four figures', async () => {
    await renderDetail();
    await waitFor(() => expect(screen.getByRole('header')).toHaveTextContent('Ruta del 1/5/2026'));
    expect(screen.getByText('MR // 03')).toBeOnTheScreen();
    expect(rideStorage.getSavedRoute).toHaveBeenCalledWith('r1');
    expect(screen.getByTestId('polyline').props.coordinates).toEqual(ride.points);
    expect(screen.getByTestId('marker-Inicio').props.coordinate).toEqual(ride.points[0]);
    expect(screen.getByTestId('marker-Final').props.coordinate).toEqual(ride.points[1]);
    // The map is inside its HUD panel.
    expect(screen.getByTestId('ride-map-panel')).toContainElement(screen.getByTestId('polyline'));
    expect(screen.getByText('Viernes 1 de mayo · Honda CB500')).toBeOnTheScreen();
    expect(screen.getByLabelText('Distancia: 12 km')).toBeOnTheScreen();
    expect(screen.getByLabelText('Tiempo: 00:05:00')).toBeOnTheScreen();
    expect(screen.getByLabelText('Media: 148 km/h')).toBeOnTheScreen();
    expect(screen.getByLabelText('Máxima: 92 km/h')).toBeOnTheScreen();
    // Distance and maximum in lime; time and average in white; labels in grey.
    const color = (text) => StyleSheet.flatten(screen.getByText(text).props.style).color;
    expect(color('92 km/h')).toBe(colors.data);
    expect(color('12 km')).toBe(colors.data);
    expect(color('DIST.')).toBe(colors.textMuted);
    expect(color('MÁXIMA')).toBe(colors.textMuted);
    expect(color('148 km/h')).toBe(colors.text);
    expect(color('00:05:00')).toBe(colors.text);
    await fireEvent.press(screen.getByLabelText('Volver'));
    expect(navigation.goBack).toHaveBeenCalled();
  });

  test('ELIMINAR RODADA asks first in a HUD dialog; CANCELAR keeps it, ELIMINAR deletes it and goes back (B5)', async () => {
    await renderDetail();
    await waitFor(() => expect(screen.getByText('ELIMINAR RODADA')).toBeOnTheScreen());
    // It deletes: its text in red.
    expect(StyleSheet.flatten(screen.getByText('ELIMINAR RODADA').props.style).color).toBe(colors.dangerText);
    expect(screen.queryByText('¿Eliminar esta rodada?')).not.toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText('Eliminar Ruta del 1/5/2026'));
    expect(screen.getByText('¿Eliminar esta rodada?')).toBeOnTheScreen();
    expect(screen.getByText('Ruta del 1/5/2026 · Esta acción no se puede deshacer.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'CANCELAR' }));
    expect(screen.queryByText('¿Eliminar esta rodada?')).not.toBeOnTheScreen();
    expect(rideStorage.deleteRoute).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByLabelText('Eliminar Ruta del 1/5/2026'));
    await fireEvent.press(screen.getByRole('button', { name: 'ELIMINAR' }));
    await waitFor(() => expect(navigation.goBack).toHaveBeenCalled());
    expect(rideStorage.deleteRoute).toHaveBeenCalledWith('r1');
  });

  test('a failed delete keeps the ride open with the error', async () => {
    rideStorage.deleteRoute.mockRejectedValue(new Error('No se pudo borrar.'));
    await renderDetail();
    await waitFor(() => expect(screen.getByText('ELIMINAR RODADA')).toBeOnTheScreen());
    await fireEvent.press(screen.getByText('ELIMINAR RODADA'));
    await fireEvent.press(screen.getByRole('button', { name: 'ELIMINAR' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('No se pudo borrar.'));
    expect(navigation.goBack).not.toHaveBeenCalled();
  });

  test('a deleted ride shows a clear message', async () => {
    rideStorage.getSavedRoute.mockResolvedValue(null);
    await renderDetail('gone');
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/No se encontró la rodada/));
  });
});

test('the active planned route is shared between Planificar and Salida', async () => {
  const plan = { id: 'p1', name: 'Sierra', waypoints: [], routeCoordinates: [], distanceKm: 1, estimatedMinutes: 1, createdAt: '' };
  setActivePlannedRoute(null);
  const { result } = await renderHook(() => useActivePlannedRoute());
  expect(result.current).toBeNull();
  await act(async () => setActivePlannedRoute(plan));
  expect(result.current).toBe(plan);
  expect(getActivePlannedRoute()).toBe(plan);
  await act(async () => setActivePlannedRoute(null));
  expect(result.current).toBeNull();
});

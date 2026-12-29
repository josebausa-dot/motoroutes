import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import RideDetailScreen from '../src/screens/RideDetailScreen';
import RideLeanMapScreen from '../src/screens/RideLeanMapScreen';
import { colors } from '../src/shared/theme';
import { describeLeanPeak, leanProfile } from '../src/utils/leanProfile';

jest.mock('react-native-maps', () => require('./helpers/mapsMock'));
jest.mock('../src/services/rideStorage', () => ({ getSavedRoute: jest.fn(), deleteRoute: jest.fn() }));
jest.mock('../src/services/motorcycleStorage', () => ({ getSavedMotorcycles: async () => [] }));
jest.mock('../src/services/geocodingService', () => ({ placeNameAt: jest.fn() }));

const rideStorage = jest.requireMock('../src/services/rideStorage');
const geocoding = jest.requireMock('../src/services/geocodingService');
const flat = (style) => StyleSheet.flatten(style) ?? {};

/** Points 0.01° of latitude apart (about 1.11 km each). */
const pointAt = (index, leanDeg, speed = 60) => ({
  latitude: 40 + index * 0.01, longitude: -3, timestamp: index * 60000, speed,
  ...(leanDeg === undefined ? {} : { leanDeg }),
});
const leanRide = {
  id: 'r1', name: 'Sierra de Madrid', distanceKm: 4.4, durationSeconds: 600, maxSpeedKmh: 118, date: '2026-11-29T10:00:00.000Z',
  points: [pointAt(0), pointAt(1, 12), pointAt(2, -41.6, 64), pointAt(3), pointAt(4, 39.2)],
};
const navigation = { goBack: jest.fn(), navigate: jest.fn() };

beforeEach(() => {
  jest.clearAllMocks();
  rideStorage.getSavedRoute.mockResolvedValue(leanRide);
  geocoding.placeNameAt.mockResolvedValue('Puerto de Navacerrada');
});

describe('lean profile of a ride', () => {
  test('maximums, the bend with the most lean (km, speed, place) and the chart with gaps', () => {
    const profile = leanProfile(leanRide.points);
    expect(profile.maxLeftDeg).toBe(41.6);
    expect(profile.maxRightDeg).toBe(39.2);
    expect(profile.peak).toMatchObject({ leanDeg: -41.6, speedKmh: 64, coordinate: { latitude: 40.02, longitude: -3 } });
    expect(profile.peak.km).toBeCloseTo(2.22, 1);
    expect(profile.totalKm).toBeCloseTo(4.45, 1);
    expect(profile.series.map((sample) => sample.leanDeg)).toEqual([null, 12, -41.6, null, 39.2]);
    expect(describeLeanPeak(profile.peak)).toBe('42° a la izquierda a 64 km/h');
  });

  test('a long ride: at most 120 stretches, each with its strongest lean', () => {
    const points = Array.from({ length: 1000 }, (_, index) => pointAt(index, index === 503 ? 47 : 5));
    const { series } = leanProfile(points);
    expect(series).toHaveLength(120);
    expect(Math.max(...series.map((sample) => sample.leanDeg))).toBe(47);
  });

  test('rides without lean have no profile', () => {
    expect(leanProfile([pointAt(0), pointAt(1)])).toBeNull();
    expect(leanProfile([])).toBeNull();
  });
});

describe('RideDetail with lean (Figma "Rodadas · Detalle e inclinación")', () => {
  test('maximum, chart, the bend with the most lean and the notice; the map moves to Curva máxima', async () => {
    await render(<RideDetailScreen navigation={navigation} route={{ params: { rideId: 'r1' } }} />);
    await waitFor(() => expect(screen.getByText('km 2 · Puerto de Navacerrada')).toBeOnTheScreen());
    expect(screen.getByLabelText('Inclinación máxima: 42 grados. Izquierda 42, derecha 39')).toBeOnTheScreen();
    expect(flat(screen.getByText('42°').props.style).color).toBe(colors.data);
    expect(screen.getByLabelText(/Gráfico de inclinación a lo largo de 4 km/)).toBeOnTheScreen();
    expect(screen.getByText('42° a la izquierda a 64 km/h')).toBeOnTheScreen();
    expect(screen.getByText('Estimación del móvil en el soporte; no es un dato de seguridad.')).toBeOnTheScreen();
    expect(screen.getByLabelText('Eliminar Sierra de Madrid')).toBeOnTheScreen();
    expect(screen.queryByTestId('ride-map-panel')).not.toBeOnTheScreen();
    expect(geocoding.placeNameAt).toHaveBeenCalledWith({ latitude: 40.02, longitude: -3 });

    await fireEvent.press(screen.getByLabelText('Ver la curva más tumbada en el mapa'));
    expect(navigation.navigate).toHaveBeenCalledWith('RideLeanMap', { rideId: 'r1' });
  });

  test('without a place name, the kilometre is enough', async () => {
    geocoding.placeNameAt.mockResolvedValue(null);
    await render(<RideDetailScreen navigation={navigation} route={{ params: { rideId: 'r1' } }} />);
    await waitFor(() => expect(screen.getByText('km 2')).toBeOnTheScreen());
  });

  test('old rides without lean keep the map, and never ask for a place', async () => {
    rideStorage.getSavedRoute.mockResolvedValue({ ...leanRide, points: [pointAt(0), pointAt(1)] });
    await render(<RideDetailScreen navigation={navigation} route={{ params: { rideId: 'r1' } }} />);
    await waitFor(() => expect(screen.getByTestId('ride-map-panel')).toBeOnTheScreen());
    expect(screen.queryByText('INCLINACIÓN MÁXIMA')).not.toBeOnTheScreen();
    expect(geocoding.placeNameAt).not.toHaveBeenCalled();
  });
});

describe('Curva máxima (Figma "Rodadas · Curva en mapa")', () => {
  test('the route with the bend marked in lime, where and how much, and back to the detail', async () => {
    await render(<RideLeanMapScreen navigation={navigation} route={{ params: { rideId: 'r1' } }} />);
    await waitFor(() => expect(screen.getByText('KM 2 / PUERTO DE NAVACERRADA')).toBeOnTheScreen());
    expect(screen.getByText('Curva máxima')).toBeOnTheScreen();
    expect(screen.getByText('42° a la izquierda a 64 km/h')).toBeOnTheScreen();
    expect(flat(screen.getByTestId('lean-peak-marker').props.style).backgroundColor).toBe(colors.data);
    expect(flat(screen.getByText('KM 2 / PUERTO DE NAVACERRADA').props.style).color).toBe(colors.data);
    await fireEvent.press(screen.getByLabelText('VOLVER AL DETALLE'));
    await fireEvent.press(screen.getByLabelText('Volver al detalle'));
    expect(navigation.goBack).toHaveBeenCalledTimes(2);
  });

  test('a ride that is gone', async () => {
    rideStorage.getSavedRoute.mockResolvedValue(null);
    await render(<RideLeanMapScreen navigation={navigation} route={{ params: { rideId: 'x' } }} />);
    await waitFor(() => expect(screen.getByText('No se encontró la rodada. Puede que se haya eliminado.')).toBeOnTheScreen());
  });
});

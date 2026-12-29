import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import RidesScreen from '../src/screens/RidesScreen';
import { formatRideDate, formatRideDistance } from '../src/shared/lib/format';
import { rideThumbnailPath, simplifyPoints } from '../src/utils/rideThumbnail';

// Outside a navigator: a focus effect runs once, when the screen mounts.
jest.mock('@react-navigation/native', () => ({
  useFocusEffect: (effect) => require('react').useEffect(effect, [effect]),
}));
jest.mock('../src/services/rideStorage', () => ({ getSavedRoutes: jest.fn() }));
jest.mock('../src/services/motorcycleStorage', () => ({ getSavedMotorcycles: jest.fn() }));

const rideStorage = jest.requireMock('../src/services/rideStorage');
const motorcycleStorage = jest.requireMock('../src/services/motorcycleStorage');
const point = (latitude, longitude) => ({ latitude, longitude, timestamp: 0, speed: 0 });
const thisYear = new Date().getFullYear();
const rides = [
  {
    id: 'old', name: 'Vuelta al embalse', distanceKm: 4.24, durationSeconds: 3728, motorcycleId: 'gone',
    date: new Date(thisYear, 10, 15, 10).toISOString(), points: [],
  },
  {
    id: 'new', name: 'Sierra de Madrid', distanceKm: 1280.4, durationSeconds: 7512, motorcycleId: 'm1',
    date: new Date(thisYear, 10, 29, 10).toISOString(),
    points: [point(40.6, -4.0), point(40.7, -3.9), point(40.65, -3.8)],
  },
];
const navigation = { navigate: jest.fn() };

beforeEach(() => {
  jest.clearAllMocks();
  rideStorage.getSavedRoutes.mockResolvedValue(rides);
  motorcycleStorage.getSavedMotorcycles.mockResolvedValue([
    { id: 'm1', brand: 'Yamaha', model: 'MT-07', year: 2021, plate: '', odometerKm: 0 },
  ]);
});

describe('Rodadas (Figma)', () => {
  test('KM TOTALES and SALIDAS, then the newest ride first with date · model, km and time', async () => {
    await render(<RidesScreen navigation={navigation} route={{ params: undefined }} />);
    await waitFor(() => expect(screen.getByText('Sierra de Madrid')).toBeOnTheScreen());
    expect(screen.getByRole('header')).toHaveTextContent('Rodadas');
    expect(screen.getByLabelText('KM TOTALES: 1.285')).toBeOnTheScreen();
    expect(screen.getByLabelText('SALIDAS: 2')).toBeOnTheScreen();
    expect(screen.getByText('TU HISTORIAL')).toBeOnTheScreen();

    const cards = screen.getAllByLabelText(/^Ver el detalle de/);
    expect(cards.map((card) => card.props.accessibilityLabel))
      .toEqual(['Ver el detalle de Sierra de Madrid', 'Ver el detalle de Vuelta al embalse']);
    expect(screen.getByText(`${formatRideDate(rides[1].date, 'short')} · MT-07`)).toBeOnTheScreen();
    expect(screen.getByText('1.280 km')).toBeOnTheScreen();
    expect(screen.getByText('02:05:12')).toBeOnTheScreen();
    // A motorcycle no longer in the garage is just left out.
    expect(screen.getByText(formatRideDate(rides[0].date, 'short'))).toBeOnTheScreen();
    expect(screen.getByText('4,2 km')).toBeOnTheScreen();
    // Only the ride with points has a drawn thumbnail.
    expect(screen.getAllByTestId('ride-thumbnail-path')).toHaveLength(1);
  });

  test('RESUMEN of this year opens Resumen anual', async () => {
    await render(<RidesScreen navigation={navigation} route={{ params: undefined }} />);
    await waitFor(() => expect(screen.getByLabelText(`Resumen anual ${thisYear}`)).toBeOnTheScreen());
    await fireEvent.press(screen.getByLabelText(`Resumen anual ${thisYear}`));
    expect(navigation.navigate).toHaveBeenCalledWith('YearSummary');
  });

  test('with no rides: zero totals and the empty message', async () => {
    rideStorage.getSavedRoutes.mockResolvedValue([]);
    await render(<RidesScreen navigation={navigation} route={{ params: undefined }} />);
    await waitFor(() => expect(screen.getByText('Aún no hay rodadas')).toBeOnTheScreen());
    expect(screen.getByLabelText('KM TOTALES: 0')).toBeOnTheScreen();
    expect(screen.getByLabelText('SALIDAS: 0')).toBeOnTheScreen();
    expect(screen.queryByText('TU HISTORIAL')).not.toBeOnTheScreen();
    expect(screen.queryByLabelText(/^Resumen anual/)).not.toBeOnTheScreen();
  });
});

describe('ride thumbnail', () => {
  test('fits the route in the box, north up, without stretching', () => {
    const path = rideThumbnailPath([point(40, -3), point(40.1, -3)], 64, 12);
    // A north–south line: same x, from the bottom (start, south) to the top.
    expect(path).toBe('M32.0 52.0 L32.0 12.0');
  });

  test('nothing to draw with fewer than two different points', () => {
    expect(rideThumbnailPath([], 64, 12)).toBeNull();
    expect(rideThumbnailPath([point(40, -3)], 64, 12)).toBeNull();
    expect(rideThumbnailPath([point(40, -3), point(40, -3)], 64, 12)).toBeNull();
  });

  test('a long ride is simplified to a few points', () => {
    const many = Array.from({ length: 5000 }, (_, index) => point(40 + index / 5000, -3 + Math.sin(index / 800) / 50));
    const commands = rideThumbnailPath(many, 64, 12).split(' L');
    expect(commands.length).toBeGreaterThan(3);
    expect(commands.length).toBeLessThan(60);
  });

  test('simplifying keeps the ends and the corners and drops points on a straight line', () => {
    const line = [{ x: 0, y: 0 }, { x: 1, y: 0.1 }, { x: 2, y: 0 }, { x: 2, y: 5 }];
    expect(simplifyPoints(line, 0.5)).toEqual([{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 5 }]);
  });
});

describe('ride formats', () => {
  test('dates: short for lists, long for the detail, with the year only when it is another one', () => {
    const now = new Date(2026, 11, 3);
    expect(formatRideDate(new Date(2026, 10, 28, 10).toISOString(), 'short', now)).toBe('sáb 28 nov');
    expect(formatRideDate(new Date(2026, 10, 28, 10).toISOString(), 'long', now)).toBe('Sábado 28 de noviembre');
    expect(formatRideDate(new Date(2025, 0, 5, 10).toISOString(), 'short', now)).toBe('dom 5 ene 2025');
    expect(formatRideDate(new Date(2025, 0, 5, 10).toISOString(), 'long', now)).toBe('Domingo 5 de enero de 2025');
    expect(formatRideDate('no es una fecha', 'short', now)).toBe('');
  });

  test('distance: one decimal below 10 km, whole km with thousands dots above', () => {
    expect(formatRideDistance(0)).toBe('0,0');
    expect(formatRideDistance(4.24)).toBe('4,2');
    expect(formatRideDistance(12.6)).toBe('13');
    expect(formatRideDistance(1284.2)).toBe('1.284');
  });
});

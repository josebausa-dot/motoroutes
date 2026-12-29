import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import YearSummaryScreen from '../src/screens/YearSummaryScreen';
import { formatChange, formatSaddleTime, summaryCells } from '../src/screens/components/rides/YearSummaryCard';
import { buildYearSummary, compareWithPreviousYear, percentChange, summaryYears } from '../src/utils/yearSummary';

jest.mock('../src/services/rideStorage', () => ({ getRideSummaries: jest.fn() }));
jest.mock('../src/services/maintenanceStorage', () => ({ getAllFuelLogs: jest.fn() }));
jest.mock('../src/services/motorcycleStorage', () => ({ getSavedMotorcycles: jest.fn() }));

const rideStorage = jest.requireMock('../src/services/rideStorage');
const maintenanceStorage = jest.requireMock('../src/services/maintenanceStorage');
const motorcycleStorage = jest.requireMock('../src/services/motorcycleStorage');

// Local dates, as the rider sees them.
const at = (year, month, day, hour = 10) => new Date(year, month, day, hour).toISOString();
const summary = (id, overrides) => ({
  id, name: `Salida ${id}`, date: at(2026, 4, 1), distanceKm: 100, durationSeconds: 3600,
  maxSpeedKmh: null, motorcycleId: null, maxLeanDeg: null, ...overrides,
});
const fuel = (date, liters, totalEuros, motorcycleId = 'mt07') => ({
  id: date, motorcycleId, date, liters, totalEuros, odometerKm: 0, station: '', fullTank: true,
});
const garage = [
  { id: 'mt07', brand: 'Yamaha', model: 'MT-07', year: 2021, plate: '', odometerKm: 0 },
  { id: 'tracer', brand: 'Yamaha', model: 'Tracer 9', year: 2023, plate: '', odometerKm: 0 },
];

const rides2026 = [
  summary('a', { date: at(2026, 2, 8), distanceKm: 210.4, durationSeconds: 3 * 3600, maxSpeedKmh: 142.6, motorcycleId: 'mt07', maxLeanDeg: 38.4 }),
  summary('b', { date: at(2026, 4, 2), distanceKm: 120, durationSeconds: 7200, maxSpeedKmh: 118, motorcycleId: 'tracer' }),
  summary('c', { date: at(2026, 4, 20), distanceKm: 130, durationSeconds: 7200, motorcycleId: 'tracer', maxLeanDeg: 41.8 }),
  // A motorcycle that is no longer in the garage: counts in the totals, never as "MOTO".
  summary('d', { date: at(2026, 6, 1), distanceKm: 400, durationSeconds: 5 * 3600, motorcycleId: 'sold' }),
];
const rides2025 = [summary('old', { date: at(2025, 8, 1), distanceKm: 430.2, durationSeconds: 6 * 3600 })];

describe('Resumen anual: cálculos', () => {
  test('a year: totals, the longest ride, records, best month, motorcycle and fuel', () => {
    const year = buildYearSummary(2026, [...rides2026, ...rides2025], [
      fuel(at(2026, 2, 8), 14.2, 24.5), fuel(at(2026, 4, 2), 16, 28.1, 'tracer'), fuel(at(2025, 11, 30), 10, 99),
    ], garage);
    expect(year).toMatchObject({ year: 2026, rides: 4, durationSeconds: 12 * 3600, maxSpeedKmh: 142.6, maxLeanDeg: 41.8 });
    expect(year.distanceKm).toBeCloseTo(860.4);
    expect(year.longest).toEqual({ name: 'Salida d', date: rides2026[3].date, distanceKm: 400 });
    expect(year.topMonth).toEqual({ month: 6, distanceKm: 400 });
    expect(year.topMotorcycle).toEqual({ id: 'tracer', name: 'Yamaha Tracer 9', distanceKm: 250, rides: 2 });
    expect(year.fuel.refuels).toBe(2);
    expect(year.fuel.euros).toBeCloseTo(52.6);
    expect(year.fuel.liters).toBeCloseTo(30.2);
  });

  test('a ride on 31 December at night counts in that year (local time)', () => {
    const late = summary('nochevieja', { date: at(2025, 11, 31, 23) });
    expect(buildYearSummary(2025, [late], [], []).rides).toBe(1);
    expect(buildYearSummary(2026, [late], [], []).rides).toBe(0);
  });

  test('missing data stays null, never 0', () => {
    const year = buildYearSummary(2025, rides2025, [], garage);
    expect(year).toMatchObject({ maxSpeedKmh: null, maxLeanDeg: null, topMotorcycle: null, fuel: null });
    const empty = buildYearSummary(2024, rides2025, [], garage);
    expect(empty).toMatchObject({ rides: 0, distanceKm: 0, longest: null, topMonth: null });
  });

  test('years with rides, newest first; the current one when there are none', () => {
    expect(summaryYears([...rides2025, ...rides2026])).toEqual([2026, 2025]);
    expect(summaryYears([], new Date(2027, 0, 5))).toEqual([2027]);
  });

  test('comparison with the year before, only when that year has rides', () => {
    const current = buildYearSummary(2026, rides2026, [], garage);
    const previous = buildYearSummary(2025, rides2025, [], garage);
    expect(compareWithPreviousYear(current, previous)).toEqual({
      previousYear: 2025, distanceKm: 100, rides: 300, durationSeconds: 100, fuelEuros: null,
    });
    expect(compareWithPreviousYear(previous, buildYearSummary(2024, [], [], []))).toBeNull();
    expect(percentChange(90, 100)).toBe(-10);
    expect(percentChange(5, 0)).toBeNull();
  });

  test('the card only shows figures that exist, and formats them', () => {
    const labels = summaryCells(buildYearSummary(2025, rides2025, [], garage)).map((cell) => cell.label);
    expect(labels).toEqual(['SALIDAS', 'EN MOTO', 'LA MÁS LARGA', 'MEJOR MES']);
    expect(formatSaddleTime(45 * 60)).toBe('45 min');
    expect(formatSaddleTime(3 * 3600 + 20 * 60)).toBe('3 h 20 min');
    expect(formatSaddleTime(37.4 * 3600)).toBe('37 h');
    expect(formatChange(12)).toBe('▲ 12 %');
    expect(formatChange(-8)).toBe('▼ 8 %');
    expect(formatChange(0)).toBe('= 0 %');
  });
});

describe('Resumen anual: pantalla', () => {
  const navigation = { goBack: jest.fn(), navigate: jest.fn() };

  beforeEach(() => {
    jest.clearAllMocks();
    rideStorage.getRideSummaries.mockResolvedValue([...rides2026, ...rides2025]);
    maintenanceStorage.getAllFuelLogs.mockResolvedValue([fuel(at(2026, 2, 8), 14.2, 24.5)]);
    motorcycleStorage.getSavedMotorcycles.mockResolvedValue(garage);
  });

  test('opens on the newest year with its card, details and the comparison; ‹ goes to the year before', async () => {
    await render(<YearSummaryScreen navigation={navigation} route={{ key: 'y', name: 'YearSummary' }} />);
    await waitFor(() => expect(screen.getByLabelText('860 kilómetros')).toBeOnTheScreen());
    expect(screen.getByText('RESUMEN 2026')).toBeOnTheScreen();
    expect(screen.getByLabelText('SALIDAS: 4')).toBeOnTheScreen();
    expect(screen.getByLabelText('EN MOTO: 12 h')).toBeOnTheScreen();
    expect(screen.getByLabelText('LA MÁS LARGA: 400 km')).toBeOnTheScreen();
    expect(screen.getByLabelText('VEL. MÁXIMA: 143 km/h')).toBeOnTheScreen();
    expect(screen.getByLabelText('INCLINACIÓN MÁX.: 42°')).toBeOnTheScreen();
    expect(screen.getByLabelText('MEJOR MES: Julio')).toBeOnTheScreen();
    expect(screen.getByLabelText('MOTO: Yamaha Tracer 9')).toBeOnTheScreen();
    expect(screen.getByLabelText('GASOLINA: 24,50 €')).toBeOnTheScreen();
    expect(screen.getByText('▲ 100 % KM VS 2025')).toBeOnTheScreen();
    expect(screen.getByText('FRENTE A 2025')).toBeOnTheScreen();
    expect(screen.getByLabelText('SALIDAS: ▲ 300 %')).toBeOnTheScreen();
    expect(screen.getByText(/^La más larga: «Salida d», 400 km/)).toBeOnTheScreen();
    expect(screen.getByLabelText('No hay años posteriores')).toBeDisabled();

    await fireEvent.press(screen.getByLabelText('Ver 2025'));
    expect(screen.getByText('RESUMEN 2025')).toBeOnTheScreen();
    expect(screen.getByLabelText('430 kilómetros')).toBeOnTheScreen();
    // 2024 has no rides: no comparison, and no figures without data.
    expect(screen.queryByText(/FRENTE A/)).not.toBeOnTheScreen();
    expect(screen.queryByText(/KM VS/)).not.toBeOnTheScreen();
    expect(screen.queryByLabelText(/^GASOLINA/)).not.toBeOnTheScreen();
    expect(screen.queryByLabelText(/^MOTO:/)).not.toBeOnTheScreen();
    expect(screen.getByLabelText('No hay años anteriores')).toBeDisabled();
  });

  test('the refuels and the garage are extras: without them the summary still shows', async () => {
    maintenanceStorage.getAllFuelLogs.mockRejectedValue(new Error('roto'));
    motorcycleStorage.getSavedMotorcycles.mockRejectedValue(new Error('roto'));
    await render(<YearSummaryScreen navigation={navigation} route={{ key: 'y', name: 'YearSummary' }} />);
    await waitFor(() => expect(screen.getByLabelText('860 kilómetros')).toBeOnTheScreen());
    expect(screen.queryByLabelText(/^GASOLINA/)).not.toBeOnTheScreen();
  });

  test('if the rides cannot be read, it says so and retries', async () => {
    rideStorage.getRideSummaries.mockRejectedValueOnce(new Error('roto'));
    await render(<YearSummaryScreen navigation={navigation} route={{ key: 'y', name: 'YearSummary' }} />);
    await waitFor(() => expect(screen.getByText('No se pudieron leer tus rodadas.')).toBeOnTheScreen());
    await fireEvent.press(screen.getByText('REINTENTAR'));
    await waitFor(() => expect(screen.getByLabelText('860 kilómetros')).toBeOnTheScreen());
  });

  test('without rides: the current year, empty', async () => {
    rideStorage.getRideSummaries.mockResolvedValue([]);
    await render(<YearSummaryScreen navigation={navigation} route={{ key: 'y', name: 'YearSummary' }} />);
    const year = new Date().getFullYear();
    await waitFor(() => expect(screen.getByText(`Sin salidas en ${year}`)).toBeOnTheScreen());
  });
});

describe('Resumen anual: COMPARTIR IMAGEN', () => {
  const { act } = require('@testing-library/react-native');
  const { captureRef } = jest.requireMock('react-native-view-shot');
  const Sharing = jest.requireMock('expo-sharing');
  const { shareCardWidth } = require('../src/screens/components/rides/useShareYearCard');
  const navigation = { goBack: jest.fn(), navigate: jest.fn() };
  const hidden = { includeHiddenElements: true };
  const layoutCopy = async () => {
    const copy = screen.getByTestId('year-summary-share-copy', hidden);
    expect(copy).toHaveStyle({ width: shareCardWidth() });
    await act(async () => copy.props.onLayout());
  };

  beforeEach(() => {
    jest.clearAllMocks();
    rideStorage.getRideSummaries.mockResolvedValue([...rides2026, ...rides2025]);
    maintenanceStorage.getAllFuelLogs.mockResolvedValue([]);
    motorcycleStorage.getSavedMotorcycles.mockResolvedValue(garage);
  });

  test('the image is drawn at 1080 px wide on any screen', () => {
    expect(shareCardWidth(3) * 3).toBe(1080);
    expect(shareCardWidth(2) * 2).toBe(1080);
  });

  test('captures a 1080 × 1350 PNG of the year and opens the share sheet', async () => {
    await render(<YearSummaryScreen navigation={navigation} route={{ key: 'y', name: 'YearSummary' }} />);
    await waitFor(() => expect(screen.getByText('COMPARTIR IMAGEN')).toBeOnTheScreen());
    await fireEvent.press(screen.getByText('COMPARTIR IMAGEN'));
    await layoutCopy();

    // iPhone: no GUARDAR EN GALERÍA, the share sheet already has «Guardar imagen».
    expect(screen.queryByText('GUARDAR EN GALERÍA')).not.toBeOnTheScreen();
    expect(captureRef).toHaveBeenCalledTimes(1);
    expect(captureRef.mock.calls[0][1]).toMatchObject({ format: 'png', result: 'tmpfile', width: 1080, height: 1350 });
    expect(Sharing.shareAsync).toHaveBeenCalledWith('file:///tmp/motoroutes-resumen.png', expect.objectContaining({ mimeType: 'image/png', UTI: 'public.png' }));
    // The hidden copy is gone once the image is ready.
    expect(screen.queryByTestId('year-summary-share-copy', hidden)).toBeNull();
  });

  test('if the image cannot be made, it says so and nothing is shared', async () => {
    captureRef.mockRejectedValueOnce(new Error('roto'));
    await render(<YearSummaryScreen navigation={navigation} route={{ key: 'y', name: 'YearSummary' }} />);
    await waitFor(() => expect(screen.getByText('COMPARTIR IMAGEN')).toBeOnTheScreen());
    await fireEvent.press(screen.getByText('COMPARTIR IMAGEN'));
    await layoutCopy();
    expect(screen.getByText('No se pudo preparar la imagen. Inténtalo de nuevo.')).toBeOnTheScreen();
    expect(Sharing.shareAsync).not.toHaveBeenCalled();
  });

  test('a year without rides has nothing to share', async () => {
    rideStorage.getRideSummaries.mockResolvedValue([]);
    await render(<YearSummaryScreen navigation={navigation} route={{ key: 'y', name: 'YearSummary' }} />);
    await waitFor(() => expect(screen.getByText(/^Sin salidas en/)).toBeOnTheScreen());
    expect(screen.queryByText('COMPARTIR IMAGEN')).not.toBeOnTheScreen();
  });
});

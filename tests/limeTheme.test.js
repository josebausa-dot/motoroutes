import { StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { colors, groupColors } from '../src/shared/theme';
import { RidesHeader } from '../src/screens/components/rides/RidesSections';
import { RideCard } from '../src/screens/components/rides/RideCard';
import { FuelAheadLine } from '../src/screens/components/tracker/FuelAheadLine';
import { TelemetryPanel } from '../src/screens/components/tracker/TelemetryPanel';
import { GroupCompanionsCard } from '../src/screens/components/tracker/GroupRideLiveUI';
import { RouteSummary } from '../src/screens/components/planner/PlannerStatus';
import { GroupRideCard } from '../src/screens/components/groupRides/GroupRideCard';
import { parseGroupRideRow } from '../src/services/groupRides/groupRideGuards';
import { WelcomeIntroStep } from '../src/screens/components/welcome/WelcomeSteps';
import { groupRideRow } from './helpers/groupRideRows';
import { GarageHeader } from '../src/screens/components/garage/GarageSections';
import { MotorcycleCard } from '../src/screens/components/garage/MotorcycleCard';
import { RideStats } from '../src/screens/components/rides/RideDetailPanels';
import { Speedometer } from '../src/screens/components/tracker/Speedometer';
import { HazardBanner } from '../src/screens/components/RoadHazardUI';
import { GroupAlertBanner } from '../src/screens/components/tracker/GroupRideLiveUI';

jest.mock('react-native-maps', () => require('./helpers/mapsMock'));
jest.mock('@react-native-async-storage/async-storage', () => require('./helpers/memoryStorage').asyncStorageMock);
jest.mock('expo-task-manager', () => ({ defineTask: () => {} }));

const color = (element) => StyleSheet.flatten(element.props.style).color;
const noop = () => {};

/** WCAG contrast ratio between two #RRGGBB colours. */
function contrast(first, second) {
  const luminance = (hex) => {
    const [r, g, b] = [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16) / 255)
      .map((channel) => (channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

describe('the lime of the data', () => {
  test('HUD: black base, orange action, lime data and route, white reading, metal structure; AA (4.5:1) everywhere', () => {
    expect(colors).toMatchObject({
      background: '#000000',
      panel: '#121614',
      metal: '#363D39',
      border: '#363D39',
      primary: '#FF591F',
      data: '#C9FF35',
      text: '#F5F6EF',
      textMuted: '#ABB3AE',
    });
    // No cyan and no blue-grey left: titles read in white, the route is lime data.
    expect(colors.title).toBe(colors.text);
    expect(colors.plannedRoute).toBe(colors.data);
    expect(JSON.stringify(colors)).not.toMatch(/00E5FF|CFE6EC|7FA3AE/i);
    for (const surface of [colors.background, colors.panel, colors.surface]) {
      for (const foreground of [colors.text, colors.textMuted, colors.title, colors.data, colors.primary]) {
        expect(contrast(foreground, surface)).toBeGreaterThanOrEqual(4.5);
      }
    }
    // Rounded, for the record: secondary text is the tightest and still over 7.5:1.
    expect(contrast(colors.textMuted, colors.surface)).toBeGreaterThan(7.5);
    // Black text on the orange buttons.
    expect(contrast(colors.onPrimary, colors.primary)).toBeGreaterThanOrEqual(4.5);
    expect(colors.textBright).toBe('#FFFFFF');
  });

  test('reads well on every dark surface, and dark text reads well on it (WCAG AAA: 7:1)', () => {
    for (const surface of [colors.background, colors.panel, colors.surface]) {
      expect(contrast(colors.data, surface)).toBeGreaterThan(7);
    }
    expect(contrast(colors.onData, colors.data)).toBeGreaterThan(7);
    // Lime and orange are told apart by more than colour: they are never the same.
    expect(colors.data).not.toBe(colors.primary);
    // No companion in a group ride is painted lime, which means "data".
    expect(groupColors).not.toContain(colors.data);
  });

  test('Rodadas: total km in lime, the number of rides in white; each ride its km in lime', async () => {
    await render(<RidesHeader rideCount={27} totalDistanceKm={1284} error={null} onRetry={noop} />);
    expect(color(screen.getByText('1.284'))).toBe(colors.data);
    expect(color(screen.getByText('27'))).toBe(colors.text);

    const ride = { id: 'r1', name: 'Sierra de Madrid', points: [], distanceKm: 128, durationSeconds: 7512, date: '2026-11-29T09:00:00.000Z' };
    await render(<RideCard ride={ride} motorcycleModel="MT-07" onOpenDetail={noop} />);
    expect(screen.getByText('128 km')).toBeOnTheScreen();
    expect(color(screen.getByText('128 km'))).toBe(colors.data);
    expect(color(screen.getByText(' km'))).toBe(colors.textMuted);
  });

  test('Salida: the kilometres in lime, the time in white; the next fuel station its number in lime', async () => {
    await render(
      <TelemetryPanel
        size={180}
        speedKmh={92}
        distanceKm={42.5}
        durationSeconds={3600}
        status="recording"
        hasGps
        motorcycle={null}
      />,
    );
    expect(color(screen.getByText('42,5'))).toBe(colors.data);
    expect(color(screen.getByText('01:00:00'))).toBe(colors.text);

    const fuel = { next: { distanceKm: 12, station: { id: 'g1' } }, upcoming: [] };
    await render(<FuelAheadLine fuel={fuel} speedKmh={80} />);
    expect(screen.getByText('Próxima gasolinera: 12 km')).toBeOnTheScreen();
    expect(color(screen.getByText('12'))).toBe(colors.data);
  });

  test('Planificar: km and time of the route in lime', async () => {
    const route = { distanceKm: 128, estimatedMinutes: 135, turnCount: 12, coordinates: [] };
    await render(<RouteSummary route={route} routeStyleLabel="Curvas" waypointCount={0} hint="" poiSummary={null} onOpenPoiList={noop} onSave={noop} onStart={noop} />);
    expect(color(screen.getByText('128'))).toBe(colors.data);
    expect(color(screen.getByText('2 h 15 min'))).toBe(colors.data);
  });

  test('Quedadas: the day, "N van" and VOY in lime; in the group ride, the % and the group', async () => {
    const ride = parseGroupRideRow(groupRideRow());
    await render(<GroupRideCard ride={ride} userId="user-1" busy={false} onOpen={noop} onRespond={noop} />);
    const day = String(new Date(ride.startsAt).getDate());
    expect(color(screen.getByText(day, { includeHiddenElements: true }))).toBe(colors.data);
    expect(color(screen.getByText('2 VAN / SALIDA EN GRUPO'))).toBe(colors.data);
    expect(color(screen.getByText('VOY'))).toBe(colors.data);

    const row = (userId, name, percent, detail, state = 'ok') => ({
      userId, name, isMe: false, color: groupColors[0], state, rank: 1, percent, toFirstMeters: 0, toLastMeters: 0, detail,
    });
    await render(
      <GroupCompanionsCard
        rows={[row('u2', 'Carlos', 42, 'en cabeza'), row('u3', 'Ana', 30, 'descolgado · 2,5 km', 'behind')]}
        riders={3}
        summary={{ hasRoute: true, spanMeters: 2500, spreadMeters: null }}
        speedKmh={60}
        onViewGroup={noop}
        onLeave={noop}
      />,
    );
    // The figures (the % and the group) in lime; where they are in grey; an alert in its own colour.
    expect(color(screen.getByText('42%'))).toBe(colors.data);
    expect(color(screen.getByText('GRUPO · 3 MOTOS · 2,5 KM CABEZA–COLA'))).toBe(colors.data);
    expect(color(screen.getByText('en cabeza'))).toBe(colors.textMuted);
    expect(color(screen.getByText('descolgado · 2,5 km'))).toBe(colors.warningText);
    expect(screen.getByLabelText('Carlos: 42 % de la ruta, en cabeza')).toBeOnTheScreen();
  });

  test('Bienvenida: the HUD label and the 01–03 numbers in lime; EMPEZAR stays orange', async () => {
    await render(<WelcomeIntroStep progress={null} onNext={noop} />);
    expect(color(screen.getByText('BIENVENIDA'))).toBe(colors.data);
    for (const number of ['01', '02', '03']) {
      expect(color(screen.getByText(number, { includeHiddenElements: true }))).toBe(colors.data);
    }
    expect(color(screen.getByText('EMPEZAR'))).toBe(colors.onPrimary);
  });
});

describe('titles and names in reading white, figures in lime or white; pure white only in the Salida notices', () => {
  test('Garaje and Rodadas titles, the motorcycle and ride names in the title colour; the figures that are not lime in reading white', async () => {
    await render(<GarageHeader count={2} />);
    expect(color(screen.getByText('Garaje'))).toBe(colors.title);
    // The count goes in the HUD label, in lime like the other labels.
    expect(color(screen.getByText('INVENTARIO / 2 MOTOS'))).toBe(colors.data);

    const motorcycle = { id: 'm1', brand: 'Yamaha', model: 'Tracer 9', year: 2023, plate: '5678KPR', odometerKm: 6150 };
    await render(<MotorcycleCard motorcycle={motorcycle} index={1} inUse={false} onOpen={noop} />);
    expect(color(screen.getByText('Tracer 9'))).toBe(colors.title);
    // Its odometer is a figure: lime, as in Figma "Garaje · Inventario".
    expect(color(screen.getByText('6.150'))).toBe(colors.data);
    // The plate in pure white, to read it in the sun.
    expect(color(screen.getByText('5678KPR'))).toBe(colors.textBright);

    await render(<RidesHeader rideCount={27} totalDistanceKm={1284} error={null} onRetry={noop} />);
    expect(color(screen.getByText('Rodadas'))).toBe(colors.title);
    expect(color(screen.getByText('27'))).toBe(colors.text);

    const ride = { id: 'r1', name: 'Sierra de Madrid', points: [], distanceKm: 128, durationSeconds: 7512, maxSpeedKmh: 118, date: '2026-11-29T09:00:00.000Z' };
    await render(<RideCard ride={ride} motorcycleModel="MT-07" onOpenDetail={noop} />);
    expect(color(screen.getByText('Sierra de Madrid'))).toBe(colors.title);
    await render(<RideStats ride={ride} />);
    expect(color(screen.getByText('128 km'))).toBe(colors.data);
    expect(color(screen.getByText('02:05:12'))).toBe(colors.text);
    expect(color(screen.getByText('61 km/h'))).toBe(colors.text);
  });

  test('Quedadas: the name of the group ride in the title colour', async () => {
    const ride = parseGroupRideRow(groupRideRow());
    await render(<GroupRideCard ride={ride} userId="user-1" busy={false} onOpen={noop} onRespond={noop} />);
    expect(color(screen.getByText('Ruta de los puertos'))).toBe(colors.title);
  });

  test('Salida: the big speed, the hazard notice, the fuel line and the group notice stay pure white', async () => {
    await render(<Speedometer size={180} speedKmh={92} />);
    expect(color(screen.getByText('92'))).toBe(colors.textBright);

    const hazard = { id: 'h1', type: 'gravel', title: 'Gravilla', latitude: 40, longitude: -4, createdAt: '2026-12-01T10:00:00.000Z' };
    await render(<HazardBanner hazard={hazard} distance={180} busy={false} onConfirm={noop} onRemove={noop} />);
    expect(color(screen.getByText('Gravilla · 180 m'))).toBe(colors.textBright);
    expect(color(screen.getByText('Ya no está'))).toBe(colors.textBright);

    await render(<FuelAheadLine fuel={{ next: { distanceKm: 12, station: { id: 'g1' } }, upcoming: [] }} speedKmh={80} />);
    expect(color(screen.getByText('Próxima gasolinera: 12 km'))).toBe(colors.textBright);

    await render(<GroupAlertBanner alert={{ key: 'a', text: 'Ana se ha parado · 1,2 km detrás' }} />);
    expect(color(screen.getByText('Ana se ha parado · 1,2 km detrás'))).toBe(colors.textBright);
  });
});

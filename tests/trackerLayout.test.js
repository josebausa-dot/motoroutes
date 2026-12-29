import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo, Alert, Linking, Platform, StyleSheet } from 'react-native';
import { getActivePlannedRoute, setActivePlannedRoute } from '../src/hooks/useActivePlannedRoute';
import TrackerScreen from '../src/screens/TrackerScreen';
import { driveMapHeight } from '../src/screens/components/tracker/trackerLayout';
import { colors, fonts } from '../src/shared/theme';

jest.mock('@react-native-async-storage/async-storage', () => require('./helpers/memoryStorage').asyncStorageMock);
jest.mock('react-native-maps', () => require('./helpers/mapsMock'));
// The next petrol station never reaches the network here: its list just never arrives.
jest.mock('../src/services/routePoiStorage', () => ({ getRoutePois: () => new Promise(() => {}) }));
jest.mock('react-native/Libraries/Modal/Modal', () => {
  const { createElement } = require('react');
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: ({ visible, children, onDismiss, onRequestClose }) =>
      createElement(View, { testID: 'modal', visible, onDismiss, onRequestClose }, visible ? children : null),
  };
});
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => globalThis.__salida.window,
}));
jest.mock('@react-navigation/native', () => ({
  useFocusEffect: (effect) => require('react').useEffect(effect, [effect]),
  useIsFocused: () => globalThis.__salida.focused,
}));
jest.mock('@react-navigation/bottom-tabs', () => ({ useBottomTabBarHeight: () => 122 }));
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));
jest.mock('expo-keep-awake', () => ({
  activateKeepAwakeAsync: async (tag) => { globalThis.__salida.keepAwake.push(['on', tag]); },
  deactivateKeepAwake: async (tag) => { globalThis.__salida.keepAwake.push(['off', tag]); },
}));
jest.mock('../src/components/LocationProvider', () => ({
  useLocation: () => globalThis.__salida.location,
  useLocationUpdates: (active) => { globalThis.__salida.liveLocation.push(active); },
}));
jest.mock('../src/components/RouteAttribution', () => ({
  RouteAttribution: () => require('react').createElement(require('react-native').View, { testID: 'route-attribution' }),
}));
jest.mock('../src/hooks/useRouteTracker', () => ({ useRouteTracker: () => globalThis.__salida.tracker }));
jest.mock('../src/hooks/useRoadHazards', () => ({ useRoadHazards: () => globalThis.__salida.hazards }));
jest.mock('../src/screens/components/RoadHazardUI', () => {
  const { createElement } = require('react');
  const { View } = require('react-native');
  return {
    HazardMarkers: () => null,
    HazardBanner: (props) => createElement(View, { ...props, testID: 'hazard-banner' }),
    ReportHazardModal: (props) => createElement(View, { ...props, testID: 'report-hazard-modal' }),
  };
});
jest.mock('../src/services/backgroundLocation', () => ({
  requestRideBackgroundPermission: async () => globalThis.__salida.backgroundGranted,
  setContinuousRideUpdates: () => {},
  subscribeToRideLocations: () => () => {},
}));
jest.mock('../src/services/motorcycleStorage', () => ({
  getSavedMotorcycles: async () => globalThis.__salida.motorcycles,
  getActiveMotorcycleId: async () => globalThis.__salida.activeMotorcycleId ?? null,
  setActiveMotorcycleId: async (id) => { globalThis.__salida.activeMotorcycleId = id; },
  addMotorcycleDistance: async (id, km) => { globalThis.__salida.odometerCalls.push([id, km]); return true; },
}));
// The lean: the setting and a sensor whose readings the test sets (no motion sensor in Jest).
jest.mock('../src/services/leanSettingsStorage', () => ({
  getLeanMeasuringEnabled: async () => globalThis.__salida.leanEnabled,
  setLeanMeasuringEnabled: async (enabled) => { globalThis.__salida.leanSaved.push(enabled); },
}));
jest.mock('../src/services/leanSensor', () => ({
  getLeanSnapshot: () => globalThis.__salida.lean,
  subscribeToLean: (listener) => { globalThis.__salida.leanListener = listener; return () => {}; },
  startLeanSensor: async () => { globalThis.__salida.leanSensor.push('start'); },
  stopLeanSensor: () => { globalThis.__salida.leanSensor.push('stop'); },
}));
jest.mock('../src/services/rideStorage', () => ({
  getUnsavedRide: async () => null,
  discardRide: async (id) => { globalThis.__salida.discards.push(id); },
  getSavedRoute: async (id) => globalThis.__salida.savedRoutes.find((saved) => saved.id === id) ?? null,
  saveRoute: async (ride) => { globalThis.__salida.savedRides.push(ride); return globalThis.__salida.saveResult; },
}));

const flat = (style) => StyleSheet.flatten(style) ?? {};
const finishedRide = (overrides = {}) => ({
  id: 'one', name: 'Ruta', distanceKm: 12.34, durationSeconds: 300, date: new Date().toISOString(),
  points: [{ latitude: 40, longitude: -3, timestamp: 1, speed: 0 }], ...overrides,
});

/** Renders Salida with a fake ride tracker whose status the test changes. */
async function renderSalida({
  height = 852, width = 393, platform = 'ios', plannedRoute = null, savedRideId, odometerFailed, focused = true,
  backgroundGranted = true, motorcycles = [], savedRoutes = [], activeMotorcycleId = null, leanEnabled = false,
  lean = { status: 'off', leanDeg: null, maxLeftDeg: 0, maxRightDeg: 0 },
} = {}) {
  // The planned route Salida follows comes from the shared store, not from params.
  setActivePlannedRoute(plannedRoute);
  jest.replaceProperty(Platform, 'OS', platform);
  const state = {
    window: { height, width },
    activeMotorcycleId,
    focused,
    backgroundGranted,
    motorcycles,
    savedRoutes,
    savedRides: [],
    odometerCalls: [],
    discards: [],
    liveLocation: [],
    keepAwake: [],
    leanEnabled,
    lean,
    leanSaved: [],
    leanSensor: [],
    leanListener: null,
    location: { location: { coords: { latitude: 40, longitude: -3 } }, status: 'ready', error: null, retry: jest.fn() },
    tracker: {
      status: 'idle', currentSpeedKmh: 82, points: [], distanceKm: 12.34, durationSeconds: 300, error: null,
      completedRoute: null,
      start: jest.fn(), pause: jest.fn(), resume: jest.fn(),
      finish: jest.fn(() => finishedRide()),
    },
    hazards: {
      hazards: [], alert: null, loaded: true, busy: false, error: null,
      confirm: jest.fn(), remove: jest.fn(), report: async () => true, retryLoad: jest.fn(),
    },
  };
  globalThis.__salida = state;
  const route = { key: 'TrackerHome', name: 'TrackerHome', params: { savedRideId, odometerFailed } };
  const navigation = {
    setParams: jest.fn((params) => Object.assign(route.params, params)),
    navigate: jest.fn(),
  };
  const element = () => <TrackerScreen navigation={navigation} route={{ ...route, params: { ...route.params } }} />;
  const result = await render(element());
  return { state, route, navigation, rerender: () => result.rerender(element()) };
}

/** Host elements matching a predicate, searched from the root. */
function findHosts(predicate, node = screen.root, found = []) {
  if (predicate(node)) found.push(node);
  for (const child of node.children ?? []) if (typeof child === 'object') findHosts(predicate, child, found);
  return found;
}
const press = (label) => fireEvent.press(screen.getByLabelText(label));
const pressText = (text) => fireEvent.press(screen.getByText(text));
/** Saving happens in the SaveRide screen (P2.1): Salida only navigates there with the ride ID. */
const saveScreenCalls = (salida) => salida.navigation.navigate.mock.calls.filter(([name]) => name === 'SaveRide');
const plannedLines = (plannedRoute) =>
  screen.queryAllByTestId('polyline').filter((line) => line.props.coordinates === plannedRoute.routeCoordinates);

let alertSpy;
beforeEach(() => {
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
  // Reduce Motion: no start sweep of the speedometer, so the segments show the real speed.
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
});
afterEach(() => jest.restoreAllMocks());
const lastAlert = () => {
  const [title, , buttons] = alertSpy.mock.calls.at(-1);
  return { title, buttons };
};
const pressAlertButton = (text) => act(async () => {
  lastAlert().buttons.find((button) => button.text === text).onPress?.();
});

test('removing a planned route clears its map line without stopping recording', async () => {
  const plannedRoute = { routeCoordinates: [{ latitude: 40, longitude: -3 }, { latitude: 41, longitude: -4 }] };
  const salida = await renderSalida({ plannedRoute });
  salida.state.tracker.status = 'recording';
  await salida.rerender();
  expect(plannedLines(plannedRoute)).toHaveLength(1);
  await press('Quitar ruta');
  await salida.rerender();
  expect(screen.queryByLabelText('Quitar ruta')).not.toBeOnTheScreen();
  expect(plannedLines(plannedRoute)).toHaveLength(0);
  expect(getActivePlannedRoute()).toBeNull();
  expect(salida.state.tracker.status).toBe('recording');
});

describe('HUD layout (Figma "Salida · Grabando" and "Salida · Lista")', () => {
  const hasStyle = (root, match) => findHosts((node) => {
    const style = flat(node.props.style);
    return Object.entries(match).every(([key, value]) => style[key] === value);
  }, root).length > 0;

  test('in a column: MR // 01 header with SALIDA, the map in a HUD panel, telemetry and buttons, 16 pt from the edges', async () => {
    for (const [width, height, size] of [[393, 852, 176], [430, 932, 176], [375, 812, 170], [375, 667, 140], [320, 568, 120]]) {
      await renderSalida({ width, height });
      expect(screen.getByRole('header')).toHaveTextContent('SALIDA');
      expect(screen.getByText('MR // 01')).toBeOnTheScreen();
      expect(screen.getByText('COCKPIT / LISTO')).toBeOnTheScreen();
      // The map is inside its panel, which takes the room the rest leaves.
      const mapPanel = screen.getByTestId('salida-map-panel');
      expect(findHosts((node) => node.props.testID === 'map', mapPanel)).toHaveLength(1);
      expect(flat(mapPanel.props.style)).toMatchObject({ flex: 1, overflow: 'hidden' });
      expect(flat(mapPanel.parent.props.style)).toMatchObject({ flex: 1, paddingHorizontal: 16 });
      // Narrow or low iPhones get a smaller speedometer (and title on low ones).
      expect(flat(screen.getByLabelText('Velocidad 82 kilómetros por hora').props.style).width).toBe(size);
      expect(flat(screen.getByText('SALIDA').props.style).fontSize).toBe(height < 750 ? 40 : 56);
    }
  });

  test('the header says what Salida is doing', async () => {
    const salida = await renderSalida();
    salida.state.tracker.status = 'recording';
    await salida.rerender();
    // Driving mode: one thin line instead of the header.
    expect(screen.getByTestId('drive-status-line')).toHaveTextContent('GRABANDO · 00:05:00');
    expect(screen.queryByText('MR // 01')).not.toBeOnTheScreen();
    salida.state.tracker.status = 'paused';
    await salida.rerender();
    expect(screen.getByText('COCKPIT / PAUSA')).toBeOnTheScreen();
    salida.state.tracker.status = 'idle';
    Object.assign(salida.state.location, { location: null, status: 'error', error: 'GPS no disponible' });
    await salida.rerender();
    expect(screen.getByText('COCKPIT / SIN GPS')).toBeOnTheScreen();
    expect(screen.getByLabelText('Sin señal de GPS')).toHaveTextContent('SIN GPS');
  });

  test('square 48 pt HUD buttons over the map: controls, centre and hazard together on the right', async () => {
    await renderSalida();
    for (const label of ['Abrir controles de salida', 'Centrar mapa en mi ubicación', 'Reportar peligro']) {
      expect(hasStyle(screen.getByLabelText(label), { width: 48, height: 48 })).toBe(true);
    }
    expect(screen.getByLabelText('Reportar peligro').parent).toBe(screen.getByLabelText('Centrar mapa en mi ubicación').parent);
    expect(screen.getByLabelText('Abrir controles de salida').parent).toBe(screen.getByLabelText('Reportar peligro').parent);
  });

  test('speed in Barlow Condensed, the biggest text; the 30 segments light up to 200 km/h', async () => {
    const salida = await renderSalida();
    const speed = flat(screen.getByText('82').props.style);
    expect(speed).toMatchObject({ fontFamily: fonts.figures, color: colors.textBright });
    const sizes = findHosts((node) => node.type === 'Text').map((node) => flat(node.props.style).fontSize ?? 0);
    expect(Math.max(...sizes)).toBe(speed.fontSize);
    expect(screen.getByText('KM/H')).toBeOnTheScreen();
    const lit = () => screen.queryAllByTestId('speedometer-segment-lit');
    await waitFor(() => expect(lit()).toHaveLength(12));
    expect(lit().length + screen.queryAllByTestId('speedometer-segment').length).toBe(30);
    salida.state.tracker.currentSpeedKmh = 0;
    await salida.rerender();
    expect(lit()).toHaveLength(0);
    salida.state.tracker.currentSpeedKmh = 250;
    await salida.rerender();
    expect(lit()).toHaveLength(30);
  });

  test('recording: PAUSAR (orange) and FIN in a compact row; paused: DISTANCIA in lime, TIEMPO and 56 pt buttons', async () => {
    const salida = await renderSalida();
    salida.state.tracker.status = 'recording';
    await salida.rerender();
    const pause = screen.getByLabelText('Pausar ruta');
    const finish = screen.getByLabelText('Finalizar ruta');
    expect(pause).toHaveTextContent('PAUSAR');
    expect(finish).toHaveTextContent('FIN');
    expect(pause.parent).toBe(finish.parent);
    for (const button of [pause, finish]) expect(hasStyle(button, { height: 48 })).toBe(true);
    // PAUSAR is the orange action (black text on it); FIN the secondary one.
    expect(flat(screen.getByText('PAUSAR').props.style).color).toBe(colors.onPrimary);
    expect(flat(screen.getByText('FIN').props.style).color).toBe(colors.text);
    salida.state.tracker.status = 'paused';
    await salida.rerender();
    expect(flat(screen.getByText('12,3').props.style)).toMatchObject({ color: colors.data, fontFamily: fonts.figures });
    expect(flat(screen.getByText('00:05:00').props.style).color).toBe(colors.text);
    expect(screen.getByLabelText('distancia: 12,3 km')).toBeOnTheScreen();
    expect(screen.getByLabelText('Reanudar ruta')).toHaveTextContent('SEGUIR');
    for (const label of ['Reanudar ruta', 'Finalizar ruta']) expect(hasStyle(screen.getByLabelText(label), { height: 56 })).toBe(true);
  });

  test('not recording (Figma "Salida · Lista"): INICIAR and the motorcycle button, MOTO ACTIVA below the telemetry', async () => {
    const yamaha = { id: 'm2', brand: 'Yamaha', model: 'MT-07', year: 2021, plate: '', odometerKm: 18420 };
    await renderSalida({ motorcycles: [yamaha] });
    await waitFor(() => expect(screen.getByText('MT-07')).toBeOnTheScreen());
    expect(screen.getByText('MOTO ACTIVA / MT-07')).toBeOnTheScreen();
    expect(screen.getByText('01 / LISTO PARA SALIR')).toBeOnTheScreen();
    expect(screen.getByLabelText('Iniciar ruta')).toHaveTextContent('INICIAR');
    expect(hasStyle(screen.getByLabelText('Iniciar ruta'), { height: 56 })).toBe(true);
    await press('Moto: Yamaha MT-07. Cambiar moto');
    expect(screen.getByText('Controles de salida')).toBeOnTheScreen();
  });

  test('with an empty garage: "SIN MOTO" goes to Garaje', async () => {
    const salida = await renderSalida();
    await waitFor(() => expect(screen.getByText('SIN MOTO')).toBeOnTheScreen());
    await press('Sin moto. Añadir en Garaje');
    expect(salida.navigation.navigate).toHaveBeenCalledWith('Garaje', { screen: 'GarageList' });
    expect(screen.queryByText('Controles de salida')).not.toBeOnTheScreen();
  });

  test('status: LISTO when ready, GRABANDO in the line above the map while recording, PAUSADO while paused', async () => {
    const salida = await renderSalida();
    expect(screen.getByLabelText('Listo para salir')).toHaveTextContent('LISTO');
    salida.state.tracker.status = 'recording';
    await salida.rerender();
    expect(screen.getByLabelText('Grabando salida. Tiempo 00:05:00')).toHaveTextContent('GRABANDO · 00:05:00');
    expect(screen.queryByLabelText('Grabando salida')).not.toBeOnTheScreen();
    salida.state.tracker.status = 'paused';
    await salida.rerender();
    expect(screen.getByLabelText('Salida en pausa')).toHaveTextContent('PAUSADO');
    salida.state.tracker.status = 'idle';
    Object.assign(salida.state.location, { location: null, status: 'error', error: 'GPS no disponible' });
    await salida.rerender();
    // Without GPS there is no LISTO: the banner explains the problem.
    expect(screen.queryByText('LISTO')).not.toBeOnTheScreen();
  });

  test('errors are 15 pt or more with an icon, and a GPS error retries from the banner', async () => {
    const salida = await renderSalida();
    Object.assign(salida.state.location, { location: null, status: 'error', error: 'GPS no disponible' });
    await salida.rerender();
    expect(flat(screen.getByText('GPS no disponible').props.style).fontSize).toBeGreaterThanOrEqual(15);
    const banner = screen.getByLabelText('GPS no disponible Reintentar GPS');
    expect(findHosts((node) => node.props.testID === 'icon-alert-circle-outline', banner)).toHaveLength(1);
    await fireEvent.press(banner);
    expect(salida.state.location.retry).toHaveBeenCalledTimes(1);
  });

  test('an unsaved ride can be saved straight from the map', async () => {
    const salida = await renderSalida();
    salida.state.tracker.status = 'recording';
    await salida.rerender();
    await press('Finalizar ruta');
    expect(saveScreenCalls(salida)).toEqual([['SaveRide', { rideId: 'one' }]]);
    salida.state.tracker.status = 'idle';
    await salida.rerender();
    // Closing SaveRide with "Ahora no" leaves the ride pending: the map offers it again.
    await press('Guardar la última salida');
    expect(saveScreenCalls(salida)).toHaveLength(2);
  });
});

test('hazard banner appears only for an active alert and retains its actions', async () => {
  const salida = await renderSalida();
  expect(screen.queryByTestId('hazard-banner')).not.toBeOnTheScreen();
  salida.state.hazards.alert = { hazard: { id: 'radar' }, distance: 499 };
  await salida.rerender();
  const banner = screen.getByTestId('hazard-banner');
  expect(banner.props.distance).toBe(499);
  await act(async () => {
    banner.props.onConfirm();
    banner.props.onRemove();
  });
  expect(salida.state.hazards.confirm).toHaveBeenCalledWith('radar');
  expect(salida.state.hazards.remove).toHaveBeenCalledWith('radar');
});

test('compact controls preserve starting, pausing, resuming and finishing into SaveRide', async () => {
  const salida = await renderSalida();
  const { tracker } = salida.state;
  await press('Iniciar ruta');
  await waitFor(() => expect(tracker.start).toHaveBeenCalled());
  tracker.status = 'recording';
  await salida.rerender();
  await press('Pausar ruta');
  expect(tracker.pause).toHaveBeenCalled();
  tracker.status = 'paused';
  await salida.rerender();
  await press('Reanudar ruta');
  expect(tracker.resume).toHaveBeenCalled();
  await press('Finalizar ruta');
  expect(saveScreenCalls(salida)).toEqual([['SaveRide', { rideId: 'one' }]]);
});

test('P2.1: the controls dialog no longer chains a save dialog (no onDismiss trick)', async () => {
  const salida = await renderSalida();
  salida.state.tracker.status = 'recording';
  await salida.rerender();
  await press('Finalizar ruta');
  salida.state.tracker.status = 'idle';
  await salida.rerender();
  await press('Abrir controles de salida');
  expect(screen.getByText('Controles de salida')).toBeOnTheScreen();
  expect(screen.queryByText('Guardar última ruta')).not.toBeOnTheScreen();
  expect(screen.getAllByTestId('modal').every((modal) => !modal.props.onDismiss)).toBe(true);
});

test('GPS failures remain visible and retryable, and reporting still opens', async () => {
  const salida = await renderSalida();
  Object.assign(salida.state.location, { location: null, status: 'error', error: 'GPS no disponible' });
  await salida.rerender();
  expect(screen.getByLabelText('Iniciar ruta')).toBeDisabled();
  expect(screen.getByText('GPS no disponible')).toBeOnTheScreen();
  await press('Abrir controles de salida');
  await pressText('Reintentar GPS');
  expect(salida.state.location.retry).toHaveBeenCalled();
  await press('Reportar peligro');
  expect(screen.getByTestId('report-hazard-modal').props.visible).toBe(true);
});

test('starting with an unsaved ride asks to save it, discard it or cancel', async () => {
  const salida = await renderSalida();
  const { tracker } = salida.state;
  const expectStartAlert = () => {
    expect(lastAlert().title).toBe('Salida anterior sin guardar');
    expect(lastAlert().buttons.map((button) => button.text)).toEqual(['Guardar la anterior', 'Descartarla', 'Cancelar']);
  };
  tracker.status = 'recording';
  await salida.rerender();
  await press('Finalizar ruta');
  tracker.status = 'idle';
  await salida.rerender();

  await press('Iniciar ruta');
  expectStartAlert();
  await pressAlertButton('Cancelar');
  expect(tracker.start).not.toHaveBeenCalled();
  expect(saveScreenCalls(salida)).toHaveLength(1);

  await press('Iniciar ruta');
  await pressAlertButton('Guardar la anterior');
  expect(tracker.start).not.toHaveBeenCalled();
  expect(saveScreenCalls(salida)).toEqual([['SaveRide', { rideId: 'one' }], ['SaveRide', { rideId: 'one' }]]);

  await press('Iniciar ruta');
  await pressAlertButton('Descartarla');
  await waitFor(() => expect(tracker.start).toHaveBeenCalledTimes(1));
  expect(salida.state.discards).toEqual(['one']);

  const alerts = alertSpy.mock.calls.length;
  await press('Iniciar ruta');
  await waitFor(() => expect(tracker.start).toHaveBeenCalledTimes(2));
  expect(alertSpy.mock.calls.length).toBe(alerts);
});

describe('back from SaveRide (savedRideId)', () => {
  const savedRide = {
    id: 'one', name: 'Puerto', points: [{ latitude: 39, longitude: -2 }, { latitude: 39.1, longitude: -2.1 }],
    distanceKm: 42, durationSeconds: 3600, date: '2026-01-01T10:00:00.000Z',
  };

  test('shows the saved ride, clears the pending one and the param', async () => {
    const salida = await renderSalida({ savedRoutes: [savedRide] });
    salida.state.tracker.status = 'recording';
    await salida.rerender();
    await press('Finalizar ruta');
    salida.state.tracker.status = 'idle';
    await salida.rerender();
    expect(screen.getByLabelText('Guardar la última salida')).toBeOnTheScreen();

    Object.assign(salida.route.params, { savedRideId: 'one' });
    await salida.rerender();
    expect(salida.navigation.setParams).toHaveBeenCalledWith({ savedRideId: undefined, odometerFailed: undefined });
    // The saved ride is drawn on the map.
    await waitFor(() => expect(
      screen.getAllByTestId('polyline').some((line) => line.props.coordinates === savedRide.points),
    ).toBe(true));
    expect(screen.queryByLabelText('Guardar la última salida')).not.toBeOnTheScreen();
  });

  test('warns when the km could not be added to the motorcycle', async () => {
    await renderSalida({ savedRoutes: [savedRide], savedRideId: 'one', odometerFailed: true });
    expect(screen.getByText(/no se pudieron sumar sus km/)).toBeOnTheScreen();
  });

  test('B1 cannot happen: Salida has no param to open an old ride', async () => {
    const salida = await renderSalida();
    expect(Object.keys(salida.route.params)).toEqual(['savedRideId', 'odometerFailed']);
  });
});

describe('"Always" location at Iniciar (P1.1)', () => {
  test('records in the background when granted', async () => {
    const salida = await renderSalida({ backgroundGranted: true });
    await press('Iniciar ruta');
    await waitFor(() => expect(salida.state.tracker.start).toHaveBeenCalledWith({ background: true, motorcycleId: null }));
    expect(alertSpy).not.toHaveBeenCalled();
  });

  test('without it the rider can cancel, open Settings or record only in the foreground', async () => {
    const salida = await renderSalida({ backgroundGranted: false });
    const answer = async (text) => {
      await press('Iniciar ruta');
      await waitFor(() => expect(lastAlert().title).toBe('Grabación solo con la app abierta'));
      expect(lastAlert().buttons.map((button) => button.text)).toEqual(['Cancelar', 'Abrir Ajustes', 'Grabar igualmente']);
      await pressAlertButton(text);
    };
    await answer('Cancelar');
    expect(salida.state.tracker.start).not.toHaveBeenCalled();
    await answer('Abrir Ajustes');
    expect(Linking.openSettings).toHaveBeenCalledTimes(1);
    expect(salida.state.tracker.start).not.toHaveBeenCalled();
    await answer('Grabar igualmente');
    expect(salida.state.tracker.start).toHaveBeenCalledWith({ background: false, motorcycleId: null });
  });
});

test('P1.4: GPS and screen stay on only while Salida is visible or a ride is recording', async () => {
  const salida = await renderSalida();
  const { state } = salida;
  const kinds = () => state.keepAwake.map(([kind]) => kind);
  expect(state.liveLocation.at(-1)).toBe(true);
  await waitFor(() => expect(kinds()).toEqual(['on']));

  state.focused = false;
  await salida.rerender();
  expect(state.liveLocation.at(-1)).toBe(false);
  await waitFor(() => expect(kinds()).toEqual(['on', 'off']));

  state.tracker.status = 'recording';
  await salida.rerender();
  expect(state.liveLocation.at(-1)).toBe(true);
  await waitFor(() => expect(kinds()).toEqual(['on', 'off', 'on']));

  state.tracker.status = 'paused';
  await salida.rerender();
  expect(state.liveLocation.at(-1)).toBe(false);
  expect(state.keepAwake.every(([, tag]) => tag === 'moto-routes-salida')).toBe(true);
});

test('B2: the chosen motorcycle goes with the ride at Iniciar', async () => {
  const moto = { id: 'm1', brand: 'Honda', model: 'CB500', year: 2020, plate: '', odometerKm: 1000 };
  const salida = await renderSalida({ motorcycles: [moto] });
  await waitFor(() => expect(screen.getByLabelText('Moto: Honda CB500. Cambiar moto')).toBeOnTheScreen());
  await press('Iniciar ruta');
  await waitFor(() => expect(salida.state.tracker.start).toHaveBeenCalledWith({ background: true, motorcycleId: 'm1' }));
});

test('Salida starts with the motorcycle in use, and choosing another one makes it the one in use', async () => {
  const honda = { id: 'm1', brand: 'Honda', model: 'CB500', year: 2020, plate: '', odometerKm: 1000 };
  const yamaha = { id: 'm2', brand: 'Yamaha', model: 'MT-07', year: 2021, plate: '', odometerKm: 0 };
  await renderSalida({ motorcycles: [honda, yamaha], activeMotorcycleId: 'm2' });
  await waitFor(() => expect(screen.getByLabelText('Moto: Yamaha MT-07. Cambiar moto')).toBeOnTheScreen());
  await press('Moto: Yamaha MT-07. Cambiar moto');
  await fireEvent.press(screen.getByText('Honda CB500'));
  expect(globalThis.__salida.activeMotorcycleId).toBe('m1');
  await waitFor(() => expect(screen.getByLabelText('Moto: Honda CB500. Cambiar moto')).toBeOnTheScreen());
});

test('P1.8: Salida shows the OpenStreetMap credit only while a planned route is on the map', async () => {
  await renderSalida();
  expect(screen.queryByTestId('route-attribution')).not.toBeOnTheScreen();
  await renderSalida({ plannedRoute: { routeCoordinates: [{ latitude: 40, longitude: -3 }, { latitude: 41, longitude: -4 }] } });
  expect(screen.getByTestId('route-attribution')).toBeOnTheScreen();
});

describe('lean (Figma "Salida · Inclinación en directo")', () => {
  const measuring = { status: 'measuring', leanDeg: -37.6, maxLeftDeg: 42.2, maxRightDeg: 39 };

  test('recording: the speed in white, the lean and its maximums in lime, and the notice', async () => {
    const salida = await renderSalida({ leanEnabled: true, lean: measuring });
    expect(screen.queryByTestId('drive-telemetry')).not.toBeOnTheScreen();
    salida.state.tracker.status = 'recording';
    await salida.rerender();
    expect(screen.getByTestId('drive-telemetry')).toBeOnTheScreen();
    expect(salida.state.leanSensor).toEqual(['start']);
    expect(screen.getByLabelText('Inclinación: 38 grados a la izquierda')).toBeOnTheScreen();
    expect(flat(screen.getByTestId('lean-current').props.style).color).toBe(colors.data);
    expect(flat(screen.getByText('82').props.style).color).toBe(colors.textBright);
    expect(screen.getByText('IZQ.')).toBeOnTheScreen();
    expect(screen.getByLabelText('Máxima a la izquierda: 42 grados')).toBeOnTheScreen();
    expect(screen.getByLabelText('Máxima a la derecha: 39 grados')).toBeOnTheScreen();
    expect(flat(screen.getByText('42°').props.style).color).toBe(colors.data);
    expect(screen.getByText('Estimación del móvil en el soporte; no es un dato de seguridad.')).toBeOnTheScreen();
    // The buttons stay.
    expect(screen.getByLabelText('Pausar ruta')).toBeOnTheScreen();

    // Paused: the sensor goes off (battery), the full lean panel comes back with the maximums.
    salida.state.tracker.status = 'paused';
    await salida.rerender();
    expect(salida.state.leanSensor).toEqual(['start', 'stop']);
    expect(screen.getByTestId('lean-panel')).toBeOnTheScreen();
    expect(screen.getByLabelText('Máxima a la izquierda: 42 grados')).toBeOnTheScreen();
  });

  test('calibrating, and live readings from the sensor', async () => {
    const salida = await renderSalida({ leanEnabled: true, lean: { status: 'calibrating', leanDeg: null, maxLeftDeg: 0, maxRightDeg: 0 } });
    salida.state.tracker.status = 'recording';
    await salida.rerender();
    expect(screen.getByText('CALIBRANDO')).toBeOnTheScreen();
    expect(screen.getByLabelText(/Deja la moto recta y parada/)).toBeOnTheScreen();
    await act(async () => salida.state.leanListener({ status: 'measuring', leanDeg: 21.4, maxLeftDeg: 0, maxRightDeg: 21.4 }));
    expect(screen.getByLabelText('Inclinación: 21 grados a la derecha')).toBeOnTheScreen();
  });

  test('"Medir inclinación" in Controles de salida turns it off and saves it', async () => {
    const salida = await renderSalida({ leanEnabled: true, lean: measuring });
    salida.state.tracker.status = 'recording';
    await salida.rerender();
    await press('Abrir controles de salida');
    const toggle = screen.getByLabelText('Medir inclinación');
    expect(toggle.props.value).toBe(true);
    await fireEvent(toggle, 'valueChange', false);
    expect(salida.state.leanSaved).toEqual([false]);
    expect(salida.state.leanSensor).toEqual(['start', 'stop']);
    expect(screen.queryByTestId('lean-current')).not.toBeOnTheScreen();
    expect(screen.getByLabelText('Distancia: 12,3 kilómetros')).toBeOnTheScreen();
  });

  test('off: recording shows the speed alone and never starts the sensor', async () => {
    const salida = await renderSalida({ leanEnabled: false });
    salida.state.tracker.status = 'recording';
    await salida.rerender();
    expect(screen.getByTestId('drive-telemetry')).toBeOnTheScreen();
    expect(screen.queryByTestId('lean-current')).not.toBeOnTheScreen();
    expect(screen.queryByLabelText(/Máxima a la/)).not.toBeOnTheScreen();
    expect(screen.queryByText(/no es un dato de seguridad/)).not.toBeOnTheScreen();
    expect(screen.getByTestId('drive-speed')).toHaveTextContent('82');
    expect(salida.state.leanSensor).toEqual([]);
  });
});

describe('driving mode (recording)', () => {
  const measuring = { status: 'measuring', leanDeg: 12, maxLeftDeg: 30, maxRightDeg: 28 };

  test('the map share: at least 58 % on iPhone 15, 15 Pro and Pro Max, and 45 % on iPhone SE', () => {
    // [window height, top safe area, bottom safe area]
    const phones = {
      'iPhone SE': [667, 20, 0, 0.45],
      'iPhone 15 / 15 Pro': [852, 59, 34, 0.58],
      'iPhone 15 Pro Max': [932, 59, 34, 0.58],
    };
    for (const [height, top, bottom, minimum] of Object.values(phones)) {
      expect(driveMapHeight(height, top, bottom).share).toBeGreaterThanOrEqual(minimum);
    }
    expect(Math.round(driveMapHeight(852, 59, 34).height)).toBe(499);
  });

  test('recording: thin status line, the map edge to edge with its lower corners cut, compact telemetry', async () => {
    for (const leanEnabled of [true, false]) {
      const salida = await renderSalida({ leanEnabled, lean: measuring });
      salida.state.tracker.status = 'recording';
      await salida.rerender();
      expect(screen.queryByText('SALIDA')).not.toBeOnTheScreen();
      expect(screen.queryByText('MR // 01')).not.toBeOnTheScreen();
      const map = screen.getByTestId('salida-map-panel');
      expect(flat(map.props.style)).toMatchObject({ flex: 1, marginHorizontal: -16 });
      expect(flat(screen.getByTestId('drive-telemetry').props.style).height).toBe(106);
      expect(screen.queryByLabelText('Velocidad 82 kilómetros por hora')).not.toBeOnTheScreen();
      // Nothing more to touch: the map buttons stay as they were.
      expect(screen.getByLabelText('Reportar peligro')).toBeOnTheScreen();
    }
  });

  test('a hazard notice still shows over the map, at the top', async () => {
    const salida = await renderSalida();
    salida.state.tracker.status = 'recording';
    salida.state.hazards.alert = { hazard: { id: 'radar' }, distance: 300 };
    await salida.rerender();
    expect(flat(screen.getByTestId('hazard-banner').parent.props.style)).toMatchObject({ position: 'absolute', top: 12 });
  });

  test('pausing or finishing brings the full view back', async () => {
    const salida = await renderSalida({ leanEnabled: true, lean: measuring });
    salida.state.tracker.status = 'recording';
    await salida.rerender();
    for (const status of ['paused', 'idle']) {
      salida.state.tracker.status = status;
      await salida.rerender();
      expect(screen.getByRole('header')).toHaveTextContent('SALIDA');
      expect(screen.getByText('MR // 01')).toBeOnTheScreen();
      expect(screen.queryByTestId('drive-status-line')).not.toBeOnTheScreen();
      expect(screen.queryByTestId('drive-telemetry')).not.toBeOnTheScreen();
      expect(flat(screen.getByTestId('salida-map-panel').props.style).marginHorizontal).toBeUndefined();
    }
  });
});

test('Controles de salida: "Avisos" opens in the same card and goes back to the controls', async () => {
  await renderSalida();
  await press('Abrir controles de salida');
  await press('Avisos');
  expect(screen.getByText('Mantenimiento por km')).toBeOnTheScreen();
  expect(screen.queryByText('Controles de salida')).not.toBeOnTheScreen();
  await press('VOLVER A CONTROLES');
  expect(screen.getByText('Controles de salida')).toBeOnTheScreen();
});

import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { Platform, StyleSheet } from 'react-native';
import { getActivePlannedRoute, setActivePlannedRoute } from '../src/hooks/useActivePlannedRoute';
import PlaceChoicesScreen from '../src/screens/PlaceChoicesScreen';
import PlannerScreen from '../src/screens/PlannerScreen';
import SavedPlansScreen from '../src/screens/SavedPlansScreen';
import { colors, fonts } from '../src/shared/theme';

jest.mock('@react-native-async-storage/async-storage', () => require('./helpers/memoryStorage').asyncStorageMock);
jest.mock('react-native-maps', () => require('./helpers/mapsMock'));
// Modals stay in the tree while hidden (React Native's mock drops them), so a test
// can call onDismiss like iOS does after closing one.
jest.mock('react-native/Libraries/Modal/Modal', () => {
  const { createElement } = require('react');
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: ({ visible, children, onDismiss, onRequestClose }) =>
      createElement(View, { testID: 'modal', visible, onDismiss, onRequestClose }, visible ? children : null),
  };
});
// The screen size, so a test can be an iPhone SE.
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => globalThis.__windowSize ?? { width: 390, height: 844, scale: 3, fontScale: 1 },
}));
jest.mock('../src/components/LocationProvider', () => ({ useLocation: () => globalThis.__planner.location }));
jest.mock('../src/components/RouteAttribution', () => ({
  RouteAttribution: ({ style }) => require('react').createElement(require('react-native').View, { testID: 'route-attribution', style }),
}));
jest.mock('../src/hooks/usePlannedRoute', () => ({
  usePlannedRoute: (points, style) => globalThis.__planner.routeEngine(points, style),
}));
jest.mock('../src/hooks/useNearbyPois', () => ({
  useNearbyPois: (position, types) => globalThis.__planner.poiEngine(position, types),
  poiZoneKey: (position) => `${position.latitude.toFixed(2)},${position.longitude.toFixed(2)}`,
}));
jest.mock('../src/hooks/useRoutePois', () => ({
  useRoutePois: (routeCoordinates, types) => globalThis.__planner.routePoiEngine(routeCoordinates, types),
}));
jest.mock('../src/services/routePoiStorage', () => ({
  getRoutePois: (...args) => {
    globalThis.__planner.prefetched.push(args);
    return Promise.resolve([]);
  },
}));
jest.mock('../src/services/routeStorage', () => ({
  getPlannedRoutes: async () => globalThis.__planner.savedRoutes,
  savePlannedRoute: async () => {},
  deletePlannedRoute: async () => {},
}));
jest.mock('../src/services/geocodingService', () => {
  class GeocodingError extends Error {}
  return {
    GeocodingError,
    searchPlaces: (query) => globalThis.__planner.geocoder(query),
    formatCoordinate: (c) => `${c.latitude.toFixed(5)}, ${c.longitude.toFixed(5)}`,
  };
});

const route = {
  id: 'one',
  name: 'Sierra',
  waypoints: [{ latitude: 40, longitude: -3 }, { latitude: 41, longitude: -4 }],
  routeCoordinates: [{ latitude: 40, longitude: -3 }, { latitude: 41, longitude: -4 }],
  distanceKm: 100,
  estimatedMinutes: 90,
  createdAt: '2026-01-01T10:00:00.000Z',
};
const emptyPoiCategory = () => ({ pois: [], error: null, isLoading: false, isEmpty: false, retry() {} });
const emptyPoiResult = () => ({ passes: emptyPoiCategory(), viewpoints: emptyPoiCategory(), fuel: emptyPoiCategory() });
const noRoute = () => ({ route: null, error: null, isLoading: false, retry() {} });
const routeFromPoints = (points) => ({
  route: points.length >= 2 ? { routeCoordinates: points, distanceKm: 10, estimatedMinutes: 20, turnCount: 7 } : null,
  error: null, isLoading: false, retry() {},
});
const paris = { coords: { latitude: 48.8566, longitude: 2.3522 } };
const flat = (style) => StyleSheet.flatten(style);
const gijon = { coordinate: { latitude: 43.5322, longitude: -5.6611 }, label: 'Gijón' };
const gijonKansas = { coordinate: { latitude: 37.1, longitude: -98.2 }, label: 'Gijon, Kansas, Estados Unidos' };

/** Renders the planner; `navigation` records where it goes. */
async function renderPlanner({
  platform = 'ios',
  savedRoutes = [],
  location = { location: paris, status: 'ready', error: null, retry: jest.fn() },
  routeEngine = noRoute,
  poiEngine = emptyPoiResult,
  routePoiEngine = emptyPoiResult,
  geocoder = async () => [],
} = {}) {
  jest.replaceProperty(Platform, 'OS', platform);
  globalThis.__planner = { location, routeEngine, poiEngine, routePoiEngine, savedRoutes, geocoder, prefetched: [] };
  setActivePlannedRoute(null);
  const route = { key: 'PlannerHome', name: 'PlannerHome', params: {} };
  const navigation = {
    navigate: jest.fn(),
    setParams: jest.fn((params) => Object.assign(route.params, params)),
  };
  const element = () => <PlannerScreen navigation={navigation} route={{ ...route, params: { ...route.params } }} />;
  const result = await render(element());
  return { navigation, route, calls: navigation.navigate.mock.calls, rerender: () => result.rerender(element()) };
}

/** Host elements of a type (e.g. 'RCTScrollView'), searched from the root. */
function findHosts(node, type, found = []) {
  if (node.type === type) found.push(node);
  for (const child of node.children ?? []) if (typeof child === 'object') findHosts(child, type, found);
  return found;
}
const press = (target) => fireEvent.press(typeof target === 'string' ? screen.getByLabelText(target) : target);
const pressText = (text) => fireEvent.press(screen.getByText(text));
/** Opens the folded "● Origen → ● Destino" line back into the fields. */
const unfold = () => fireEvent.press(screen.getByHintText('Muestra los campos para cambiar el origen o el destino'));
async function submit(label, text) {
  await fireEvent.changeText(screen.getByLabelText(label), text);
  await fireEvent(screen.getByLabelText(label), 'submitEditing');
}
async function openList() {
  await press('Mis Rutas Planificadas');
  await waitFor(() => expect(screen.getByText('Mis Rutas Planificadas')).toBeOnTheScreen());
}
const loadButton = () => screen.getByRole('button', { name: 'Cargar en Salida' });
const mapPress = (event, coordinate) =>
  fireEvent(screen.getByTestId('map'), event, { nativeEvent: { action: event, coordinate } });

describe('saved plans and navigation', () => {
  test('planner waits for GPS, initializes the map at the position and exposes retry on failure', async () => {
    const location = { location: null, status: 'requesting', error: null, retry: jest.fn() };
    const planner = await renderPlanner({ location });
    expect(screen.queryByTestId('map')).not.toBeOnTheScreen();
    expect(screen.getByText('Buscando tu posición GPS...')).toBeOnTheScreen();

    location.status = 'denied';
    await planner.rerender();
    expect(screen.queryByTestId('map')).not.toBeOnTheScreen();
    await pressText('Reintentar GPS');
    expect(location.retry).toHaveBeenCalledTimes(1);

    location.status = 'ready';
    location.location = paris;
    await planner.rerender();
    expect(screen.getByTestId('map').props.initialRegion).toMatchObject({ latitude: 48.8566, longitude: 2.3522 });
  });

  test('P2.1: "Mis Rutas Planificadas" opens its own screen', async () => {
    const planner = await renderPlanner();
    await press('Mis Rutas Planificadas');
    expect(planner.calls).toEqual([['SavedPlans']]);
  });
});

describe('SavedPlans screen (P2.1)', () => {
  const navigation = { goBack: jest.fn(), navigate: jest.fn() };
  const renderSavedPlans = async (savedRoutes) => {
    globalThis.__planner = { savedRoutes };
    setActivePlannedRoute(null);
    jest.clearAllMocks();
    await render(<SavedPlansScreen navigation={navigation} route={{ key: 'SavedPlans', name: 'SavedPlans' }} />);
  };

  test('on Android, a saved route is deleted after confirming', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    await renderSavedPlans([route]);
    await waitFor(() => expect(screen.getByLabelText('Eliminar Sierra')).toBeOnTheScreen());
    await fireEvent.press(screen.getByLabelText('Eliminar Sierra'));
    await pressText('Confirmar eliminación');
    await waitFor(() => expect(screen.queryByLabelText('Seleccionar Sierra')).toBeNull());
    expect(screen.getByText('Aún no tienes rutas planificadas guardadas.')).toBeOnTheScreen();
  });

  test('a single saved route is selected; loading it makes Salida follow it, without dialog tricks', async () => {
    await renderSavedPlans([route]);
    await waitFor(() => expect(screen.getByLabelText('Seleccionar Sierra')).toBeOnTheScreen());
    expect(loadButton()).not.toBeDisabled();
    await pressText('Cargar en Salida');
    expect(getActivePlannedRoute()).toEqual(route);
    expect(navigation.goBack).toHaveBeenCalled();
    expect(navigation.navigate).toHaveBeenCalledWith('Salida', { screen: 'TrackerHome' });
  });

  test('multiple routes require a selection before loading', async () => {
    const second = { ...route, id: 'two', name: 'Costa' };
    await renderSavedPlans([route, second]);
    await waitFor(() => expect(screen.getByLabelText('Seleccionar Costa')).toBeOnTheScreen());
    expect(loadButton()).toBeDisabled();
    await press('Seleccionar Costa');
    expect(loadButton()).not.toBeDisabled();
    await pressText('Cargar en Salida');
    expect(getActivePlannedRoute()).toEqual(second);
  });

  test('closing without loading changes nothing', async () => {
    await renderSavedPlans([route]);
    await waitFor(() => expect(screen.getByLabelText('Seleccionar Sierra')).toBeOnTheScreen());
    await pressText('Cerrar');
    expect(navigation.goBack).toHaveBeenCalled();
    expect(navigation.navigate).not.toHaveBeenCalled();
    expect(getActivePlannedRoute()).toBeNull();
  });
});

describe('building a route on the map', () => {
  test('long presses add numbered waypoints, map taps set a destination and start passes the calculated route', async () => {
    const calculations = [];
    const planner = await renderPlanner({
      platform: 'android',
      routeEngine: (points, style) => {
        calculations.push({ points, style });
        return routeFromPoints(points);
      },
    });
    expect(screen.queryByTestId('route-line')).not.toBeOnTheScreen();
    expect(screen.queryByLabelText('Iniciar en Salida')).not.toBeOnTheScreen();
    expect(calculations.at(-1).style).toBe('curvy');

    await mapPress('longPress', { latitude: 48.9, longitude: 2.4 });
    expect(calculations.at(-1).points).toHaveLength(2);
    expect(screen.getByTestId('marker-Punto 1')).toBeOnTheScreen();
    // The planned route is cyan, as in Salida, over a dark border that keeps it visible.
    expect(screen.getByTestId('route-line').props).toMatchObject({ strokeColor: colors.plannedRoute, strokeWidth: 6 });
    expect(screen.getByTestId('route-casing').props).toMatchObject({ strokeColor: colors.background, strokeWidth: 12 });
    // The distance in big lime figures with its unit; the label reads it whole.
    expect(screen.getByLabelText('10 km')).toBeOnTheScreen();
    expect(screen.getByText('20 min')).toBeOnTheScreen();
    expect(screen.getByText('Curvas · 1 punto de paso · 7 giros')).toBeOnTheScreen();
    // With a route the fields fold; opening them brings back the buttons to edit the plan.
    await unfold();
    await press('Deshacer último punto');
    expect(screen.queryByTestId('marker-Punto 1')).not.toBeOnTheScreen();
    expect(screen.getByLabelText('Deshacer último punto')).toBeDisabled();
    await mapPress('longPress', { latitude: 48.9, longitude: 2.4 });

    await mapPress('press', { latitude: 49, longitude: 2.5 });
    expect(calculations.at(-1).points.map((point) => point.latitude)).toEqual([48.8566, 48.9, 49]);
    await pressText('Directa');
    expect(calculations.at(-1).style).toBe('direct');

    await press('Iniciar en Salida');
    // Only the tab switch goes through navigation; the route itself is in the shared store.
    expect(planner.calls).toEqual([['Salida', { screen: 'TrackerHome' }]]);
    expect(getActivePlannedRoute()).toMatchObject({ routeStyle: 'direct' });
    expect(getActivePlannedRoute().waypoints).toHaveLength(3);

    await unfold();
    await press('Limpiar');
    expect(getActivePlannedRoute()).toBeNull();
    expect(screen.queryByLabelText('Iniciar en Salida')).not.toBeOnTheScreen();
    expect(screen.queryByTestId('marker-Punto 1')).not.toBeOnTheScreen();
  });

  test('POI filters show real results and coordinate fields reject invalid input', async () => {
    const poi = { id: 'node-1-passes', type: 'passes', name: 'Puerto real', coordinate: { latitude: 48.9, longitude: 2.4 } };
    await renderPlanner({
      platform: 'android',
      routeEngine: routeFromPoints,
      poiEngine: (_position, types) => {
        const categories = emptyPoiResult();
        categories.passes.pois = types.includes('passes') ? [poi] : [];
        return categories;
      },
    });
    expect(screen.queryByTestId('marker-Puerto real')).not.toBeOnTheScreen();
    await press('Puertos');
    expect(screen.getByTestId('marker-Puerto real')).toBeOnTheScreen();
    await press('Puertos');
    expect(screen.queryByTestId('marker-Puerto real')).not.toBeOnTheScreen();

    await submit('Destino', 'calle desconocida');
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/latitud/));
    expect(screen.queryByLabelText('Iniciar en Salida')).not.toBeOnTheScreen();
    expect(screen.getByLabelText('Limpiar')).toBeOnTheScreen();

    await submit('Destino', '49, 2.5');
    expect(screen.getByLabelText('Iniciar en Salida')).toBeOnTheScreen();
    expect(screen.getByTestId('marker-Destino')).toBeOnTheScreen();
  });

  test('POI chips show category-specific loading, empty results and updated map center', async () => {
    const centers = [];
    const retry = jest.fn();
    await renderPlanner({
      platform: 'android',
      poiEngine: (position, types) => {
        centers.push(position);
        const categories = emptyPoiResult();
        categories.passes.isLoading = types.includes('passes');
        categories.fuel.isEmpty = types.includes('fuel');
        categories.viewpoints.error = types.includes('viewpoints') ? 'Sin conexión' : null;
        categories.viewpoints.retry = retry;
        return categories;
      },
    });
    await press('Puertos');
    await press('Gasolineras');
    await press('Miradores');
    expect(screen.getByRole('button', { name: 'Puertos' })).toBeBusy();
    expect(screen.getByRole('button', { name: 'Gasolineras' })).not.toBeBusy();
    expect(screen.getByText('Sin gasolineras en 8 km; prueba en otra zona del mapa.')).toBeOnTheScreen();
    await press('Reintentar Miradores');
    expect(retry).toHaveBeenCalledTimes(2);
    await fireEvent(screen.getByTestId('map'), 'regionChangeComplete', { latitude: 49, longitude: 2.5 });
    expect(centers.at(-1)).toEqual({ latitude: 49, longitude: 2.5 });
  });

  test('HUD layout: header, route card, the map in a panel with its buttons and the route panel at the bottom', async () => {
    await renderPlanner({ platform: 'android', routeEngine: routeFromPoints });
    expect(screen.getByText('Planificar')).toBeOnTheScreen();
    expect(screen.getByTestId('planner-top')).toBeOnTheScreen();
    // The map lives inside its HUD panel, with its buttons over it.
    const mapPanel = within(screen.getByTestId('planner-map-panel'));
    expect(mapPanel.getByTestId('map')).toBeOnTheScreen();
    expect(screen.queryByTestId('map-credits')).not.toBeOnTheScreen();
    // Before there is a route, the bottom card says how to make one.
    expect(screen.getByText('Toca el mapa para el destino; mantén pulsado para un punto de paso.')).toBeOnTheScreen();
    for (const label of ['Mis Rutas Planificadas', 'Deshacer último punto', 'Limpiar']) {
      expect(mapPanel.getByLabelText(label)).toBeOnTheScreen();
    }
    // The selected route profile is a lime block (state, not action).
    expect(screen.getByRole('button', { name: 'Curvas' })).toBeSelected();
    expect(flat(screen.getByRole('button', { name: 'Curvas' }).props.style).backgroundColor).toBe(colors.data);

    await mapPress('longPress', { latitude: 48.9, longitude: 2.4 });
    expect(screen.getByText('INICIAR EN SALIDA')).toBeOnTheScreen();
    // The action in orange: black text over the orange button.
    expect(flat(screen.getByText('INICIAR EN SALIDA').props.style).color).toBe(colors.onPrimary);
    expect(screen.getByLabelText('Guardar Ruta')).toBeOnTheScreen();
    // P1.8: the OpenStreetMap credit shows on the map while there is a route: small, muted, no background.
    expect(screen.getByTestId('map-credits')).toBeOnTheScreen();
    const credit = screen.getByText('© Colaboradores de OpenStreetMap · Rutas: OSRM');
    expect(flat(credit.props.style)).toMatchObject({ fontSize: 10, color: colors.textMuted, opacity: 0.7 });
    expect(flat(screen.getByTestId('map-credits').props.style).backgroundColor).toBeUndefined();
  });

  test('the bookmark button opens the save dialog', async () => {
    await renderPlanner({ platform: 'android', routeEngine: routeFromPoints });
    await mapPress('longPress', { latitude: 48.9, longitude: 2.4 });
    await press('Guardar Ruta');
    expect(screen.getAllByTestId('modal').some((modal) => modal.props.visible)).toBe(true);
  });
});

describe('P1.7 address search', () => {
  test('a typed address is searched and its point placed on the map', async () => {
    const queries = [];
    await renderPlanner({ routeEngine: routeFromPoints, geocoder: async (query) => { queries.push(query); return [gijon]; } });
    await submit('Destino', 'Gijón');
    await waitFor(() => expect(screen.getByTestId('marker-Destino')).toBeOnTheScreen());
    expect(queries).toEqual(['Gijón']);
    // With the route calculated, origin and destination fold into one line.
    expect(screen.getByLabelText('De Mi ubicación actual a Gijón')).toBeOnTheScreen();
    expect(screen.getByTestId('marker-Destino').props.coordinate).toEqual(gijon.coordinate);
    expect(screen.getByLabelText('Iniciar en Salida')).toBeOnTheScreen();
    await unfold();
    expect(screen.getByLabelText('Destino').props.value).toBe('Gijón');
    expect(screen.getByLabelText('Destino').props.returnKeyType).toBe('search');
  });

  test('the origin can be searched too, and coordinates are still accepted without searching', async () => {
    const queries = [];
    await renderPlanner({ routeEngine: routeFromPoints, geocoder: async (query) => { queries.push(query); return [gijon]; } });
    await submit('Origen', 'Gijón');
    await waitFor(() => expect(screen.getByTestId('marker-Origen').props.coordinate).toEqual(gijon.coordinate));
    await submit('Destino', '43.4, -5.8');
    expect(queries).toEqual(['Gijón']);
    expect(screen.getByTestId('marker-Destino').props.coordinate).toEqual({ latitude: 43.4, longitude: -5.8 });
  });

  test('with several results the rider chooses one on the PlaceChoices screen', async () => {
    const planner = await renderPlanner({ routeEngine: routeFromPoints, geocoder: async () => [gijon, gijonKansas] });
    await submit('Destino', 'Gijon');
    await waitFor(() => expect(planner.calls).toEqual([
      ['PlaceChoices', { field: 'destination', query: 'Gijon', places: [gijon, gijonKansas] }],
    ]));
    expect(screen.queryByTestId('marker-Destino')).not.toBeOnTheScreen();

    // PlaceChoices sends the choice back with popTo(..., { merge: true }).
    Object.assign(planner.route.params, { pickedPlace: { field: 'destination', place: gijonKansas } });
    await planner.rerender();
    await waitFor(() => expect(screen.getByLabelText('De Mi ubicación actual a Gijon, Kansas, Estados Unidos')).toBeOnTheScreen());
    expect(screen.getByTestId('marker-Destino').props.coordinate).toEqual(gijonKansas.coordinate);
    expect(planner.navigation.setParams).toHaveBeenCalledWith({ pickedPlace: undefined });
  });

  test('the PlaceChoices screen returns the chosen place or cancels', async () => {
    const navigation = { goBack: jest.fn(), popTo: jest.fn() };
    const params = { field: 'destination', query: 'Gijon', places: [gijon, gijonKansas] };
    await render(<PlaceChoicesScreen navigation={navigation} route={{ key: 'PlaceChoices', name: 'PlaceChoices', params }} />);
    expect(screen.getByText('Elige el destino')).toBeOnTheScreen();
    await press('Elegir Gijon, Kansas, Estados Unidos');
    expect(navigation.popTo).toHaveBeenCalledWith(
      'PlannerHome', { pickedPlace: { field: 'destination', place: gijonKansas } }, { merge: true },
    );
    await pressText('Cancelar');
    expect(navigation.goBack).toHaveBeenCalled();
  });

  test('clear messages when nothing is found or the search fails', async () => {
    let fail = false;
    const { GeocodingError } = jest.requireMock('../src/services/geocodingService');
    await renderPlanner({
      routeEngine: routeFromPoints,
      geocoder: async () => {
        if (fail) throw new GeocodingError('No se pudo buscar la dirección. Comprueba la conexión e inténtalo de nuevo.');
        return [];
      },
    });
    await submit('Destino', 'Xyzzy 123');
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/No se encontró «Xyzzy 123»/));
    fail = true;
    await submit('Destino', 'Gijón');
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/Comprueba la conexión/));
  });

  test('a search that finishes after the rider changed the field is ignored', async () => {
    let finish;
    await renderPlanner({ routeEngine: routeFromPoints, geocoder: () => new Promise((resolve) => { finish = resolve; }) });
    await submit('Destino', 'Gijón');
    expect(screen.getByLabelText('Buscando destino')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('Destino'), 'Oviedo');
    await act(async () => finish([gijon]));
    expect(screen.getByLabelText('Destino').props.value).toBe('Oviedo');
    expect(screen.queryByTestId('marker-Destino')).not.toBeOnTheScreen();
  });

  test('tapping anywhere in the Origen or Destino box opens the keyboard', async () => {
    // React Native's TextInput mock shares one jest.fn() for focus() across instances.
    const { focus } = require('@react-native/jest-preset/jest/MockNativeMethods').default;
    await renderPlanner();
    for (const label of ['Origen', 'Destino']) {
      const input = screen.getByLabelText(label);
      const box = input.parent;
      expect(box.props.accessible).toBe(false);
      focus.mockClear();
      await fireEvent.press(box);
      expect(focus).toHaveBeenCalledTimes(1);
      expect(flat(input.props.style).flexGrow).toBe(1);
    }
  });
});

test('P1.8 and P2.4: the credit shows with a route, and custom markers are drawn once', async () => {
  const poi = { id: 'node-1-passes', type: 'passes', name: 'Puerto real', coordinate: { latitude: 48.9, longitude: 2.4 }, alongKm: 3 };
  await renderPlanner({
    routeEngine: routeFromPoints,
    routePoiEngine: (_route, types) => {
      const categories = emptyPoiResult();
      categories.passes.pois = types.includes('passes') ? [poi] : [];
      return categories;
    },
  });
  expect(screen.queryByTestId('map-credits')).not.toBeOnTheScreen();
  await mapPress('longPress', { latitude: 48.9, longitude: 2.4 });
  await press('Puertos en la ruta');
  expect(screen.getByTestId('map-credits')).toBeOnTheScreen();
  expect(screen.getByTestId('marker-Punto 1').props.tracksViewChanges).toBe(false);
  expect(screen.getByTestId('marker-Puerto real').props.tracksViewChanges).toBe(false);
});

afterEach(() => {
  delete process.env.EXPO_PUBLIC_GEOAPIFY_KEY;
});

test('with a route, the POI buttons search along it and list what they find by kilometre', async () => {
  // Fuel and viewpoints come from Geoapify when there is a key.
  process.env.EXPO_PUBLIC_GEOAPIFY_KEY = 'test-key';
  const place = (id, type, name, alongKm, extra = {}) => ({ id, type, name, alongKm, coordinate: { latitude: 48.9, longitude: 2.4 }, source: 'geoapify', ...extra });
  const fuel = Array.from({ length: 25 }, (_, index) => place(`f${index}`, 'fuel', `Gasolinera ${index}`, 40 + index));
  fuel[0] = place('f0', 'fuel', 'Repsol', 40, { locality: 'Collado Villalba', offRouteMeters: 212 });
  fuel[1] = place('f1', 'fuel', 'Cepsa', 41, { locality: 'Guadarrama', offRouteMeters: 30 });
  const nearby = jest.fn(emptyPoiResult);
  await renderPlanner({
    routeEngine: routeFromPoints,
    poiEngine: nearby,
    routePoiEngine: (_route, types) => {
      const categories = emptyPoiResult();
      if (types.includes('fuel')) categories.fuel.pois = fuel;
      if (types.includes('viewpoints')) categories.viewpoints.pois = [place('v1', 'viewpoints', 'Mirador del Cid', 12)];
      return categories;
    },
  });
  // No route yet: around the map, as before.
  expect(screen.getByLabelText('Gasolineras')).toBeOnTheScreen();
  await mapPress('longPress', { latitude: 48.9, longitude: 2.4 });
  expect(screen.queryByLabelText('Gasolineras')).not.toBeOnTheScreen();
  await press('Gasolineras en la ruta');
  await press('Miradores en la ruta');
  // The search around the map is off while there is a route.
  expect(nearby).toHaveBeenLastCalledWith(null, ['fuel', 'viewpoints']);

  // The list starts closed: only a compact bar over the summary.
  expect(screen.queryByText('Puntos de interés en la ruta')).not.toBeOnTheScreen();
  expect(screen.queryByText('Repsol')).not.toBeOnTheScreen();
  expect(screen.getByLabelText('1 mirador y 25 gasolineras en la ruta. Ver lista')).toBeOnTheScreen();
  // The credit Geoapify asks for, as quiet text on the map; no notice card.
  expect(screen.getByText('© Colaboradores de OpenStreetMap · Rutas: OSRM · Geoapify')).toBeOnTheScreen();
  expect(screen.queryByText(/enviad[ao] a/)).not.toBeOnTheScreen();

  await press('1 mirador y 25 gasolineras en la ruta. Ver lista');
  expect(screen.getByText('Puntos de interés en la ruta')).toBeOnTheScreen();
  // Rows as in Figma "Lista abierta": the kilometre in lime Barlow figures, the brand, the town and how far from the road.
  const rows = screen.getAllByRole('button').filter((row) => /^Kilómetro /.test(row.props.accessibilityLabel ?? ''));
  expect(rows.slice(0, 3).map((row) => row.props.accessibilityLabel)).toEqual([
    'Kilómetro 12, Mirador del Cid',
    'Kilómetro 40, Repsol, Collado Villalba · 200 m de la ruta',
    'Kilómetro 41, Cepsa, Guadarrama · junto a la ruta',
  ]);
  const km = screen.getAllByText('40')[0];
  expect(flat(km.props.style)).toMatchObject({ color: colors.data, fontFamily: fonts.figures });
  expect(screen.getByText('Collado Villalba · 200 m de la ruta')).toBeOnTheScreen();
  // The X closes it.
  await press('Cerrar');
  expect(screen.queryByText('Puntos de interés en la ruta')).not.toBeOnTheScreen();
  // Tapping a place closes the panel and centres the map on it.
  await press('1 mirador y 25 gasolineras en la ruta. Ver lista');
  await press('Kilómetro 40, Repsol, Collado Villalba · 200 m de la ruta');
  expect(screen.queryByText('Puntos de interés en la ruta')).not.toBeOnTheScreen();
  expect(jest.requireMock('react-native-maps').mapMethods.animateToRegion).toHaveBeenLastCalledWith(expect.objectContaining({ latitude: 48.9, longitude: 2.4 }), 600);

  // "Iniciar en Salida" also fetches the stations so Salida has them without network.
  await fireEvent.press(screen.getByLabelText('Iniciar en Salida'));
  expect(globalThis.__planner.prefetched.map(([, type]) => type)).toEqual(['fuel']);
});

test('around the map: nearby places group when they would overlap, and the list starts closed', async () => {
  const place = (id, name, longitude) => ({ id, type: 'fuel', name, coordinate: { latitude: 48.8566, longitude }, source: 'geoapify' });
  // Two stations 10 m apart and one 2 km away.
  const stations = [place('a', 'Repsol', 2.3522), place('b', 'Cepsa', 2.35234), place('c', 'BP', 2.3794)];
  await renderPlanner({
    poiEngine: (_position, types) => {
      const categories = emptyPoiResult();
      if (types.includes('fuel')) categories.fuel.pois = stations;
      return categories;
    },
  });
  await press('Gasolineras');
  const map = screen.getByTestId('map');
  // Until the map reports its size and region, each station has its own marker.
  expect(screen.getByTestId('marker-Repsol')).toBeOnTheScreen();
  await fireEvent(map, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 375, height: 667 } } });
  await fireEvent(map, 'regionChangeComplete', { latitude: 48.8566, longitude: 2.3522, latitudeDelta: 0.12, longitudeDelta: 0.12 });

  const group = screen.getByTestId('poi-cluster-2');
  expect(group.props.tracksViewChanges).toBe(false);
  expect(screen.queryByTestId('marker-Repsol')).not.toBeOnTheScreen();
  expect(screen.getByTestId('marker-BP').props.tracksViewChanges).toBe(false);
  // Tapping the group zooms in on it.
  const { animateToRegion } = jest.requireMock('react-native-maps').mapMethods;
  await fireEvent.press(group);
  expect(animateToRegion).toHaveBeenLastCalledWith(expect.objectContaining({ latitudeDelta: 0.04 }), 400);
  // Closer in, they are apart again.
  await fireEvent(map, 'regionChangeComplete', { latitude: 48.8566, longitude: 2.3522, latitudeDelta: 0.0005, longitudeDelta: 0.0005 });
  expect(screen.queryByTestId('poi-cluster-2')).not.toBeOnTheScreen();
  expect(screen.getByTestId('marker-Repsol')).toBeOnTheScreen();

  // The list: closed until the bar is tapped, nearest first.
  expect(screen.queryByText('Gasolineras alrededor')).not.toBeOnTheScreen();
  expect(screen.getByText('© OpenStreetMap · Geoapify')).toBeOnTheScreen();
  await press('3 gasolineras alrededor. Ver lista');
  expect(screen.getByText('Gasolineras alrededor')).toBeOnTheScreen();
  expect(screen.getAllByRole('button').map((row) => row.props.accessibilityLabel).filter((label) => /^A /.test(label ?? ''))).toEqual([
    'A 0,0 kilómetros, Repsol',
    'A 0,0 kilómetros, Cepsa',
    'A 2,0 kilómetros, BP',
  ]);
  // Tapping the map behind closes it.
  await fireEvent.press(screen.getByTestId('poi-sheet-backdrop'));
  expect(screen.queryByText('Gasolineras alrededor')).not.toBeOnTheScreen();
});

test('iPhone SE: a smaller header and figures, and the route can still be started', async () => {
  await renderPlanner({ routeEngine: routeFromPoints });
  expect(flat(screen.getByText('Planificar').props.style).fontSize).toBe(56);
  globalThis.__windowSize = { width: 375, height: 667, scale: 2, fontScale: 1 };
  try {
    await renderPlanner({ routeEngine: routeFromPoints });
    expect(flat(screen.getByText('Planificar').props.style).fontSize).toBe(40);
    await mapPress('longPress', { latitude: 48.9, longitude: 2.4 });
    expect(flat(screen.getByText('10').props.style).fontSize).toBe(40);
    expect(screen.getByText('INICIAR EN SALIDA')).toBeOnTheScreen();
  } finally {
    delete globalThis.__windowSize;
  }
});

describe('route view (Figma "Planificar · vista de ruta")', () => {
  /** The map panel's height as the phone would measure it (what the rest of the column leaves it). */
  const measureMap = (height) =>
    fireEvent(screen.getByTestId('planner-map-area'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 358, height } } });
  const { fitToCoordinates } = jest.requireMock('react-native-maps').mapMethods;
  let log;
  beforeEach(() => {
    fitToCoordinates.mockClear();
    log = jest.spyOn(console, 'log').mockImplementation(() => {});
  });
  afterEach(() => log.mockRestore());
  const plannerLogs = () => log.mock.calls.map(([line]) => line).filter((line) => line.startsWith('[Planificar]'));

  test('the GPS moving "Mi ubicación" recalculates the route but does not fold fields the rider opened; changes by the rider do', async () => {
    const planner = await renderPlanner({ routeEngine: routeFromPoints });
    await mapPress('press', { latitude: 49, longitude: 2.5 });
    await unfold();
    expect(screen.getByLabelText('Destino')).toBeOnTheScreen();

    // The GPS moves: a new route line, same plan.
    globalThis.__planner.location = { ...globalThis.__planner.location, location: { coords: { latitude: 48.86, longitude: 2.36 } } };
    await planner.rerender();
    expect(screen.getByLabelText('Destino')).toBeOnTheScreen();

    // The rider changes the route type: folded.
    await pressText('Directa');
    expect(screen.queryByLabelText('Destino')).not.toBeOnTheScreen();
    // The debug log is off: nothing in the terminal.
    expect(plannerLogs()).toEqual([]);
  });


  test('with a route, origin and destination fold into one line; the pencil opens them and a new route folds them again', async () => {
    await renderPlanner({ routeEngine: routeFromPoints });
    // No route: the fields, as before.
    expect(screen.getByLabelText('Destino')).toBeOnTheScreen();
    expect(screen.getByLabelText('Mis Rutas Planificadas')).toBeOnTheScreen();

    await mapPress('press', { latitude: 49, longitude: 2.5 });
    expect(screen.queryByLabelText('Destino')).not.toBeOnTheScreen();
    expect(screen.getByLabelText('De Mi ubicación actual a 49.00000, 2.50000')).toBeOnTheScreen();
    expect(screen.getByTestId('icon-pencil-outline')).toBeOnTheScreen();
    // The switch stays under the line, with the active style in lime.
    expect(flat(screen.getByRole('button', { name: 'Curvas' }).props.style).backgroundColor).toBe(colors.data);
    expect(flat(screen.getByRole('button', { name: 'Directa' }).props.style).backgroundColor).not.toBe(colors.data);

    // Opening the fields with a route is "Editar ruta": the header's back button folds them.
    await unfold();
    expect(screen.getByLabelText('Destino')).toBeOnTheScreen();
    expect(screen.getByLabelText('Mis Rutas Planificadas')).toBeOnTheScreen();
    expect(screen.getByText('Editar ruta')).toBeOnTheScreen();
    await press('Recoger origen y destino');
    expect(screen.getByText('Planificar')).toBeOnTheScreen();
    expect(screen.queryByLabelText('Destino')).not.toBeOnTheScreen();

    await unfold();
    await mapPress('longPress', { latitude: 48.9, longitude: 2.4 });
    // A different route: folded again.
    expect(screen.queryByLabelText('Destino')).not.toBeOnTheScreen();
  });

  test('folds by itself as soon as the route is calculated, even with a field focused (closing the keyboard), and stays folded while it is recalculated', async () => {
    const { Keyboard } = require('react-native');
    const dismiss = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => {});
    let pending = false;
    await renderPlanner({
      routeEngine: (points) => (pending
        ? { route: null, error: null, isLoading: true, retry() {} }
        : routeFromPoints(points)),
    });
    // The rider is typing the destination: the field is focused and the keyboard is up.
    const destination = screen.getByLabelText('Destino');
    await fireEvent(destination, 'focus');
    await fireEvent.changeText(destination, '40.88, -4.01');
    expect(dismiss).not.toHaveBeenCalled();
    await fireEvent(destination, 'submitEditing');

    // Route calculated: one line, the fields gone and the keyboard closed; the map frames it.
    const line = screen.getByLabelText('De Mi ubicación actual a 40.88, -4.01');
    expect(flat(line.props.style)).toMatchObject({ minHeight: 52, flexDirection: 'row' });
    expect(screen.queryByLabelText('Destino')).not.toBeOnTheScreen();
    expect(screen.queryByLabelText('Origen')).not.toBeOnTheScreen();
    expect(dismiss).toHaveBeenCalled();
    expect(fitToCoordinates).toHaveBeenCalledTimes(0); // not measured yet
    await measureMap(380);
    expect(fitToCoordinates).toHaveBeenCalledTimes(1);

    // While the route is recalculated (a new point, or the GPS moving the origin) it stays folded.
    pending = true;
    await mapPress('longPress', { latitude: 48.9, longitude: 2.4 });
    expect(screen.getByLabelText('De Mi ubicación actual a 40.88, -4.01')).toBeOnTheScreen();
    expect(screen.queryByLabelText('Destino')).not.toBeOnTheScreen();

    // Opened to edit, then a new route arrives: folded and framed again.
    await unfold();
    expect(screen.getByLabelText('Destino')).toBeOnTheScreen();
    pending = false;
    await mapPress('longPress', { latitude: 48.95, longitude: 2.45 });
    expect(screen.queryByLabelText('Destino')).not.toBeOnTheScreen();
    expect(screen.getByLabelText('De Mi ubicación actual a 40.88, -4.01')).toBeOnTheScreen();
    expect(fitToCoordinates).toHaveBeenCalledTimes(2);
    dismiss.mockRestore();
  });

  test('POI buttons on the right of the map: the active one in orange; the framing button only with a route', async () => {
    await renderPlanner({ routeEngine: routeFromPoints });
    const fuel = () => screen.getByRole('button', { name: 'Gasolineras' });
    expect(fuel()).not.toBeSelected();
    expect(screen.queryByLabelText('Encuadrar la ruta')).not.toBeOnTheScreen();
    await press('Gasolineras');
    expect(fuel()).toBeSelected();
    expect(flat(screen.getByTestId('icon-gas-station').props.style).borderColor).toBe(colors.primary);
    expect(flat(screen.getByTestId('icon-binoculars').props.style).borderColor).toBe(colors.text);
    expect(screen.getByTestId('icon-image-filter-hdr')).toBeOnTheScreen();

    await mapPress('press', { latitude: 49, longitude: 2.5 });
    expect(screen.getByRole('button', { name: 'Gasolineras en la ruta' })).toBeSelected();
    expect(screen.getByTestId('icon-fit-to-screen-outline')).toBeOnTheScreen();
  });

  test('the route is framed inside the map panel, clear of its buttons, and framed again when the panel changes size', async () => {
    await renderPlanner({ routeEngine: routeFromPoints });
    await measureMap(380);
    expect(fitToCoordinates).not.toHaveBeenCalled();

    await mapPress('press', { latitude: 49, longitude: 2.5 });
    expect(fitToCoordinates).toHaveBeenLastCalledWith(
      [{ latitude: 48.8566, longitude: 2.3522 }, { latitude: 49, longitude: 2.5 }],
      { edgePadding: { top: 28, bottom: 72, right: 68, left: 24 }, animated: true },
    );
    // The POI bar or a message takes room from the map: it is framed again.
    const calls = fitToCoordinates.mock.calls.length;
    await measureMap(330);
    expect(fitToCoordinates).toHaveBeenCalledTimes(calls + 1);
    await measureMap(330);
    expect(fitToCoordinates).toHaveBeenCalledTimes(calls + 1);
    await press('Encuadrar la ruta');
    expect(fitToCoordinates).toHaveBeenCalledTimes(calls + 2);
  });

  test.each([
    // A tall map (iPhone Pro, or an SE with the route folded): 3 POI buttons + framing (200 pt) fit in a column.
    ['iPhone Pro Max', 420, 'column'],
    ['iPhone SE', 290, 'column'],
    // An SE with a message under the card: not enough height, so they go in a row.
    ['iPhone SE with a message', 230, 'row'],
  ])('%s: the POI buttons fit in the map panel without covering its bottom row', async (_phone, mapHeight, expected) => {
    await renderPlanner({ routeEngine: routeFromPoints });
    await mapPress('press', { latitude: 49, longitude: 2.5 });
    await measureMap(mapHeight);
    const container = screen.getByTestId('poi-buttons');
    expect(flat(container.props.style)).toMatchObject({ position: 'absolute', top: 12, right: 12 });
    const buttons = flat(container.children[0].props.style);
    expect(buttons.flexDirection === 'row' ? 'row' : 'column').toBe(expected);
    if (expected === 'column') {
      // 4 buttons of 44 pt and their gaps end above the bottom row (44 pt) and the panel insets.
      expect(12 + 4 * 44 + 3 * 8).toBeLessThanOrEqual(mapHeight - 12 - 44 - 8);
    }
  });
});

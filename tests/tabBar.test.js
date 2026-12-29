import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import App from '../App';
import { colors } from '../src/shared/theme';

// The fonts load at once here (the app waits for them, or falls back to the system font).
jest.mock('@react-native-async-storage/async-storage', () => require('./helpers/memoryStorage').asyncStorageMock);
jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('react-native-safe-area-context', () => ({
  ...require('react-native-safe-area-context/jest/mock').default,
  useSafeAreaInsets: () => ({ top: 59, bottom: 34, left: 0, right: 0 }),
}));
// Each tab shows only its name: this test is about the navigation, not the screens.
jest.mock('../src/screens/TrackerScreen', () => () => require('react').createElement(require('react-native').Text, null, 'Pantalla Salida'));
jest.mock('../src/screens/PlannerScreen', () => () => require('react').createElement(require('react-native').Text, null, 'Pantalla Planificar'));
jest.mock('../src/screens/RidesScreen', () => () => require('react').createElement(require('react-native').Text, null, 'Pantalla Rodadas'));
jest.mock('../src/screens/GroupRidesScreen', () => () => require('react').createElement(require('react-native').Text, null, 'Pantalla Quedadas'));
jest.mock('../src/screens/AccountScreen', () => () => null);
jest.mock('../src/screens/GroupRideDetailScreen', () => () => null);
jest.mock('../src/screens/GroupRideFormScreen', () => () => null);
jest.mock('../src/screens/MeetingPointPickerScreen', () => () => null);
jest.mock('../src/screens/GroupRideRoutePickerScreen', () => () => null);
jest.mock('../src/screens/JoinGroupRideScreen', () => () => null);
jest.mock('../src/screens/GarageScreen', () => () => require('react').createElement(require('react-native').Text, null, 'Pantalla Garaje'));
jest.mock('../src/screens/SaveRideScreen', () => () => null);
jest.mock('../src/screens/SavedPlansScreen', () => () => null);
jest.mock('../src/screens/PlaceChoicesScreen', () => () => null);
jest.mock('../src/screens/RideDetailScreen', () => () => null);
jest.mock('../src/screens/RideLeanMapScreen', () => () => null);
jest.mock('../src/screens/MotorcycleFormScreen', () => () => null);
jest.mock('../src/screens/MotorcycleDetailScreen', () => () => null);
jest.mock('../src/screens/MaintenanceTaskFormScreen', () => () => null);
jest.mock('../src/screens/PaperFormScreen', () => () => null);
jest.mock('../src/screens/FuelLogFormScreen', () => () => null);
// The welcome has its own tests (welcome.test.js); here the app opens straight on the tabs.
jest.mock('../src/hooks/useWelcomeGate', () => ({ useWelcomeGate: () => ({ phase: 'none', finish() {} }) }));
jest.mock('../src/screens/WelcomeScreen', () => ({ __esModule: true, default: () => null, ALL_WELCOME_STEPS: [] }));
jest.mock('../src/components/LocationProvider', () => ({
  LocationProvider: ({ children }) =>
    require('react').createElement(require('react-native').View, { testID: 'location-provider' }, children),
}));

const flat = (style) => StyleSheet.flatten(style);

test('no tab has a navigation header (each screen draws its own top, as in Figma), inside one location provider', async () => {
  await render(<App />);
  expect(screen.getByTestId('location-provider')).toBeOnTheScreen();
  expect(screen.getByText('Pantalla Salida')).toBeOnTheScreen();
  expect(screen.queryByRole('header')).not.toBeOnTheScreen();

  const tabs = {
    Salida: ['Grabador de rutas', 'speedometer'],
    Planificar: ['Planificar rutas', 'vector-polyline'],
    Rodadas: ['Historial de rutas', 'chart-line-variant'],
    Quedadas: ['Quedadas: salidas en grupo', 'account-multiple-outline'],
    Garaje: ['Garaje de motocicletas', 'garage-variant'],
  };
  for (const [name, [label, icon]] of Object.entries(tabs)) {
    await fireEvent.press(screen.getByLabelText(label));
    expect(screen.getByText(`Pantalla ${name}`)).toBeOnTheScreen();
    expect(screen.queryByRole('header')).not.toBeOnTheScreen();
    // HUD bar: the selected tab in orange, with the orange line on top and the tint; the rest in grey.
    const tab = screen.getByLabelText(label);
    expect(tab).toBeSelected();
    expect(screen.getAllByRole('tab', { selected: true })).toHaveLength(1);
    expect(screen.getByTestId(`tab-${name}`)).toContainElement(screen.getByTestId('tab-active-line'));
    expect(flat(screen.getByText(name).props.style).color).toBe(colors.primary);
    expect(flat(screen.getByTestId(`icon-${icon}`).props.style).borderColor).toBe(colors.primary);
  }
  for (const label of ['Grabador de rutas', 'Planificar rutas']) {
    expect(screen.getByLabelText(label)).not.toBeSelected();
  }
  expect(flat(screen.getByText('Salida').props.style).color).toBe(colors.textMuted);
});

test('every tab is at least 44 pt tall', async () => {
  await render(<App />);
  for (const tab of screen.getAllByRole('tab')) {
    expect(StyleSheet.flatten(tab.props.style).minHeight).toBeGreaterThanOrEqual(44);
  }
});

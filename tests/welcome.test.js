import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react-native';
import { Linking, StyleSheet } from 'react-native';
import { PRIVACY_POLICY_URL } from '../src/components/PrivacyPolicyLink';
import { useWelcomeGate, welcomePhaseFor } from '../src/hooks/useWelcomeGate';
import { requestWelcomeReplay } from '../src/hooks/welcomeReplay';
import WelcomeScreen, { ALL_WELCOME_STEPS } from '../src/screens/WelcomeScreen';
import { RideControlsModal } from '../src/screens/components/tracker/RideControlsModal';
import { acceptSafetyNotice } from '../src/services/safetyNoticeStorage';
import { colors } from '../src/shared/theme';
import { memoryStorage } from './helpers/memoryStorage';

jest.mock('@react-native-async-storage/async-storage', () => require('./helpers/memoryStorage').asyncStorageMock);
jest.mock('expo-task-manager', () => ({ defineTask: () => {} }));
jest.mock('expo-location', () => ({
  requestForegroundPermissionsAsync: async () => {
    globalThis.__welcomeGps.calls.push('foreground');
    return { granted: globalThis.__welcomeGps.foreground };
  },
  getForegroundPermissionsAsync: async () => ({ granted: globalThis.__welcomeGps.foreground }),
  requestBackgroundPermissionsAsync: async () => {
    globalThis.__welcomeGps.calls.push('background');
    return { granted: true };
  },
}));

const SAFETY_KEY = '@moto-routes/safety-notice';
const WELCOME_KEY = '@moto-routes/welcome';
const MOTORCYCLES_KEY = '@moto-routes/motorcycles';
const ACTIVE_KEY = '@moto-routes/active-motorcycle';
const flat = (style) => StyleSheet.flatten(style);
// Decorative icons are hidden from VoiceOver, so they are looked up among hidden elements too.
const decorative = (testID) => screen.getByTestId(testID, { includeHiddenElements: true });

beforeEach(() => {
  memoryStorage.reset();
  globalThis.__welcomeGps = { foreground: true, calls: [] };
});

describe('when the welcome shows', () => {
  test('the rule: new install, halfway, old install, safety update', () => {
    expect(welcomePhaseFor(null, 'never')).toBe('firstRun');
    expect(welcomePhaseFor('started', 'current')).toBe('firstRun');
    // Installs from before the welcome accepted the safety notice: no welcome.
    expect(welcomePhaseFor(null, 'current')).toBe('none');
    expect(welcomePhaseFor('completed', 'current')).toBe('none');
    // SAFETY_NOTICE_VERSION went up: only the safety screen.
    expect(welcomePhaseFor(null, 'outdated')).toBe('safetyUpdate');
    expect(welcomePhaseFor('completed', 'outdated')).toBe('safetyUpdate');
  });

  test('first launch opens it and remembers it started; finishing stores it as completed', async () => {
    const { result } = await renderHook(() => useWelcomeGate());
    await waitFor(() => expect(result.current.phase).toBe('firstRun'));
    await waitFor(() => expect(memoryStorage.json(WELCOME_KEY).status).toBe('started'));
    await act(async () => result.current.finish());
    expect(result.current.phase).toBe('none');
    await waitFor(() => expect(memoryStorage.json(WELCOME_KEY).status).toBe('completed'));
  });

  test('an install that already accepted the safety notice goes straight to the app', async () => {
    await acceptSafetyNotice();
    const { result } = await renderHook(() => useWelcomeGate());
    await waitFor(() => expect(result.current.phase).toBe('none'));
    expect(memoryStorage.values.has(WELCOME_KEY)).toBe(false);
  });

  test('an older safety notice shows only the safety screen', async () => {
    memoryStorage.values.set(SAFETY_KEY, JSON.stringify({ version: 0, acceptedAt: '2026-01-01T00:00:00.000Z' }));
    const { result } = await renderHook(() => useWelcomeGate());
    await waitFor(() => expect(result.current.phase).toBe('safetyUpdate'));
  });

  test('development: "Ver bienvenida otra vez" replays the whole welcome over the app', async () => {
    await acceptSafetyNotice();
    const { result } = await renderHook(() => useWelcomeGate());
    await waitFor(() => expect(result.current.phase).toBe('none'));
    await act(async () => requestWelcomeReplay());
    expect(result.current.phase).toBe('replay');
    await act(async () => result.current.finish());
    expect(result.current.phase).toBe('none');
  });
});

describe('<WelcomeScreen /> (Figma "Bienvenida" 1–4)', () => {
  const dots = () => screen.getAllByTestId('welcome-dot').map((dot) => flat(dot.props.style));

  test('the four screens in order: permissions, safety and the motorcycle in use', async () => {
    const onFinish = jest.fn();
    await render(<WelcomeScreen steps={ALL_WELCOME_STEPS} onFinish={onFinish} />);

    // 1: MOTOROUTES, the helmet panel and four segments, the first one orange.
    expect(screen.getByText('MOTOROUTES')).toBeOnTheScreen();
    expect(screen.getByText('Cada curva, registrada.')).toBeOnTheScreen();
    expect(decorative('helmet-logo')).toBeOnTheScreen();
    expect(screen.queryByTestId('helmet-logo')).not.toBeOnTheScreen(); // not read by VoiceOver
    expect(screen.getByText('Planifica rutas con curvas')).toBeOnTheScreen();
    expect(dots()).toHaveLength(4);
    expect(dots()[0]).toMatchObject({ backgroundColor: colors.primary });
    expect(dots()[1]).toMatchObject({ backgroundColor: colors.metal });
    await fireEvent.press(screen.getByText('EMPEZAR'));

    // 2: "While Using" first, then "Always".
    expect(screen.getByText('Graba aunque bloquees el móvil')).toBeOnTheScreen();
    expect(screen.getByText('Tus rutas se quedan en tu iPhone')).toBeOnTheScreen();
    expect(dots()[1]).toMatchObject({ backgroundColor: colors.primary });
    await fireEvent.press(screen.getByText('PERMITIR UBICACIÓN'));
    await waitFor(() => expect(screen.getByText('Tu seguridad, primero')).toBeOnTheScreen());
    expect(globalThis.__welcomeGps.calls).toEqual(['foreground', 'background']);

    // 3: the rules numbered 01–04 as in Figma; the numbers are not read aloud.
    expect(screen.getByText('Las normas mandan')).toBeOnTheScreen();
    expect(screen.queryByText('03')).not.toBeOnTheScreen();
    expect(screen.getByText('03', { includeHiddenElements: true })).toBeTruthy();
    // The acceptance is stored with its version, as with the old notice.
    await fireEvent.press(screen.getByLabelText('Entendido, aceptar el aviso de seguridad'));
    await waitFor(() => expect(memoryStorage.json(SAFETY_KEY)).toMatchObject({ version: 1 }));

    // 4: checked like the Garaje form, then saved as the motorcycle in use.
    expect(screen.getByText('¿Con qué moto sales?')).toBeOnTheScreen();
    expect(screen.getByText('Primera moto')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('GUARDAR Y EMPEZAR'));
    expect(screen.getByRole('alert')).toHaveTextContent('Indica la marca y el modelo de la moto.');
    await fireEvent.changeText(screen.getByLabelText('Marca'), 'Yamaha');
    await fireEvent.changeText(screen.getByLabelText('Modelo'), 'MT-07');
    await fireEvent.press(screen.getByText('GUARDAR Y EMPEZAR'));
    expect(screen.getByRole('alert')).toHaveTextContent('Introduce un año de fabricación válido.');
    await fireEvent.changeText(screen.getByLabelText('Año'), '2021');
    await fireEvent.changeText(screen.getByLabelText('Kilómetros'), '18420,5');
    expect(onFinish).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText('GUARDAR Y EMPEZAR'));
    await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(1));

    const [saved] = memoryStorage.json(MOTORCYCLES_KEY);
    expect(saved).toMatchObject({ brand: 'Yamaha', model: 'MT-07', year: 2021, plate: '', odometerKm: 18420.5 });
    expect(memoryStorage.values.get(ACTIVE_KEY)).toBe(saved.id);
  });

  test('Android: «Mientras se usa la app» is enough (a notification while recording), never «Permitir siempre»', async () => {
    const { Platform } = require('react-native');
    jest.replaceProperty(Platform, 'OS', 'android');
    try {
      await render(<WelcomeScreen steps={ALL_WELCOME_STEPS} onFinish={jest.fn()} />);
      await fireEvent.press(screen.getByText('EMPEZAR'));
      expect(screen.getByText(/elige «Mientras se usa la app»/)).toBeOnTheScreen();
      expect(screen.queryByText(/Permitir siempre/)).not.toBeOnTheScreen();
      expect(screen.getByText('Tus rutas se quedan en tu móvil')).toBeOnTheScreen();
      await fireEvent.press(screen.getByText('PERMITIR UBICACIÓN'));
      await waitFor(() => expect(screen.getByText('Tu seguridad, primero')).toBeOnTheScreen());
      expect(globalThis.__welcomeGps.calls).toEqual(['foreground']);
    } finally {
      jest.restoreAllMocks();
    }
  });

  test('a denied permission or "Ahora no" carries on; "Lo haré más tarde" saves no motorcycle', async () => {
    globalThis.__welcomeGps.foreground = false;
    const onFinish = jest.fn();
    await render(<WelcomeScreen steps={ALL_WELCOME_STEPS} onFinish={onFinish} />);
    await fireEvent.press(screen.getByText('EMPEZAR'));
    await fireEvent.press(screen.getByText('PERMITIR UBICACIÓN'));
    await waitFor(() => expect(screen.getByText('Tu seguridad, primero')).toBeOnTheScreen());
    // Without "While Using", iOS is not asked for "Always".
    expect(globalThis.__welcomeGps.calls).toEqual(['foreground']);

    await render(<WelcomeScreen steps={ALL_WELCOME_STEPS} onFinish={onFinish} />);
    await fireEvent.press(screen.getByText('EMPEZAR'));
    await fireEvent.press(screen.getByText('Ahora no'));
    expect(screen.getByText('Tu seguridad, primero')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('ENTENDIDO'));
    await fireEvent.press(screen.getByText('Lo haré más tarde'));
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(memoryStorage.values.has(MOTORCYCLES_KEY)).toBe(false);
  });

  test('after a safety update only that screen shows, without progress dots', async () => {
    const onFinish = jest.fn();
    await render(<WelcomeScreen steps={['safety']} onFinish={onFinish} />);
    expect(screen.queryByTestId('welcome-dot')).not.toBeOnTheScreen();
    expect(screen.getByText('La app puede fallar')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('ENTENDIDO'));
    expect(onFinish).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(memoryStorage.values.has(SAFETY_KEY)).toBe(true));
  });
});

test('Salida controls offer "Ver bienvenida otra vez" in development', async () => {
  const onReplayWelcome = jest.fn();
  await render(
    <RideControlsModal
      visible
      onClose={() => {}}
      statusTitle="GPS ACTIVO"
      errors={[]}
      isSearchingGps={false}
      canRetryLocation={false}
      onRetryLocation={() => {}}
      canRetryHazards={false}
      onRetryHazards={() => {}}
      showMotorcycles={false}
      motorcycles={[]}
      selectedMotorcycleId={null}
      onSelectMotorcycle={() => {}}
      onAddMotorcycle={() => {}}
      canCloseShownRoute={false}
      onCloseShownRoute={() => {}}
      averageSpeedKmh={null}
      onReplayWelcome={onReplayWelcome}
    />,
  );
  await fireEvent.press(screen.getByText('Ver bienvenida otra vez'));
  expect(onReplayWelcome).toHaveBeenCalledTimes(1);
});

test('"Política de privacidad" opens the published policy, from the safety screen and from Salida', async () => {
  const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  expect(PRIVACY_POLICY_URL).toBe('https://wool-vest-010.notion.site/PRIVACIDAD-58b73ff18e8782e4a09c01913325db64');
  await render(<WelcomeScreen steps={['safety']} onFinish={() => {}} />);
  await fireEvent.press(screen.getByRole('link', { name: 'Política de privacidad' }));
  expect(openURL).toHaveBeenLastCalledWith(PRIVACY_POLICY_URL);

  await render(
    <RideControlsModal
      visible
      onClose={() => {}}
      statusTitle="GPS ACTIVO"
      errors={[]}
      isSearchingGps={false}
      canRetryLocation={false}
      onRetryLocation={() => {}}
      canRetryHazards={false}
      onRetryHazards={() => {}}
      showMotorcycles={false}
      motorcycles={[]}
      selectedMotorcycleId={null}
      onSelectMotorcycle={() => {}}
      onAddMotorcycle={() => {}}
      canCloseShownRoute={false}
      onCloseShownRoute={() => {}}
      averageSpeedKmh={null}
      onReplayWelcome={() => {}}
    />,
  );
  await fireEvent.press(screen.getByRole('link', { name: 'Política de privacidad' }));
  expect(openURL).toHaveBeenCalledTimes(2);
  openURL.mockRestore();
});

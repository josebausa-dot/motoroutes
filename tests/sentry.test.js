import { fireEvent, render, screen } from '@testing-library/react-native';
import CrashFallback from '../src/components/CrashFallback';
import { hostOnly, scrubBreadcrumb, scrubEvent, scrubLocation } from '../src/services/sentryPrivacy';

const Sentry = jest.requireMock('@sentry/react-native');

describe('Sentry setup (P2.6)', () => {
  test('starts disabled in development, without personal data or tracing, and with the privacy hooks', () => {
    jest.isolateModules(() => {
      require('../src/services/sentry');
    });
    const options = Sentry.init.mock.calls.at(-1)[0];
    expect(options.dsn).toMatch(/^https:\/\/[0-9a-f]+@o\d+\.ingest\.de\.sentry\.io\/\d+$/);
    // Jest runs with __DEV__ = true: nothing is sent while developing.
    expect(options.enabled).toBe(false);
    expect(options).toMatchObject({
      sendDefaultPii: false,
      tracesSampleRate: 0,
      attachScreenshot: false,
      attachViewHierarchy: false,
      enableCaptureFailedRequests: false,
    });
    expect(options.beforeSend({ user: { ip_address: '1.2.3.4' } }).user).toEqual({ ip_address: null });
    expect(options.beforeBreadcrumb({ category: 'console', message: 'x' })).toBeNull();
  });
});

describe('what Sentry may receive', () => {
  test('events lose the IP, the device name, any position and the full request URL', () => {
    const event = {
      message: 'Fallo en 40.41678, -3.70379',
      user: { id: 'x', ip_address: '{{auto}}', email: 'a@b.c' },
      contexts: { device: { name: 'iPhone de alguien', model: 'iPhone16,2' }, geo: { city: 'Madrid' } },
      request: { url: 'https://router.project-osrm.org/route/v1/driving/-3.70379,40.41678;-3.8,40.5' },
      extra: { location: { coords: { latitude: 40.4, longitude: -3.7 } }, distanceKm: 12.3 },
      exception: { values: [{ type: 'Error', value: 'Sin datos' }] },
    };
    const scrubbed = scrubEvent(event);
    expect(scrubbed.user).toEqual({ ip_address: null });
    expect(scrubbed.contexts.device).toEqual({ model: 'iPhone16,2' });
    expect(scrubbed.contexts.geo).toBeUndefined();
    expect(scrubbed.request.url).toBe('https://router.project-osrm.org/[eliminado]');
    expect(scrubbed.message).toBe('Fallo en [eliminado]');
    expect(scrubbed.extra).toEqual({ location: '[eliminado]', distanceKm: 12.3 });
    expect(scrubbed.exception).toEqual(event.exception);
    expect(JSON.stringify(scrubbed)).not.toMatch(/40\.4|3\.70|iPhone de alguien/);
  });

  test('console breadcrumbs are dropped and network ones keep only the host', () => {
    expect(scrubBreadcrumb({ category: 'console', message: 'lat 40.41678, -3.70379' })).toBeNull();
    const fetch = scrubBreadcrumb({
      category: 'fetch',
      data: { url: 'https://overpass-api.de/api/interpreter?data=around:12000,40.41678,-3.70379', method: 'POST' },
    });
    expect(fetch.data).toEqual({ url: 'https://overpass-api.de/[eliminado]', method: 'POST' });
    const navigation = scrubBreadcrumb({ category: 'navigation', data: { to: 'RideDetail', points: [1, 2] } });
    expect(navigation.data).toEqual({ to: 'RideDetail', points: '[eliminado]' });
  });

  test('helpers keep everything that is not a position', () => {
    expect(scrubLocation({ a: [1, 'texto 1.5'], b: null })).toEqual({ a: [1, 'texto 1.5'], b: null });
    expect(hostOnly('not a url')).toBe('[eliminado]');
  });
});

test('the crash screen explains what happened and retries', async () => {
  const resetError = jest.fn();
  await render(<CrashFallback resetError={resetError} />);
  expect(screen.getByRole('header')).toHaveTextContent('Algo ha fallado');
  await fireEvent.press(screen.getByText('REINTENTAR'));
  expect(resetError).toHaveBeenCalledTimes(1);
});

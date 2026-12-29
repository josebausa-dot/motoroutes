import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react-native';
import { useRoadHazards } from '../src/hooks/useRoadHazards';
import { HazardBanner, HazardMarkers, ReportHazardModal } from '../src/screens/components/RoadHazardUI';
import { deleteRoadHazard, loadRoadHazards, saveRoadHazard } from '../src/services/roadHazardStorage';
import { createExampleHazards, getNearbyHazards } from '../src/utils/roadHazards';
import { memoryStorage } from './helpers/memoryStorage';
import { colors } from '../src/shared/theme';

jest.mock('@react-native-async-storage/async-storage', () => require('./helpers/memoryStorage').asyncStorageMock);
jest.mock('react-native-maps', () => require('./helpers/mapsMock'));
jest.mock('expo-speech', () => ({ speak: (...args) => globalThis.__spoken.push(args) }));
jest.mock('react-native-safe-area-context', () => ({
  ...require('react-native-safe-area-context/jest/mock').default,
  useSafeAreaInsets: () => ({ top: 0, bottom: 34, left: 0, right: 0 }),
}));

const KEY = '@moto-routes/road-hazards';
const madrid = { latitude: 40, longitude: -3 };
const hazard = (overrides = {}) => ({
  id: 'real', type: 'police', title: 'Control', latitude: 40, longitude: -3,
  createdAt: new Date().toISOString(), ...overrides,
});

beforeEach(() => {
  memoryStorage.reset();
  globalThis.__spoken = [];
});

describe('proximity and storage', () => {
  test('proximity uses a strict 500 metre radius, including examples near both poles', () => {
    const origin = { latitude: 0, longitude: 0 };
    const latitudeAt = (meters) => meters / 6_371_000 * 180 / Math.PI;
    const at = (id, meters) => ({ id, latitude: latitudeAt(meters), longitude: 0 });
    const nearby = getNearbyHazards([at('outside', 500.1), at('inside', 499.9)], origin);
    expect(nearby.map((item) => item.hazard.id)).toEqual(['inside']);
    expect(nearby[0].distance).toBeCloseTo(499.9, 3);
    expect(getNearbyHazards([at('inside', 10)], null)).toHaveLength(0);
    for (const latitude of [-90, 90]) {
      const examples = createExampleHazards({ latitude, longitude: 0 });
      expect(examples).toHaveLength(3);
      expect(getNearbyHazards(examples, { latitude, longitude: 0 })).toHaveLength(3);
      expect(examples.every((item) => item.title.startsWith('Ejemplo:') && Math.abs(item.latitude) <= 90)).toBe(true);
    }
  });

  test('local hazards survive reload, serialize writes, and do not recreate deleted examples', async () => {
    const examples = await loadRoadHazards(madrid, true);
    expect(examples).toHaveLength(3);
    await Promise.all([saveRoadHazard(hazard()), deleteRoadHazard(examples[0].id)]);
    const reloaded = await loadRoadHazards({ latitude: 41, longitude: -4 }, true);
    expect(reloaded).toHaveLength(3);
    expect(reloaded.map((item) => item.id)).toContain('real');
    expect(reloaded.map((item) => item.id)).not.toContain(examples[0].id);
    for (const item of reloaded) await deleteRoadHazard(item.id);
    expect(await loadRoadHazards({ latitude: 41, longitude: -4 }, true)).toHaveLength(0);
  });

  test('storage rejects corrupted data and write failures without losing saved hazards', async () => {
    memoryStorage.values.set(KEY, '{');
    await expect(loadRoadHazards(madrid, true)).rejects.toThrow(/no son válidos/);
    expect(memoryStorage.values.get(KEY)).toBe('{');
    memoryStorage.values.delete(KEY);
    const examples = await loadRoadHazards(madrid, true);
    memoryStorage.failWrites = true;
    await expect(deleteRoadHazard(examples[0].id)).rejects.toThrow(/disk full/);
    memoryStorage.failWrites = false;
    expect(await loadRoadHazards(madrid, true)).toHaveLength(3);
    expect(() => saveRoadHazard({ ...examples[0], latitude: 100 })).toThrow(/datos válidos/);
  });

  test('corrupted hazards are quarantined while valid ones keep loading', async () => {
    const valid = hazard({ id: 'ok', type: 'radar', title: 'Radar' });
    memoryStorage.values.set(KEY, JSON.stringify([valid, { ...valid, id: 'bad', type: 'unknown' }]));
    expect((await loadRoadHazards(madrid, true)).map((item) => item.id)).toEqual(['ok']);
    expect(memoryStorage.json('@moto-routes/quarantine').map((entry) => [entry.source, entry.record.id]))
      .toEqual([[KEY, 'bad']]);
  });

  test('production builds never create example hazards', async () => {
    expect(await loadRoadHazards(madrid, false)).toEqual([]);
    expect(memoryStorage.values.get(KEY)).toBe('[]');
  });

  test('production builds remove examples stored by an earlier build and keep real hazards', async () => {
    memoryStorage.values.set(KEY, JSON.stringify([...createExampleHazards(madrid), hazard()]));
    expect((await loadRoadHazards(madrid, false)).map((item) => item.id)).toEqual(['real']);
    expect(memoryStorage.json(KEY)).toHaveLength(1);
  });
});

describe('useRoadHazards', () => {
  const renderHazards = (props) =>
    renderHook(({ location, focused }) => useRoadHazards(location, focused), { initialProps: props });

  test('announces each entry once, confirms until exit, and removes persisted hazards', async () => {
    const { result, rerender } = await renderHazards({ location: madrid, focused: true });
    await waitFor(() => expect(result.current.hazards).toHaveLength(3));
    await waitFor(() => expect(globalThis.__spoken).toHaveLength(3));
    expect(globalThis.__spoken.every(([text, options]) => text.includes('Ejemplo:') && options.language === 'es-ES')).toBe(true);

    while (result.current.alert) {
      const id = result.current.alert.hazard.id;
      await act(async () => result.current.confirm(id));
    }
    await rerender({ location: null, focused: true });
    expect(result.current.alert).toBeNull();
    await rerender({ location: madrid, focused: true });
    expect(result.current.alert).toBeNull();
    expect(globalThis.__spoken).toHaveLength(3);

    await rerender({ location: { latitude: 41, longitude: -3 }, focused: true });
    await rerender({ location: madrid, focused: true });
    await waitFor(() => expect(result.current.alert).toBeTruthy());
    expect(globalThis.__spoken).toHaveLength(6);
    const removed = result.current.alert.hazard.id;
    await act(async () => { await result.current.remove(removed); });
    expect(result.current.hazards.map((item) => item.id)).not.toContain(removed);
    expect(memoryStorage.values.get(KEY)).not.toContain(removed);
  });

  test('reporting uses the latest GPS, handles failures, and retains existing markers', async () => {
    const { result, rerender } = await renderHazards({ location: madrid, focused: true });
    await waitFor(() => expect(result.current.hazards).toHaveLength(3));
    await rerender({ location: null, focused: true });
    let reported;
    await act(async () => { reported = await result.current.report('police'); });
    expect(reported).toBe(false);
    expect(result.current.error).toMatch(/GPS/);

    await rerender({ location: { latitude: 40.1, longitude: -3.1 }, focused: true });
    memoryStorage.failWrites = true;
    await act(async () => { reported = await result.current.report('police'); });
    expect(reported).toBe(false);
    expect(result.current.hazards).toHaveLength(3);
    expect(result.current.error).toBeTruthy();

    memoryStorage.failWrites = false;
    await act(async () => { reported = await result.current.report('police'); });
    expect(reported).toBe(true);
    expect(result.current.hazards[0]).toMatchObject({ type: 'police', latitude: 40.1, longitude: -3.1 });
    expect(memoryStorage.json(KEY)[0].type).toBe('police');
  });

  test('only announces while Salida is focused and reports speech errors', async () => {
    const { result, rerender } = await renderHazards({ location: madrid, focused: false });
    await waitFor(() => expect(result.current.hazards).toHaveLength(3));
    expect(globalThis.__spoken).toHaveLength(0);
    await rerender({ location: madrid, focused: true });
    await waitFor(() => expect(globalThis.__spoken).toHaveLength(3));
    await act(async () => globalThis.__spoken[0][1].onError(new Error('speech unavailable')));
    expect(result.current.error).toMatch(/voz/);
  });
});

describe('hazard UI', () => {
  const types = ['radar', 'gravel', 'roadwork', 'police'];
  const icons = ['cctv', 'alert-rhombus', 'traffic-cone', 'shield-alert'];

  test('markers show the type icon and colour, and are drawn once (P2.4)', async () => {
    const hazards = types.map((type) => hazard({ id: type, type, title: type }));
    await render(<HazardMarkers hazards={hazards} />);
    types.forEach((type, index) => {
      const marker = screen.getByTestId(`marker-${type}`);
      expect(marker.props.coordinate.latitude).toBe(40);
      expect(marker.props.tracksViewChanges).toBe(false);
      const icon = screen.getByTestId(`icon-${icons[index]}`);
      expect(icon.props.style.borderColor).toBe(index === 0 ? colors.danger : colors.hazard);
    });
  });

  test('the banner shows the rounded distance and both actions', async () => {
    const onConfirm = jest.fn();
    const onRemove = jest.fn();
    await render(
      <HazardBanner hazard={hazard({ type: 'radar', title: 'Radar' })} distance={123.6} busy={false} onConfirm={onConfirm} onRemove={onRemove} />,
    );
    expect(screen.getByText('Radar · 124 m')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Confirmar'));
    await fireEvent.press(screen.getByText('Ya no está'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onRemove).toHaveBeenCalledTimes(1);
  });

  test('the report sheet offers the four types with their icons', async () => {
    const onReport = jest.fn();
    await render(
      <ReportHazardModal visible busy={false} canReport hasLocation error={null} onClose={() => {}} onReport={onReport} />,
    );
    const title = screen.getByText('Reportar peligro');
    expect(title).toBeOnTheScreen();
    const options = screen.getAllByRole('button').filter((button) => button.props.accessibilityLabel !== 'Cerrar');
    expect(options).toHaveLength(4);
    for (const [index, option] of options.entries()) {
      expect(screen.getByTestId(`icon-${icons[index]}`)).toBeOnTheScreen();
      await fireEvent.press(option);
    }
    expect(onReport.mock.calls.map(([type]) => type)).toEqual(types);
  });
});

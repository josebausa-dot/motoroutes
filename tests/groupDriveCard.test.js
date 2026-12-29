import { Text } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { memoryStorage } from './helpers/memoryStorage';
import {
  GROUP_CARD_KEY,
  resetGroupCardModeForTests,
} from '../src/services/groupRides/live/groupCardSetting';
import {
  GROUP_ALERT_SHOW_MS,
  GroupDriveCard,
  compactHeadline,
  groupAlertCount,
  groupListRows,
  useGroupAlertFlash,
} from '../src/screens/components/tracker/GroupDriveCard';
import { centreAbove } from '../src/screens/components/tracker/useTrackerMap';
import { driveMapHeight } from '../src/screens/components/tracker/trackerLayout';

jest.mock('@react-native-async-storage/async-storage', () => require('./helpers/memoryStorage').asyncStorageMock);
jest.mock('react-native-maps', () => require('./helpers/mapsMock'));
jest.mock('expo-apple-authentication', () => require('./helpers/accountMocks').appleMock);
jest.mock('expo-crypto', () => require('./helpers/accountMocks').cryptoMock);
jest.mock('../src/services/supabase/supabaseClient', () => require('./helpers/accountMocks').clientMock);

const row = (userId, name, percent, detail, state = 'ok', isMe = false) => ({
  userId, name, isMe, color: isMe ? null : '#A78BFA', state, rank: 1, percent, toFirstMeters: 0, toLastMeters: 0, detail,
});
const rows = [
  row('u2', 'Carlos', 42, 'en cabeza'),
  row('me', 'Tú', 38, 'a 600 m del 1.º', 'ok', true),
  row('u3', 'Ana', 30, 'descolgado · 2,5 km', 'behind'),
];
const summary = { hasRoute: true, spanMeters: 2500, spreadMeters: null };

function Card({ speedKmh, simulating = false, onLeave = jest.fn() }) {
  return (
    <GroupDriveCard
      rows={rows}
      riders={3}
      summary={summary}
      speedKmh={speedKmh}
      simulating={simulating}
      maxRows={3}
      onViewGroup={jest.fn()}
      onLeave={onLeave}
    />
  );
}

const COMPACT_LABEL = 'Grupo: 3 motos, 2,5 km de cabeza a cola, 1 aviso. Toca para ver la lista.';
const FOLD_LABEL = 'GRUPO · 3 MOTOS · 2,5 KM CABEZA–COLA. Toca para plegar la lista.';

beforeEach(() => {
  memoryStorage.reset();
  resetGroupCardModeForTests();
});

describe('the group card in Salida', () => {
  test('riding, one compact line by default; a tap opens the list and another folds it, and the choice is kept', async () => {
    await render(<Card speedKmh={60} />);
    expect(screen.getByText('GRUPO · 3 · 2,5 KM')).toBeOnTheScreen();
    expect(screen.getByText('1')).toBeOnTheScreen();
    expect(screen.queryByLabelText('Carlos: 42 % de la ruta, en cabeza')).not.toBeOnTheScreen();

    await fireEvent.press(screen.getByLabelText(COMPACT_LABEL));
    expect(screen.getByLabelText('Carlos: 42 % de la ruta, en cabeza')).toBeOnTheScreen();
    expect(screen.getByText('En marcha solo se mira. Para reagrupar o salir, detente.')).toBeOnTheScreen();
    await act(async () => {});
    expect(memoryStorage.json(GROUP_CARD_KEY)).toBe('list');

    await fireEvent.press(screen.getByLabelText(FOLD_LABEL));
    expect(screen.getByLabelText(COMPACT_LABEL)).toBeOnTheScreen();
    await act(async () => {});
    expect(memoryStorage.json(GROUP_CARD_KEY)).toBe('compact');
  });

  test('the list comes back open if it was left open', async () => {
    memoryStorage.values.set(GROUP_CARD_KEY, JSON.stringify('list'));
    await render(<Card speedKmh={60} />);
    await act(async () => {});
    expect(screen.getByLabelText('Ana: 30 % de la ruta, descolgado · 2,5 km')).toBeOnTheScreen();
  });

  test('stopped, the list opens by itself; folded during the stop it stays folded until the next stop', async () => {
    const view = await render(<Card speedKmh={2} />);
    expect(screen.getByText('VER GRUPO')).toBeOnTheScreen();

    await fireEvent.press(screen.getByLabelText(FOLD_LABEL));
    expect(screen.getByLabelText(COMPACT_LABEL)).toBeOnTheScreen();
    await view.rerender(<Card speedKmh={1} />);
    expect(screen.getByLabelText(COMPACT_LABEL)).toBeOnTheScreen();

    await view.rerender(<Card speedKmh={50} />);
    expect(screen.getByLabelText(COMPACT_LABEL)).toBeOnTheScreen();
    await view.rerender(<Card speedKmh={0} />);
    expect(screen.getByText('VER GRUPO')).toBeOnTheScreen();
  });

  test('simulating, the open list keeps PARAR SIMULACIÓN while "riding"', async () => {
    const onLeave = jest.fn();
    await render(<Card speedKmh={60} simulating onLeave={onLeave} />);
    expect(screen.getByText('SIM')).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText(COMPACT_LABEL));
    await fireEvent.press(screen.getByText('PARAR SIMULACIÓN'));
    expect(onLeave).toHaveBeenCalled();
  });

  test('the compact line: the group, its length and how many need watching', () => {
    expect(compactHeadline(4, { hasRoute: true, spanMeters: 12400, spreadMeters: null })).toBe('GRUPO · 4 · 12,4 KM');
    expect(compactHeadline(3, { hasRoute: false, spanMeters: null, spreadMeters: 800 })).toBe('GRUPO · 3 · 800 M');
    expect(compactHeadline(2, { hasRoute: false, spanMeters: null, spreadMeters: null })).toBe('GRUPO · 2');
    expect(compactHeadline(4, { hasRoute: true, spanMeters: 12400, spreadMeters: null }, 'REAGRUPAR · 4,2 KM')).toBe('GRUPO · 4 · REAGRUPAR · 4,2 KM');
    expect(groupAlertCount([...rows, row('u4', 'Luis', 10, 'parado', 'stopped'), row('u5', 'Eva', null, 'sin señal', 'noSignal')])).toBe(2);
  });
});

describe('alerts and the map', () => {
  function Probe({ alert }) {
    const shown = useGroupAlertFlash(alert ? [alert] : []);
    return <Text>{shown ? shown.text : 'nada'}</Text>;
  }

  test('a new alert shows big for a few seconds, then only in the compact line', async () => {
    jest.useFakeTimers();
    try {
      const view = await render(<Probe alert={null} />);
      const ana = { key: 'stopped:u3', text: 'Ana se ha parado' };
      await view.rerender(<Probe alert={ana} />);
      expect(screen.getByText('Ana se ha parado')).toBeOnTheScreen();
      await act(async () => jest.advanceTimersByTime(GROUP_ALERT_SHOW_MS + 10));
      expect(screen.getByText('nada')).toBeOnTheScreen();
      // Still the same alert: it does not come back.
      await view.rerender(<Probe alert={{ ...ana }} />);
      expect(screen.getByText('nada')).toBeOnTheScreen();
      await view.rerender(<Probe alert={{ key: 'behind:u4', text: 'Luis se ha quedado 2,1 km detrás' }} />);
      expect(screen.getByText('Luis se ha quedado 2,1 km detrás')).toBeOnTheScreen();
      // A new alert also shows when another one is already there.
      function Both({ alerts }) {
        const shown = useGroupAlertFlash(alerts);
        return <Text>{shown ? shown.text : 'nada'}</Text>;
      }
      const luis = { key: 'behind:u4', text: 'Luis atrás' };
      const both = await render(<Both alerts={[luis]} />);
      await act(async () => jest.advanceTimersByTime(GROUP_ALERT_SHOW_MS + 10));
      await both.rerender(<Both alerts={[{ key: 'regroup:x', text: 'Llegas al reagrupamiento' }, luis]} />);
      expect(screen.getByText('Llegas al reagrupamiento')).toBeOnTheScreen();
    } finally {
      jest.useRealTimers();
    }
  });

  test('the open list never takes more than its share of the map: iPhone SE, 15 and 15 Pro Max, small Android', () => {
    // Drive-mode maps: SE 667 pt, 15 852 pt, 15 Pro Max 932 pt and an Android of 360 × 640 dp.
    const se = driveMapHeight(667, 20, 0).height;
    const iphone15 = driveMapHeight(852, 59, 34).height;
    const proMax = driveMapHeight(932, 59, 34).height;
    for (const height of [se, iphone15, proMax, driveMapHeight(640, 24, 0).height]) {
      const rows = groupListRows(height);
      expect(112 + rows * 48).toBeLessThanOrEqual(Math.max(height * 0.45, 160));
    }
    expect(groupListRows(se)).toBe(1);
    expect(groupListRows(proMax)).toBeGreaterThanOrEqual(2);
    expect(groupListRows(0)).toBe(3);
  });

  test('the rider is centred above the card, not under it', () => {
    const point = { latitude: 40, longitude: -4 };
    expect(centreAbove(point, 0, 390)).toEqual(point);
    const centre = centreAbove(point, 100, 390);
    expect(centre.longitude).toBe(-4);
    // The centre goes south, so the rider sits 50 pt above the middle.
    const degreesPerPoint = (0.008 * Math.cos((40 * Math.PI) / 180)) / 390;
    expect(point.latitude - centre.latitude).toBeCloseTo(50 * degreesPerPoint, 10);
  });
});

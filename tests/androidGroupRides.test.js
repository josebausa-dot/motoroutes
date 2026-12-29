import { Platform } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { androidFieldText, DateTimeFields } from '../src/screens/components/groupRides/DateTimeFields';
import { syncScheduledNotifications } from '../src/services/notifications/localNotifications';

jest.mock('@react-native-community/datetimepicker', () => ({
  __esModule: true,
  default: (props) => require('react').createElement(require('react-native').View, { testID: props.testID }),
  DateTimePickerAndroid: { open: jest.fn() },
}));

beforeEach(() => {
  jest.clearAllMocks();
  globalThis.__notifications.scheduled = [];
});
afterEach(() => jest.restoreAllMocks());

describe('date and time of a group ride on Android', () => {
  const value = new Date(2026, 11, 22, 9, 30);

  test('two fields with the value; tapping opens Android\'s calendar or clock (24 h)', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const onChange = jest.fn();
    await render(<DateTimeFields value={value} onChange={onChange} />);

    expect(screen.getByText(androidFieldText(value, 'time'))).toBeTruthy();
    await fireEvent.press(screen.getByTestId('picker-date'));
    const dateOptions = DateTimePickerAndroid.open.mock.calls[0][0];
    expect(dateOptions).toMatchObject({ mode: 'date', is24Hour: true, value });
    expect(dateOptions.minimumDate).toBeInstanceOf(Date);

    // A new day keeps the time; a new time keeps the day.
    dateOptions.onValueChange({ type: 'set' }, new Date(2026, 11, 28, 0, 0));
    expect(onChange).toHaveBeenLastCalledWith(new Date(2026, 11, 28, 9, 30));
    await fireEvent.press(screen.getByTestId('picker-time'));
    DateTimePickerAndroid.open.mock.calls[1][0].onValueChange({ type: 'set' }, new Date(2026, 0, 1, 18, 5));
    expect(onChange).toHaveBeenLastCalledWith(new Date(2026, 11, 22, 18, 5));
  });

  test('iPhone keeps its compact pickers and never opens the Android dialog', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    await render(<DateTimeFields value={value} onChange={jest.fn()} />);
    expect(screen.getByTestId('picker-date')).toBeTruthy();
    expect(screen.queryByText(androidFieldText(value, 'time'))).toBeNull();
    expect(DateTimePickerAndroid.open).not.toHaveBeenCalled();
  });
});

describe('reminders on Android', () => {
  const notice = { id: 'mr:ride:1:2026-12-22T08:30', title: 'Quedada en 1 hora', body: 'Ruta del domingo', date: new Date(2026, 11, 22, 8, 30) };

  test('scheduled on the "Avisos" channel, with a date (no exact alarm asked for)', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    await syncScheduledNotifications([notice]);
    expect(globalThis.__notifications.scheduled[0].trigger).toEqual({ type: 'date', date: notice.date, channelId: 'default' });
  });

  test('iPhone: the same trigger as before, without a channel', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    await syncScheduledNotifications([notice]);
    expect(globalThis.__notifications.scheduled[0].trigger).toEqual({ type: 'date', date: notice.date });
  });
});

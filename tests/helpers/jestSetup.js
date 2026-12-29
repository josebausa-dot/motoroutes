// Runs before every test file (see "setupFiles" in package.json).

// Safe areas: the library's own Jest mock (zero insets, a 390×844 frame).
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

// Icons load their fonts through expo-asset, which tests do not need: each icon is
// a plain view whose testID is "icon-<name>", so tests can still check which icon shows.
jest.mock('@expo/vector-icons', () => {
  const { createElement } = require('react');
  const { View } = require('react-native');
  const icon = (set) => {
    const Icon = ({ name, color, size }) =>
      createElement(View, { testID: `icon-${name}`, accessibilityHint: set, style: { width: size, height: size, borderColor: color } });
    Icon.displayName = set;
    return Icon;
  };
  return { Ionicons: icon('Ionicons'), MaterialCommunityIcons: icon('MaterialCommunityIcons') };
});


// Sentry is native: tests get a stand-in that records init and lets the app render.
jest.mock('@sentry/react-native', () => ({
  init: jest.fn(),
  wrap: (component) => component,
  ErrorBoundary: ({ children }) => children,
  captureException: jest.fn(),
}));

// Local notifications: an in-memory iOS. Tests read and prepare it in globalThis.__notifications.
jest.mock('expo-notifications', () => {
  const state = {
    permission: { granted: false, canAskAgain: true },
    grantOnRequest: true,
    requests: 0,
    scheduled: [],
    shown: [],
    handler: null,
    reset() {
      this.permission = { granted: false, canAskAgain: true };
      this.grantOnRequest = true;
      this.requests = 0;
      this.scheduled = [];
      this.shown = [];
    },
  };
  globalThis.__notifications = state;
  return {
    SchedulableTriggerInputTypes: { DATE: 'date', TIME_INTERVAL: 'timeInterval' },
    AndroidImportance: { DEFAULT: 3 },
    setNotificationHandler: (handler) => { state.handler = handler; },
    setNotificationChannelAsync: async () => null,
    getPermissionsAsync: async () => ({ ...state.permission, status: state.permission.granted ? 'granted' : 'undetermined' }),
    requestPermissionsAsync: async () => {
      state.requests += 1;
      state.permission = { granted: state.grantOnRequest, canAskAgain: false };
      return { ...state.permission, status: state.permission.granted ? 'granted' : 'denied' };
    },
    getAllScheduledNotificationsAsync: async () => state.scheduled.map((item) => ({ ...item })),
    cancelScheduledNotificationAsync: async (id) => { state.scheduled = state.scheduled.filter((item) => item.identifier !== id); },
    scheduleNotificationAsync: async ({ identifier, content, trigger }) => {
      if (trigger === null) {
        state.shown.push(content);
        return 'now';
      }
      state.scheduled.push({ identifier, content, trigger });
      return identifier;
    },
  };
});

// Resumen anual → COMPARTIR IMAGEN: the capture and the share sheet, without native code.
jest.mock('react-native-view-shot', () => ({
  captureRef: jest.fn(async () => 'file:///tmp/motoroutes-resumen.png'),
}));
jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(async () => true),
  shareAsync: jest.fn(async () => undefined),
}));

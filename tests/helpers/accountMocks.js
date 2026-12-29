// Stand-ins for accounts (Quedadas): Sign in with Apple, expo-crypto and a
// Supabase client that keeps the profiles in memory. Use with:
//   jest.mock('expo-apple-authentication', () => require('./helpers/accountMocks').appleMock);
//   jest.mock('expo-crypto', () => require('./helpers/accountMocks').cryptoMock);
//   jest.mock('../src/services/supabase/supabaseClient', () => require('./helpers/accountMocks').clientMock);

const appleMock = {
  AppleAuthenticationScope: { FULL_NAME: 0, EMAIL: 1 },
  AppleAuthenticationButtonType: { SIGN_IN: 0 },
  AppleAuthenticationButtonStyle: { WHITE: 0 },
  isAvailableAsync: jest.fn(async () => true),
  signInAsync: jest.fn(),
  AppleAuthenticationButton: ({ onPress }) => {
    const { createElement } = require('react');
    const { Pressable, Text } = require('react-native');
    return createElement(Pressable, { accessibilityRole: 'button', onPress }, createElement(Text, null, 'Iniciar sesión con Apple'));
  },
};

const cryptoMock = {
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  getRandomBytes: jest.fn((count) => new Uint8Array(count).fill(171)),
  digestStringAsync: jest.fn(async (_algorithm, text) => `sha256(${text})`),
};

/** A fake Supabase client: auth, the "profiles" table and functions.invoke. */
function createFakeSupabase() {
  const profiles = new Map();
  let session = null;
  const authListeners = [];

  const table = (name) => {
    let operation = { kind: 'select' };
    const result = () => {
      if (operation.kind === 'insert') profiles.set(operation.row.id, { ...operation.row });
      if (operation.kind === 'update') {
        const current = profiles.get(operation.id);
        if (!current) return { data: null, error: { message: 'not found' } };
        profiles.set(operation.id, { ...current, ...operation.patch });
      }
      const id = operation.kind === 'insert' ? operation.row.id : operation.id;
      return { data: profiles.get(id) ?? null, error: null };
    };
    const builder = {
      select: () => builder,
      insert: (row) => { operation = { kind: 'insert', row }; return builder; },
      update: (patch) => { operation = { kind: 'update', patch }; return builder; },
      eq: (_column, value) => { operation.id = value; return builder; },
      maybeSingle: async () => result(),
      single: async () => result(),
      // group_rides: the rows the server would send (Row Level Security already applied).
      order: async () => (name === 'group_rides' && fake.groupRidesError
        ? { data: null, error: fake.groupRidesError }
        : { data: fake.groupRideRows, error: null }),
    };
    return builder;
  };

  const fake = {
    profiles,
    /** Rows of group_rides with group_ride_members(…, profiles(display_name)). */
    groupRideRows: [],
    /** Set to make the list fail (no connection). */
    groupRidesError: null,
    /** Database functions (create_group_ride, join_group_ride…): { data, error }. */
    rpc: jest.fn(async () => ({ data: null, error: null })),
    setSession(userId) {
      session = userId ? { user: { id: userId }, access_token: `token-${userId}` } : null;
    },
    from: jest.fn(table),
    auth: {
      getSession: jest.fn(async () => ({ data: { session } })),
      signInWithIdToken: jest.fn(async () => {
        session = { user: { id: 'user-1' } };
        return { data: { user: session.user, session }, error: null };
      }),
      signOut: jest.fn(async () => {
        session = null;
        authListeners.forEach((listener) => listener('SIGNED_OUT', null));
        return { error: null };
      }),
      onAuthStateChange: jest.fn((listener) => {
        authListeners.push(listener);
        return { data: { subscription: { unsubscribe() {} } } };
      }),
    },
    functions: {
      invoke: jest.fn(async () => ({ data: { deleted: true }, error: null })),
    },
  };
  return fake;
}

const clientMock = { getSupabase: jest.fn() };

module.exports = { appleMock, cryptoMock, clientMock, createFakeSupabase };

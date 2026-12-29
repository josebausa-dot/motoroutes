import * as SecureStore from 'expo-secure-store';
import { SESSION_CHUNK_SIZE, secureSessionStorage } from '../src/services/supabase/secureSessionStorage';

jest.mock('expo-secure-store', () => {
  const items = new Map();
  return {
    items,
    AFTER_FIRST_UNLOCK: 'AFTER_FIRST_UNLOCK',
    getItemAsync: jest.fn(async (key) => (items.has(key) ? items.get(key) : null)),
    setItemAsync: jest.fn(async (key, value) => { items.set(key, value); }),
    deleteItemAsync: jest.fn(async (key) => { items.delete(key); }),
  };
});

const { items } = jest.requireMock('expo-secure-store');
const KEY = 'sb-project-auth-token';

beforeEach(() => {
  items.clear();
  jest.clearAllMocks();
});

test('a long session is split into pieces in the Keychain and read back whole', async () => {
  const session = 'x'.repeat(SESSION_CHUNK_SIZE * 2 + 10);
  await secureSessionStorage.setItem(KEY, session);
  expect(items.get(`${KEY}.n`)).toBe('3');
  expect([...items.keys()].filter((key) => key !== `${KEY}.n`).every((key) => items.get(key).length <= SESSION_CHUNK_SIZE)).toBe(true);
  expect(await secureSessionStorage.getItem(KEY)).toBe(session);
  // Readable with the phone locked once unlocked after a restart.
  expect(SecureStore.setItemAsync).toHaveBeenCalledWith(`${KEY}.0`, expect.any(String), { keychainAccessible: 'AFTER_FIRST_UNLOCK' });
});

test('a shorter session removes the pieces left over; removeItem deletes everything', async () => {
  await secureSessionStorage.setItem(KEY, 'y'.repeat(SESSION_CHUNK_SIZE * 3));
  await secureSessionStorage.setItem(KEY, 'short');
  expect(await secureSessionStorage.getItem(KEY)).toBe('short');
  expect(items.has(`${KEY}.1`)).toBe(false);
  expect(items.has(`${KEY}.2`)).toBe(false);

  await secureSessionStorage.removeItem(KEY);
  expect(items.size).toBe(0);
  expect(await secureSessionStorage.getItem(KEY)).toBeNull();
});

test('a missing piece means no session; keys with other characters are made safe', async () => {
  await secureSessionStorage.setItem(KEY, 'z'.repeat(SESSION_CHUNK_SIZE + 1));
  items.delete(`${KEY}.1`);
  expect(await secureSessionStorage.getItem(KEY)).toBeNull();

  await secureSessionStorage.setItem('sb:a/b', 'value');
  expect(items.get('sb_a_b.0')).toBe('value');
});

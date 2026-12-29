import * as SecureStore from 'expo-secure-store';

/**
 * Where Supabase keeps the session: the iOS Keychain, through SecureStore.
 * A session (tokens and user) can be a few KB and some iOS versions refused
 * values over about 2 KB, so each value is split into pieces under
 * `<key>.0`, `<key>.1`… with the count under `<key>.n`.
 *
 * AFTER_FIRST_UNLOCK: readable with the phone locked once it has been
 * unlocked after a restart, so a group ride can keep its session while the
 * screen is off.
 */
export const SESSION_CHUNK_SIZE = 1800;

const options: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK };

/** SecureStore keys allow letters, digits, ".", "-" and "_". */
function safeKey(key: string): string {
  return key.replace(/[^A-Za-z0-9._-]/g, '_');
}

async function removeChunks(key: string, from: number, count: number): Promise<void> {
  for (let index = from; index < count; index += 1) {
    await SecureStore.deleteItemAsync(`${key}.${index}`, options);
  }
}

async function storedCount(key: string): Promise<number> {
  const count = Number(await SecureStore.getItemAsync(`${key}.n`, options));
  return Number.isInteger(count) && count > 0 ? count : 0;
}

export const secureSessionStorage = {
  async getItem(name: string): Promise<string | null> {
    const key = safeKey(name);
    const count = await storedCount(key);
    if (count === 0) return null;
    const parts: string[] = [];
    for (let index = 0; index < count; index += 1) {
      const part = await SecureStore.getItemAsync(`${key}.${index}`, options);
      // A missing piece: the session is unusable, as if there were none.
      if (part === null) return null;
      parts.push(part);
    }
    return parts.join('');
  },

  async setItem(name: string, value: string): Promise<void> {
    const key = safeKey(name);
    const previous = await storedCount(key);
    const parts: string[] = [];
    for (let start = 0; start < value.length; start += SESSION_CHUNK_SIZE) {
      parts.push(value.slice(start, start + SESSION_CHUNK_SIZE));
    }
    if (parts.length === 0) parts.push('');
    for (const [index, part] of parts.entries()) {
      await SecureStore.setItemAsync(`${key}.${index}`, part, options);
    }
    await SecureStore.setItemAsync(`${key}.n`, String(parts.length), options);
    // A shorter session than before: remove the pieces left over.
    await removeChunks(key, parts.length, previous);
  },

  async removeItem(name: string): Promise<void> {
    const key = safeKey(name);
    const count = await storedCount(key);
    await SecureStore.deleteItemAsync(`${key}.n`, options);
    await removeChunks(key, 0, count);
  },
};

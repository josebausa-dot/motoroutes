/**
 * In-memory AsyncStorage for tests. Use it with:
 *   jest.mock('@react-native-async-storage/async-storage', () => require('./helpers/memoryStorage').asyncStorageMock);
 * and import { memoryStorage } to read or prepare the stored values.
 */
export const memoryStorage = {
  values: new Map(),
  /** Milliseconds each call waits, to let concurrent writes interleave. */
  delayMs: 0,
  failWrites: false,
  reset() {
    this.values.clear();
    this.delayMs = 0;
    this.failWrites = false;
  },
  /** Parsed JSON stored under a key, or the fallback. */
  json(key, fallback = null) {
    const stored = this.values.get(key);
    return stored === undefined ? fallback : JSON.parse(stored);
  },
};

const wait = () =>
  memoryStorage.delayMs > 0 ? new Promise((resolve) => setTimeout(resolve, memoryStorage.delayMs)) : Promise.resolve();

export const asyncStorageMock = {
  __esModule: true,
  default: {
    async getItem(key) {
      await wait();
      return memoryStorage.values.get(key) ?? null;
    },
    async setItem(key, value) {
      await wait();
      if (memoryStorage.failWrites) throw new Error('disk full');
      memoryStorage.values.set(key, value);
    },
    async removeItem(key) {
      await wait();
      memoryStorage.values.delete(key);
    },
  },
};

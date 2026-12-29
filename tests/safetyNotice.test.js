import { acceptSafetyNotice, getSafetyNoticeStatus, hasAcceptedSafetyNotice } from '../src/services/safetyNoticeStorage';
import { memoryStorage } from './helpers/memoryStorage';

jest.mock('@react-native-async-storage/async-storage', () => require('./helpers/memoryStorage').asyncStorageMock);

const key = '@moto-routes/safety-notice';
const VERSION = jest.requireActual('../src/services/safetyNoticeStorage').SAFETY_NOTICE_VERSION;

beforeEach(() => memoryStorage.reset());

describe('safety notice storage', () => {
  test('the notice is pending until accepted, and stays accepted', async () => {
    expect(await hasAcceptedSafetyNotice()).toBe(false);
    await acceptSafetyNotice();
    expect(await hasAcceptedSafetyNotice()).toBe(true);
    expect(memoryStorage.json(key).version).toBe(VERSION);
  });

  test('corrupt or outdated acceptances show the notice again', async () => {
    memoryStorage.values.set(key, '{not json');
    expect(await hasAcceptedSafetyNotice()).toBe(false);
    memoryStorage.values.set(key, JSON.stringify({ version: 'one', acceptedAt: '2026-01-01T00:00:00.000Z' }));
    expect(await hasAcceptedSafetyNotice()).toBe(false);
    memoryStorage.values.set(key, JSON.stringify({ version: VERSION - 1, acceptedAt: '2026-01-01T00:00:00.000Z' }));
    expect(await hasAcceptedSafetyNotice()).toBe(false);
  });

  test('the status tells "never accepted" apart from an older (or unreadable) acceptance', async () => {
    expect(await getSafetyNoticeStatus()).toBe('never');
    memoryStorage.values.set(key, JSON.stringify({ version: VERSION - 1, acceptedAt: '2026-01-01T00:00:00.000Z' }));
    expect(await getSafetyNoticeStatus()).toBe('outdated');
    memoryStorage.values.set(key, '{not json');
    expect(await getSafetyNoticeStatus()).toBe('outdated');
    await acceptSafetyNotice();
    expect(await getSafetyNoticeStatus()).toBe('current');
  });
});

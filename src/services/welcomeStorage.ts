import AsyncStorage from '@react-native-async-storage/async-storage';

const WELCOME_STORAGE_KEY = '@moto-routes/welcome';

/** "started" while the first-time welcome is open; "completed" once finished. */
export type WelcomeStatus = 'started' | 'completed';

interface WelcomeRecord {
  status: WelcomeStatus;
  updatedAt: string;
}

function isWelcomeRecord(value: unknown): value is WelcomeRecord {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    (record.status === 'started' || record.status === 'completed') &&
    typeof record.updatedAt === 'string' &&
    Number.isFinite(Date.parse(record.updatedAt))
  );
}

/** How far the rider got in the welcome, or null if it never opened (or cannot be read). */
export async function getWelcomeStatus(): Promise<WelcomeStatus | null> {
  const stored = await AsyncStorage.getItem(WELCOME_STORAGE_KEY);
  if (stored === null) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(stored);
    return isWelcomeRecord(parsed) ? parsed.status : null;
  } catch {
    return null;
  }
}

export async function setWelcomeStatus(status: WelcomeStatus): Promise<void> {
  const record: WelcomeRecord = { status, updatedAt: new Date().toISOString() };
  await AsyncStorage.setItem(WELCOME_STORAGE_KEY, JSON.stringify(record));
}

import AsyncStorage from '@react-native-async-storage/async-storage';

const SAFETY_NOTICE_STORAGE_KEY = '@moto-routes/safety-notice';
/** Increase when the notice text changes so every rider reads it again. */
export const SAFETY_NOTICE_VERSION = 1;

interface SafetyNoticeAcceptance {
  version: number;
  acceptedAt: string;
}

function isSafetyNoticeAcceptance(value: unknown): value is SafetyNoticeAcceptance {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const acceptance = value as Record<string, unknown>;
  return (
    typeof acceptance.version === 'number' &&
    Number.isInteger(acceptance.version) &&
    typeof acceptance.acceptedAt === 'string' &&
    Number.isFinite(Date.parse(acceptance.acceptedAt))
  );
}

/**
 * Whether the rider accepted the safety notice: "current" (this version),
 * "outdated" (an older version, or data that cannot be read: something was
 * accepted on this phone) or "never".
 */
export async function getSafetyNoticeStatus(): Promise<'current' | 'outdated' | 'never'> {
  const stored = await AsyncStorage.getItem(SAFETY_NOTICE_STORAGE_KEY);
  if (stored === null) {
    return 'never';
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(stored);
  } catch {
    return 'outdated';
  }
  return isSafetyNoticeAcceptance(parsed) && parsed.version >= SAFETY_NOTICE_VERSION ? 'current' : 'outdated';
}

/**
 * Whether the rider already accepted the current safety notice. Missing,
 * unreadable or outdated data counts as not accepted, so the notice is shown.
 */
export async function hasAcceptedSafetyNotice(): Promise<boolean> {
  return (await getSafetyNoticeStatus()) === 'current';
}

/** Records that the rider accepted the current safety notice. */
export async function acceptSafetyNotice(): Promise<void> {
  const acceptance: SafetyNoticeAcceptance = {
    version: SAFETY_NOTICE_VERSION,
    acceptedAt: new Date().toISOString(),
  };
  await AsyncStorage.setItem(SAFETY_NOTICE_STORAGE_KEY, JSON.stringify(acceptance));
}

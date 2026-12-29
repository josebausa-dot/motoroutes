import AsyncStorage from '@react-native-async-storage/async-storage';

const LEAN_SETTINGS_KEY = '@moto-routes/lean-settings';

interface LeanSettings {
  enabled: boolean;
}

function isLeanSettings(value: unknown): value is LeanSettings {
  return typeof value === 'object' && value !== null && typeof (value as Record<string, unknown>).enabled === 'boolean';
}

/** Whether Salida measures the lean while recording. On unless the rider turned it off. */
export async function getLeanMeasuringEnabled(): Promise<boolean> {
  const stored = await AsyncStorage.getItem(LEAN_SETTINGS_KEY);
  if (stored === null) return true;
  try {
    const parsed: unknown = JSON.parse(stored);
    return isLeanSettings(parsed) ? parsed.enabled : true;
  } catch {
    return true;
  }
}

export async function setLeanMeasuringEnabled(enabled: boolean): Promise<void> {
  const settings: LeanSettings = { enabled };
  await AsyncStorage.setItem(LEAN_SETTINGS_KEY, JSON.stringify(settings));
}

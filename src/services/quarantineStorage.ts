import AsyncStorage from '@react-native-async-storage/async-storage';

const QUARANTINE_STORAGE_KEY = '@moto-routes/quarantine';
let quarantineWriteQueue: Promise<void> = Promise.resolve();

/** A stored record that failed validation, kept aside so it is never lost. */
export interface QuarantinedRecord {
  /** Storage key the record was read from. */
  source: string;
  quarantinedAt: string;
  record: unknown;
}

function isQuarantinedRecord(value: unknown): value is QuarantinedRecord {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const entry = value as Record<string, unknown>;
  return (
    typeof entry.source === 'string' &&
    typeof entry.quarantinedAt === 'string' &&
    'record' in entry
  );
}

async function readQuarantine(): Promise<unknown[]> {
  const stored = await AsyncStorage.getItem(QUARANTINE_STORAGE_KEY);
  if (stored === null) {
    return [];
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(stored);
  } catch (error) {
    throw new Error('La cuarentena de datos guardada no es válida.', { cause: error });
  }
  if (!Array.isArray(parsed)) {
    throw new Error('La cuarentena de datos guardada no es válida.');
  }
  return parsed;
}

/**
 * Appends invalid records to the quarantine key. A record already quarantined
 * from the same source is not added again, so repeated loads do not duplicate it.
 * Unknown entries already in the quarantine are kept untouched.
 */
export function quarantineRecords(source: string, records: unknown[]): Promise<void> {
  if (records.length === 0) {
    return Promise.resolve();
  }
  const operation = quarantineWriteQueue.then(async () => {
    const entries = await readQuarantine();
    const known = new Set(
      entries
        .filter(isQuarantinedRecord)
        .filter((entry) => entry.source === source)
        .map((entry) => JSON.stringify(entry.record)),
    );
    const quarantinedAt = new Date().toISOString();
    const added: QuarantinedRecord[] = [];
    for (const record of records) {
      const serialized = JSON.stringify(record);
      if (!known.has(serialized)) {
        known.add(serialized);
        added.push({ source, quarantinedAt, record });
      }
    }
    if (added.length > 0) {
      await AsyncStorage.setItem(QUARANTINE_STORAGE_KEY, JSON.stringify([...entries, ...added]));
    }
  });
  quarantineWriteQueue = operation.then(() => undefined, () => undefined);
  return operation;
}

/**
 * Keeps the items that pass the guard and moves the rest to the quarantine.
 * If the quarantine cannot be written it throws, so callers never overwrite
 * the original key and lose the invalid records.
 */
export async function partitionAndQuarantine<T>(
  source: string,
  items: unknown[],
  isValid: (value: unknown) => value is T,
): Promise<T[]> {
  const valid: T[] = [];
  const invalid: unknown[] = [];
  for (const item of items) {
    if (isValid(item)) {
      valid.push(item);
    } else {
      invalid.push(item);
    }
  }
  await quarantineRecords(source, invalid);
  return valid;
}

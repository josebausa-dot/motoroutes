import AsyncStorage from '@react-native-async-storage/async-storage';
import type { FuelLog, MaintenanceTask, MotorcyclePapers, PaperKind } from '../types/maintenance';
import { defaultTasks } from '../utils/maintenance';
import { partitionAndQuarantine } from './quarantineStorage';
import { requestNotificationSync } from './notifications/notificationSync';

/**
 * Maintenance and refuels of the garage motorcycles, only on the phone (like the
 * motorcycles). Two keys: tasks and papers together, refuels apart.
 */
export const MAINTENANCE_STORAGE_KEY = '@moto-routes/maintenance';
export const FUEL_LOGS_STORAGE_KEY = '@moto-routes/fuel-logs';

interface MaintenanceData {
  tasks: MaintenanceTask[];
  papers: MotorcyclePapers[];
  /** Motorcycles that already got the default tasks: deleting them all does not bring them back. */
  initialized: string[];
}

export function newId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

const isFiniteNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const isPositiveOrNull = (value: unknown) => value === null || (isFiniteNumber(value) && value > 0);
const isDate = (value: unknown): value is string => typeof value === 'string' && !Number.isNaN(Date.parse(value));
const isDateOrNull = (value: unknown) => value === null || isDate(value);

export function isMaintenanceTask(value: unknown): value is MaintenanceTask {
  if (typeof value !== 'object' || value === null) return false;
  const task = value as Record<string, unknown>;
  return (
    typeof task.id === 'string' && task.id.length > 0 &&
    typeof task.motorcycleId === 'string' &&
    typeof task.name === 'string' && task.name.trim().length > 0 &&
    isPositiveOrNull(task.intervalKm) &&
    isPositiveOrNull(task.intervalMonths) &&
    (task.intervalKm !== null || task.intervalMonths !== null) &&
    isFiniteNumber(task.lastDoneKm) && task.lastDoneKm >= 0 &&
    isDate(task.lastDoneDate)
  );
}

function isPapers(value: unknown): value is MotorcyclePapers {
  if (typeof value !== 'object' || value === null) return false;
  const papers = value as Record<string, unknown>;
  return typeof papers.motorcycleId === 'string' && isDateOrNull(papers.itvExpires) && isDateOrNull(papers.insuranceExpires);
}

export function isFuelLog(value: unknown): value is FuelLog {
  if (typeof value !== 'object' || value === null) return false;
  const log = value as Record<string, unknown>;
  return (
    typeof log.id === 'string' && log.id.length > 0 &&
    typeof log.motorcycleId === 'string' &&
    isDate(log.date) &&
    isFiniteNumber(log.liters) && log.liters > 0 &&
    isFiniteNumber(log.totalEuros) && log.totalEuros >= 0 &&
    isFiniteNumber(log.odometerKm) && log.odometerKm >= 0 &&
    typeof log.station === 'string' &&
    typeof log.fullTank === 'boolean'
  );
}

async function readJson(key: string, what: string): Promise<unknown> {
  const stored = await AsyncStorage.getItem(key);
  if (stored === null) return null;
  try {
    return JSON.parse(stored);
  } catch (error) {
    throw new Error(`${what} guardado no es válido.`, { cause: error });
  }
}

async function readMaintenance(): Promise<MaintenanceData> {
  const parsed = await readJson(MAINTENANCE_STORAGE_KEY, 'El mantenimiento');
  if (parsed === null) return { tasks: [], papers: [], initialized: [] };
  if (typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('El mantenimiento guardado no es válido.');
  const data = parsed as Record<string, unknown>;
  const list = (value: unknown) => (Array.isArray(value) ? value : []);
  return {
    tasks: await partitionAndQuarantine(`${MAINTENANCE_STORAGE_KEY}:tasks`, list(data.tasks), isMaintenanceTask),
    papers: await partitionAndQuarantine(`${MAINTENANCE_STORAGE_KEY}:papers`, list(data.papers), isPapers),
    initialized: list(data.initialized).filter((id): id is string => typeof id === 'string'),
  };
}

async function readFuelLogs(): Promise<FuelLog[]> {
  const parsed = await readJson(FUEL_LOGS_STORAGE_KEY, 'Los repostajes');
  if (parsed === null) return [];
  if (!Array.isArray(parsed)) throw new Error('Los repostajes guardados no son válidos.');
  return partitionAndQuarantine(FUEL_LOGS_STORAGE_KEY, parsed, isFuelLog);
}

// One write queue per key: read-modify-write never loses a change.
let maintenanceQueue: Promise<unknown> = Promise.resolve();
let fuelQueue: Promise<unknown> = Promise.resolve();

function updateMaintenance<T>(update: (data: MaintenanceData) => { data: MaintenanceData; result: T }): Promise<T> {
  const operation = maintenanceQueue.then(async () => {
    const { data, result } = update(await readMaintenance());
    await AsyncStorage.setItem(MAINTENANCE_STORAGE_KEY, JSON.stringify(data));
    return result;
  });
  maintenanceQueue = operation.catch(() => undefined);
  // Tasks and papers decide the date notices.
  return operation.then((result) => {
    void requestNotificationSync();
    return result;
  });
}

function updateFuelLogs(update: (logs: FuelLog[]) => FuelLog[]): Promise<void> {
  const operation = fuelQueue.then(async () => {
    await AsyncStorage.setItem(FUEL_LOGS_STORAGE_KEY, JSON.stringify(update(await readFuelLogs())));
  });
  fuelQueue = operation.catch(() => undefined);
  return operation;
}

export interface MotorcycleMaintenance {
  tasks: MaintenanceTask[];
  papers: MotorcyclePapers;
}

function papersOf(data: MaintenanceData, motorcycleId: string): MotorcyclePapers {
  return data.papers.find((papers) => papers.motorcycleId === motorcycleId)
    ?? { motorcycleId, itvExpires: null, insuranceExpires: null };
}

/**
 * The tasks and papers of a motorcycle. The first time, it creates the default
 * tasks counted from its current odometer and today.
 */
export function loadMotorcycleMaintenance(motorcycleId: string, odometerKm: number, now: Date = new Date()): Promise<MotorcycleMaintenance> {
  return updateMaintenance((data) => {
    const next = data.initialized.includes(motorcycleId)
      ? data
      : {
          ...data,
          tasks: [...data.tasks, ...defaultTasks(motorcycleId, odometerKm, now, newId)],
          initialized: [...data.initialized, motorcycleId],
        };
    return {
      data: next,
      result: { tasks: next.tasks.filter((task) => task.motorcycleId === motorcycleId), papers: papersOf(next, motorcycleId) },
    };
  });
}

/** Tasks and papers of every motorcycle (for the notices in Garaje), without creating anything. */
export async function getAllMaintenance(): Promise<{ tasks: MaintenanceTask[]; papers: MotorcyclePapers[] }> {
  await maintenanceQueue;
  const { tasks, papers } = await readMaintenance();
  return { tasks, papers };
}

/** Adds a task or replaces the one with its ID. */
export function saveMaintenanceTask(task: MaintenanceTask): Promise<void> {
  if (!isMaintenanceTask(task)) return Promise.reject(new Error('La tarea no es válida.'));
  return updateMaintenance((data) => ({
    data: {
      ...data,
      tasks: data.tasks.some((saved) => saved.id === task.id)
        ? data.tasks.map((saved) => (saved.id === task.id ? task : saved))
        : [...data.tasks, task],
    },
    result: undefined,
  }));
}

export function deleteMaintenanceTask(taskId: string): Promise<void> {
  return updateMaintenance((data) => ({ data: { ...data, tasks: data.tasks.filter((task) => task.id !== taskId) }, result: undefined }));
}

/** "Hecho": the task starts again from this odometer and date. */
export function completeMaintenanceTask(taskId: string, odometerKm: number, now: Date = new Date()): Promise<void> {
  return updateMaintenance((data) => ({
    data: {
      ...data,
      tasks: data.tasks.map((task) => (task.id === taskId ? { ...task, lastDoneKm: odometerKm, lastDoneDate: now.toISOString() } : task)),
    },
    result: undefined,
  }));
}

/** Sets (or clears, with null) when the ITV or the insurance expires. */
export function savePaperExpiry(motorcycleId: string, kind: PaperKind, expires: string | null): Promise<void> {
  if (expires !== null && !isDate(expires)) return Promise.reject(new Error('La fecha no es válida.'));
  return updateMaintenance((data) => {
    const current = papersOf(data, motorcycleId);
    const updated = kind === 'itv' ? { ...current, itvExpires: expires } : { ...current, insuranceExpires: expires };
    return {
      data: { ...data, papers: [...data.papers.filter((papers) => papers.motorcycleId !== motorcycleId), updated] },
      result: undefined,
    };
  });
}

/** Every refuel of every motorcycle (any order): for the year summary. */
export async function getAllFuelLogs(): Promise<FuelLog[]> {
  await fuelQueue;
  return readFuelLogs();
}

/** Refuels of a motorcycle (any order). */
export async function getFuelLogs(motorcycleId: string): Promise<FuelLog[]> {
  await fuelQueue;
  return (await readFuelLogs()).filter((log) => log.motorcycleId === motorcycleId);
}

/** Adds a refuel or replaces the one with its ID. */
export function saveFuelLog(log: FuelLog): Promise<void> {
  if (!isFuelLog(log)) return Promise.reject(new Error('El repostaje no es válido.'));
  return updateFuelLogs((logs) =>
    logs.some((saved) => saved.id === log.id) ? logs.map((saved) => (saved.id === log.id ? log : saved)) : [...logs, log]);
}

export function deleteFuelLog(logId: string): Promise<void> {
  return updateFuelLogs((logs) => logs.filter((log) => log.id !== logId));
}

/** How many tasks and refuels a motorcycle has, for the delete confirmation. */
export async function countMotorcycleRecords(motorcycleId: string): Promise<{ tasks: number; fuelLogs: number }> {
  const [{ tasks }, logs] = await Promise.all([getAllMaintenance(), getFuelLogs(motorcycleId)]);
  return { tasks: tasks.filter((task) => task.motorcycleId === motorcycleId).length, fuelLogs: logs.length };
}

/** When a motorcycle is deleted: its tasks, papers and refuels go too. */
export async function deleteMotorcycleRecords(motorcycleId: string): Promise<void> {
  await Promise.all([
    updateMaintenance((data) => ({
      data: {
        tasks: data.tasks.filter((task) => task.motorcycleId !== motorcycleId),
        papers: data.papers.filter((papers) => papers.motorcycleId !== motorcycleId),
        initialized: data.initialized.filter((id) => id !== motorcycleId),
      },
      result: undefined,
    })),
    updateFuelLogs((logs) => logs.filter((log) => log.motorcycleId !== motorcycleId)),
  ]);
}

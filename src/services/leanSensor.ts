import { DeviceMotion } from 'expo-sensors';
import { Platform } from 'react-native';
import {
  calibrationFromGravity,
  LeanEstimator,
  LeanPeaks,
  StillnessDetector,
  type MotionSample,
  type Vector3,
} from '../utils/lean';

/**
 * The lean sensor while a ride is recorded: DeviceMotion (gyroscope fused by
 * the system) at 20 Hz, the estimate of utils/lean and the ride's maximums.
 * Only runs between startLeanSensor and stopLeanSensor (battery). The screen
 * only hears about it four times a second.
 */
export type LeanStatus = 'off' | 'unavailable' | 'calibrating' | 'measuring';

export interface LeanSnapshot {
  status: LeanStatus;
  /** Current lean (right positive), or null below 15 km/h or without a reading. */
  leanDeg: number | null;
  maxLeftDeg: number;
  maxRightDeg: number;
}

const UPDATE_INTERVAL_MS = 50;
const SCREEN_INTERVAL_MS = 250;

let subscription: { remove: () => void } | null = null;
let starting = false;
let estimator: LeanEstimator | null = null;
let stillness = new StillnessDetector();
let peaks = new LeanPeaks();
let speedKmh: number | null = null;
let snapshot: LeanSnapshot = { status: 'off', leanDeg: null, maxLeftDeg: 0, maxRightDeg: 0 };
let lastShown = 0;
const listeners = new Set<(snapshot: LeanSnapshot) => void>();

function isNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function readVector(value: unknown, keys: readonly [string, string, string]): Vector3 | null {
  if (typeof value !== 'object' || value === null) return null;
  const record = value as Record<string, unknown>;
  const [x, y, z] = keys.map((key) => record[key]);
  return isNumber(x) && isNumber(y) && isNumber(z) ? { x, y, z } : null;
}

/**
 * A DeviceMotion reading as a MotionSample in the phone's axes. The native
 * modules name the gyroscope axes differently: on iOS alpha is Z, beta Y and
 * gamma X; on Android alpha is X, beta Y and gamma Z.
 */
export function toMotionSample(measurement: unknown, platform: string = Platform.OS): MotionSample | null {
  if (typeof measurement !== 'object' || measurement === null) return null;
  const data = measurement as Record<string, unknown>;
  const rate = readVector(data.rotationRate, platform === 'ios' ? ['gamma', 'beta', 'alpha'] : ['alpha', 'beta', 'gamma']);
  if (!rate) return null;
  const rateRecord = data.rotationRate as Record<string, unknown>;
  const withGravity = readVector(data.accelerationIncludingGravity, ['x', 'y', 'z']);
  const userAcceleration = readVector(data.acceleration, ['x', 'y', 'z']);
  const gravity = withGravity && userAcceleration
    ? { x: withGravity.x - userAcceleration.x, y: withGravity.y - userAcceleration.y, z: withGravity.z - userAcceleration.z }
    : withGravity;
  return {
    // The native timestamp is in seconds; it keeps the spacing between readings exact.
    timestamp: isNumber(rateRecord.timestamp) ? rateRecord.timestamp * 1000 : Date.now(),
    rotationRateDeg: rate,
    gravity,
  };
}

function show(next: LeanSnapshot, force = false): void {
  snapshot = next;
  const now = Date.now();
  if (!force && now - lastShown < SCREEN_INTERVAL_MS) return;
  lastShown = now;
  for (const listener of listeners) listener(snapshot);
}

/** Handles one reading: calibrates while there is no calibration, then estimates. */
export function handleMotionSample(sample: MotionSample): void {
  if (!estimator) {
    const gravity = stillness.update(sample, speedKmh);
    const calibration = gravity ? calibrationFromGravity(gravity) : null;
    if (calibration) {
      estimator = new LeanEstimator(calibration);
      show({ ...snapshot, status: 'measuring' }, true);
    }
    return;
  }
  const leanDeg = estimator.update(sample, speedKmh);
  peaks.add(sample.timestamp, leanDeg);
  const statusChanged = snapshot.status !== 'measuring';
  show({ status: 'measuring', leanDeg, maxLeftDeg: peaks.maxLeftDeg, maxRightDeg: peaks.maxRightDeg }, statusChanged);
}

/** Turns the sensor on (recording). Keeps the calibration of the ride if it has one. */
export async function startLeanSensor(): Promise<void> {
  if (subscription || starting) return;
  starting = true;
  try {
    if (!(await DeviceMotion.isAvailableAsync())) {
      show({ ...snapshot, status: 'unavailable', leanDeg: null }, true);
      return;
    }
    DeviceMotion.setUpdateInterval(UPDATE_INTERVAL_MS);
    subscription = DeviceMotion.addListener((measurement) => {
      const sample = toMotionSample(measurement);
      if (sample) handleMotionSample(sample);
    });
    show({ ...snapshot, status: estimator ? 'measuring' : 'calibrating', leanDeg: null }, true);
  } catch {
    show({ ...snapshot, status: 'unavailable', leanDeg: null }, true);
  } finally {
    starting = false;
  }
}

/** Turns the sensor off (pause, finish, measuring disabled). The ride's maximums stay. */
export function stopLeanSensor(): void {
  subscription?.remove();
  subscription = null;
  stillness.reset();
  show({ ...snapshot, status: 'off', leanDeg: null }, true);
}

/** A new ride: calibrate again and start the maximums from zero. */
export function resetLeanRide(): void {
  estimator = null;
  stillness = new StillnessDetector();
  peaks = new LeanPeaks();
  show({ status: subscription ? 'calibrating' : 'off', leanDeg: null, maxLeftDeg: 0, maxRightDeg: 0 }, true);
}

/** The latest GPS speed; the turn formula needs it. Null while paused or without speed. */
export function setLeanSpeed(kmh: number | null): void {
  speedKmh = kmh;
}

/** The strongest sustained lean since the previous GPS point, for that point. */
export function takeLeanSincePreviousPoint(): number | null {
  return peaks.takeSegmentPeak();
}

export function getLeanSnapshot(): LeanSnapshot {
  return snapshot;
}

export function subscribeToLean(listener: (snapshot: LeanSnapshot) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

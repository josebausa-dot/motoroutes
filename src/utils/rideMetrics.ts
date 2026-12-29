/** GPS fixes less precise than this are ignored: with poor signal they add 30-100 m jumps. */
export const MAX_POINT_ACCURACY_METERS = 25;
/** The displayed speed is the mean of the last few readings within a short window. */
export const SPEED_WINDOW_SIZE = 5;
export const SPEED_WINDOW_MS = 10_000;

export interface SpeedSample {
  timestamp: number;
  speedKmh: number;
}

/**
 * True when a fix is precise enough to record. iOS reports a negative accuracy
 * for an invalid fix; null or undefined means the device did not report it.
 */
export function isAccurateEnough(accuracy: number | null | undefined): boolean {
  if (accuracy === null || accuracy === undefined) {
    return true;
  }
  return Number.isFinite(accuracy) && accuracy >= 0 && accuracy <= MAX_POINT_ACCURACY_METERS;
}

/** GPS speed (m/s) in km/h. Null when unknown; a negative (invalid) speed counts as stopped. */
export function toSpeedKmh(speedMetersPerSecond: number | null | undefined): number | null {
  if (
    speedMetersPerSecond === null ||
    speedMetersPerSecond === undefined ||
    !Number.isFinite(speedMetersPerSecond)
  ) {
    return null;
  }
  return Math.max(0, speedMetersPerSecond) * 3.6;
}

/** Adds a reading and keeps only the last few within the time window. */
export function addSpeedSample(samples: SpeedSample[], sample: SpeedSample): SpeedSample[] {
  return [...samples, sample]
    .filter(
      (previous) =>
        previous.timestamp <= sample.timestamp &&
        sample.timestamp - previous.timestamp <= SPEED_WINDOW_MS,
    )
    .slice(-SPEED_WINDOW_SIZE);
}

/** Moving average of the readings, or null if there are none. */
export function averageSpeed(samples: SpeedSample[]): number | null {
  if (samples.length === 0) {
    return null;
  }
  return samples.reduce((total, sample) => total + sample.speedKmh, 0) / samples.length;
}

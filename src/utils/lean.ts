/**
 * Lean angle of the motorcycle, estimated from the phone in its handlebar mount.
 *
 * Why not the accelerometer: in a well taken bend, gravity and the centrifugal
 * force add up to a force that points straight "down" through the bike, so the
 * accelerometer (and any tilt taken from it) barely sees the lean. Instead:
 *
 * 1. Turn physics (slow, does not drift): in a steady bend, tan(lean) = v·ω / g,
 *    with v the GPS speed and ω how fast the bike turns about the vertical,
 *    measured by the gyroscope. The side comes from the direction of the turn.
 * 2. Gyroscope roll rate (fast): integrated, it follows the bike going in and
 *    out of the bend, and the complementary filter pulls it towards (1) so it
 *    never drifts.
 *
 * Calibration: with the bike upright and still, the measured gravity gives the
 * bike's "up" in the phone's axes, so a crooked mount does not matter.
 * Convention: right lean positive, left lean negative, in degrees.
 */

export interface Vector3 {
  x: number;
  y: number;
  z: number;
}

/** One reading of the motion sensors, in the phone's axes. */
export interface MotionSample {
  /** Milliseconds. */
  timestamp: number;
  /** Rotation rate in degrees per second (gyroscope). */
  rotationRateDeg: Vector3;
  /** Gravity estimated by the system (any scale and sign); null if unknown. */
  gravity: Vector3 | null;
}

/** The bike's axes in the phone's axes, found at rest. */
export interface LeanCalibration {
  up: Vector3;
  forward: Vector3;
  /** forward × up: the bike's right side. */
  right: Vector3;
}

const GRAVITY = 9.80665;
const DEG = Math.PI / 180;

/** Above this the reading is not a lean but a fall, a bump or a phone in the hand. */
export const MAX_LEAN_DEG = 65;
/** Below this speed the turn formula means nothing (walking pace, U-turns, stops). */
export const MIN_LEAN_SPEED_KMH = 15;
/** How long the bike must stay still to calibrate. */
export const CALIBRATION_STILL_MS = 2000;
/** A maximum only counts if the lean lasts this long (a bump is shorter). */
export const SUSTAINED_LEAN_MS = 500;

/** Gyroscope readings above this (about 340°/s) are knocks, not riding. */
const MAX_ROTATION_RATE_RAD = 6;
/** Below this the phone counts as still, for the calibration. */
const STILL_ROTATION_RATE_DEG = 3;
/** Smoothing of the gyroscope against the engine's vibration (seconds). */
const RATE_SMOOTHING_S = 0.08;
/** How fast the estimate is pulled to the turn formula (seconds). */
const COMPLEMENTARY_TIME_S = 1;
/** A longer gap between readings (app in the background) restarts the filter. */
const MAX_GAP_MS = 500;

const dot = (a: Vector3, b: Vector3) => a.x * b.x + a.y * b.y + a.z * b.z;
const scale = (a: Vector3, k: number): Vector3 => ({ x: a.x * k, y: a.y * k, z: a.z * k });
const subtract = (a: Vector3, b: Vector3): Vector3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const cross = (a: Vector3, b: Vector3): Vector3 => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});
const length = (a: Vector3) => Math.sqrt(dot(a, a));
const isFiniteVector = (a: Vector3) => Number.isFinite(a.x) && Number.isFinite(a.y) && Number.isFinite(a.z);

function normalize(a: Vector3): Vector3 | null {
  const size = length(a);
  return size > 1e-6 && Number.isFinite(size) ? scale(a, 1 / size) : null;
}

/** The part of `a` perpendicular to the unit vector `axis`. */
function perpendicular(a: Vector3, axis: Vector3): Vector3 {
  return subtract(a, scale(axis, dot(a, axis)));
}

/**
 * The bike's axes from the gravity measured at rest. The sign of the gravity
 * reading differs between systems, so "up" is the direction where the top of
 * the phone or its screen points: a handlebar mount never holds it upside down.
 * Forward is where the back of the phone looks (or its top, if it lies flat).
 */
export function calibrationFromGravity(gravity: Vector3): LeanCalibration | null {
  if (!isFiniteVector(gravity)) {
    return null;
  }
  const direction = normalize(gravity);
  if (!direction) {
    return null;
  }
  const up = direction.y + direction.z >= 0 ? direction : scale(direction, -1);
  const back = perpendicular({ x: 0, y: 0, z: -1 }, up);
  const top = perpendicular({ x: 0, y: 1, z: 0 }, up);
  const forward = normalize(length(back) >= 0.5 ? back : top);
  if (!forward) {
    return null;
  }
  return { up, forward, right: cross(forward, up) };
}

/** Lean from the turn physics: tan(lean) = v·ω / g. Turning left (ω > 0) leans left. */
export function turnLeanDeg(speedKmh: number, turnRateRad: number): number {
  return -Math.atan((speedKmh / 3.6) * turnRateRad / GRAVITY) / DEG;
}

/**
 * Complementary filter of the two estimates. Feed every sensor reading with the
 * latest GPS speed; it answers the lean in degrees, or null when there is none
 * to give (too slow, a knock, an impossible value).
 */
export class LeanEstimator {
  private leanDeg = 0;
  private rate: Vector3 | null = null;
  private lastTimestamp: number | null = null;

  constructor(private readonly calibration: LeanCalibration) {}

  update(sample: MotionSample, speedKmh: number | null): number | null {
    const previous = this.lastTimestamp;
    this.lastTimestamp = sample.timestamp;
    if (!isFiniteVector(sample.rotationRateDeg)) {
      return null;
    }
    const raw = scale(sample.rotationRateDeg, DEG);
    if (length(raw) > MAX_ROTATION_RATE_RAD) {
      // A knock: keep the estimate as it was, without this reading.
      return null;
    }
    const dt = previous === null ? 0 : (sample.timestamp - previous) / 1000;
    if (previous === null || dt <= 0 || dt * 1000 > MAX_GAP_MS || this.rate === null) {
      this.rate = raw;
    } else {
      const k = dt / (RATE_SMOOTHING_S + dt);
      this.rate = { x: this.rate.x + (raw.x - this.rate.x) * k, y: this.rate.y + (raw.y - this.rate.y) * k, z: this.rate.z + (raw.z - this.rate.z) * k };
    }

    if (speedKmh === null || !Number.isFinite(speedKmh) || speedKmh < MIN_LEAN_SPEED_KMH) {
      this.leanDeg = 0;
      return null;
    }

    const { up, forward, right } = this.calibration;
    // The true vertical, seen from the leaning bike.
    const lean = this.leanDeg * DEG;
    const vertical = subtract(scale(up, Math.cos(lean)), scale(right, Math.sin(lean)));
    const turnLean = turnLeanDeg(speedKmh, dot(this.rate, vertical));
    const rollRateDeg = dot(this.rate, forward) / DEG;

    if (previous === null || dt <= 0 || dt * 1000 > MAX_GAP_MS) {
      this.leanDeg = turnLean;
    } else {
      const k = COMPLEMENTARY_TIME_S / (COMPLEMENTARY_TIME_S + dt);
      this.leanDeg = k * (this.leanDeg + rollRateDeg * dt) + (1 - k) * turnLean;
    }
    if (!Number.isFinite(this.leanDeg) || Math.abs(this.leanDeg) > MAX_LEAN_DEG) {
      this.leanDeg = Math.max(-MAX_LEAN_DEG, Math.min(MAX_LEAN_DEG, Number.isFinite(turnLean) ? turnLean : 0));
      return null;
    }
    return this.leanDeg;
  }
}

/**
 * Waits for the bike to stand still (gyroscope quiet, GPS speed near zero) for
 * CALIBRATION_STILL_MS and answers the average gravity of that moment.
 */
export class StillnessDetector {
  private since: number | null = null;
  private sum: Vector3 = { x: 0, y: 0, z: 0 };
  private count = 0;

  update(sample: MotionSample, speedKmh: number | null): Vector3 | null {
    const still =
      sample.gravity !== null && isFiniteVector(sample.gravity) && isFiniteVector(sample.rotationRateDeg) &&
      length(sample.rotationRateDeg) < STILL_ROTATION_RATE_DEG &&
      (speedKmh === null || speedKmh < 3);
    if (!still || sample.gravity === null) {
      this.reset();
      return null;
    }
    if (this.since === null) {
      this.since = sample.timestamp;
    }
    this.sum = { x: this.sum.x + sample.gravity.x, y: this.sum.y + sample.gravity.y, z: this.sum.z + sample.gravity.z };
    this.count += 1;
    if (sample.timestamp - this.since < CALIBRATION_STILL_MS) {
      return null;
    }
    const gravity = scale(this.sum, 1 / this.count);
    this.reset();
    return gravity;
  }

  reset(): void {
    this.since = null;
    this.sum = { x: 0, y: 0, z: 0 };
    this.count = 0;
  }
}

/**
 * Keeps only leans that last SUSTAINED_LEAN_MS: the ride's maximum on each side
 * and the strongest lean since the last GPS point (what each point stores).
 */
export class LeanPeaks {
  private window: { timestamp: number; leanDeg: number }[] = [];
  private segmentPeak: number | null = null;
  maxLeftDeg = 0;
  maxRightDeg = 0;

  add(timestamp: number, leanDeg: number | null): void {
    if (leanDeg === null) {
      this.window = [];
      return;
    }
    this.window.push({ timestamp, leanDeg });
    while (this.window.length > 1 && timestamp - this.window[1].timestamp >= SUSTAINED_LEAN_MS) {
      this.window.shift();
    }
    if (timestamp - this.window[0].timestamp < SUSTAINED_LEAN_MS) {
      return;
    }
    const values = this.window.map((entry) => entry.leanDeg);
    const lowest = Math.min(...values);
    const highest = Math.max(...values);
    // The lean held over the whole window, on one side.
    const sustained = lowest > 0 ? lowest : highest < 0 ? highest : 0;
    if (sustained > this.maxRightDeg) this.maxRightDeg = sustained;
    if (-sustained > this.maxLeftDeg) this.maxLeftDeg = -sustained;
    if (this.segmentPeak === null || Math.abs(sustained) > Math.abs(this.segmentPeak)) {
      this.segmentPeak = sustained;
    }
  }

  /** The strongest sustained lean since the previous call (signed), or null without readings. */
  takeSegmentPeak(): number | null {
    const peak = this.segmentPeak;
    this.segmentPeak = null;
    return peak === null ? null : Math.round(peak * 10) / 10;
  }
}

/** The maximum lean to each side of a ride, from its points; null if none has lean. */
export function leanMaxima(points: readonly { leanDeg?: number }[]): { leftDeg: number; rightDeg: number } | null {
  let found = false;
  let leftDeg = 0;
  let rightDeg = 0;
  for (const { leanDeg } of points) {
    if (leanDeg === undefined) continue;
    found = true;
    if (leanDeg > rightDeg) rightDeg = leanDeg;
    if (-leanDeg > leftDeg) leftDeg = -leanDeg;
  }
  return found ? { leftDeg, rightDeg } : null;
}

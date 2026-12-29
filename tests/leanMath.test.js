import {
  calibrationFromGravity,
  LeanEstimator,
  leanMaxima,
  LeanPeaks,
  MAX_LEAN_DEG,
  StillnessDetector,
  turnLeanDeg,
} from '../src/utils/lean';

const DEG = Math.PI / 180;
const G = 9.80665;
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const add = (...vectors) => vectors.reduce((sum, v) => ({ x: sum.x + v.x, y: sum.y + v.y, z: sum.z + v.z }), { x: 0, y: 0, z: 0 });
const scale = (v, k) => ({ x: v.x * k, y: v.y * k, z: v.z * k });
const cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const normalize = (v) => scale(v, 1 / Math.sqrt(dot(v, v)));

/**
 * A phone in a handlebar mount: the bike's axes seen in the phone's axes.
 * reclineDeg tips the phone back (screen towards the sky); crookedDeg turns it
 * in its own plane (a mount that is not straight).
 */
function mount({ reclineDeg = 15, crookedDeg = 0 } = {}) {
  // Upright phone: the bike's up is the phone's top (+y), forward its back (-z).
  const r = reclineDeg * DEG;
  let up = { x: 0, y: Math.cos(r), z: Math.sin(r) };
  let forward = { x: 0, y: Math.sin(r), z: -Math.cos(r) };
  const c = crookedDeg * DEG;
  const rotateZ = (v) => ({ x: v.x * Math.cos(c) - v.y * Math.sin(c), y: v.x * Math.sin(c) + v.y * Math.cos(c), z: v.z });
  up = rotateZ(up);
  forward = rotateZ(forward);
  return { up, forward, right: cross(forward, up) };
}

/** iOS-like gravity reading at rest: pointing down, in g units. */
const restGravity = (axes) => scale(axes.up, -1);

/**
 * Simulates a ride: leanAt(t) is the true lean (right positive) and speed the
 * GPS speed. Returns the phone's gyroscope readings at 20 Hz.
 */
function simulate(axes, { seconds, speedKmh, leanAt, noiseDeg = 0, seed = 1 }) {
  let random = seed;
  const noise = () => {
    random = (random * 16807) % 2147483647;
    return ((random / 2147483647) * 2 - 1) * noiseDeg;
  };
  const samples = [];
  const v = speedKmh / 3.6;
  for (let i = 0; i <= seconds * 20; i += 1) {
    const t = i / 20;
    const lean = leanAt(t) * DEG;
    const rollRate = (leanAt(t + 0.01) - leanAt(t - 0.01)) / 0.02 * DEG;
    // Steady turn: tan(lean) = v·ω/g; leaning right means turning right (ω < 0 about up).
    const turnRate = -G * Math.tan(lean) / v;
    const vertical = add(scale(axes.up, Math.cos(lean)), scale(axes.right, -Math.sin(lean)));
    const rate = add(scale(vertical, turnRate), scale(axes.forward, rollRate));
    samples.push({
      timestamp: 1000 + t * 1000,
      rotationRateDeg: { x: rate.x / DEG + noise(), y: rate.y / DEG + noise(), z: rate.z / DEG + noise() },
      // What the accelerometer sees in a coordinated turn: "down" through the bike, no lean at all.
      gravity: scale(axes.up, -1),
    });
  }
  return samples;
}

function run(axes, options) {
  const estimator = new LeanEstimator(calibrationFromGravity(restGravity(axes)));
  return simulate(axes, options).map((sample) => ({ t: (sample.timestamp - 1000) / 1000, lean: estimator.update(sample, options.speedKmh) }));
}

const at = (results, t) => results.find((result) => Math.abs(result.t - t) < 0.026).lean;

describe('lean estimate', () => {
  test('a steady right bend at 40° reads 40°, though the accelerometer sees the bike upright', () => {
    const results = run(mount(), { seconds: 8, speedKmh: 70, leanAt: () => 40 });
    expect(at(results, 6)).toBeCloseTo(40, 0);
  });

  test('left bends are negative and the same size', () => {
    const results = run(mount(), { seconds: 8, speedKmh: 60, leanAt: () => -32 });
    expect(at(results, 6)).toBeCloseTo(-32, 0);
  });

  test('follows the bike into and out of a bend without lagging behind', () => {
    // Upright, then 1.5 s into a 45° left lean, held 3 s, then back up.
    const leanAt = (t) => (t < 1 ? 0 : t < 2.5 ? -45 * (t - 1) / 1.5 : t < 5.5 ? -45 : t < 7 ? -45 * (7 - t) / 1.5 : 0);
    const results = run(mount(), { seconds: 9, speedKmh: 80, leanAt });
    expect(Math.abs(at(results, 1.75) - leanAt(1.75))).toBeLessThan(3);
    expect(Math.abs(at(results, 4) + 45)).toBeLessThan(2);
    expect(Math.abs(at(results, 8.5))).toBeLessThan(2);
  });

  test('a crooked or reclined mount gives the same reading', () => {
    for (const axes of [mount({ reclineDeg: 0 }), mount({ reclineDeg: 35, crookedDeg: 12 }), mount({ reclineDeg: 50, crookedDeg: -15 })]) {
      const results = run(axes, { seconds: 8, speedKmh: 70, leanAt: () => 38 });
      expect(Math.abs(at(results, 6) - 38)).toBeLessThan(0.5);
    }
  });

  test('a phone lying almost flat and turned in its plane reads a little low', () => {
    // Flat, gravity cannot tell where the bike points: an 8° turn costs about 2°.
    const results = run(mount({ reclineDeg: 70, crookedDeg: -8 }), { seconds: 8, speedKmh: 70, leanAt: () => 38 });
    expect(Math.abs(at(results, 6) - 38)).toBeLessThan(3);
  });

  test('also with the gravity reported pointing up (another sign convention)', () => {
    const axes = mount({ reclineDeg: 20 });
    const estimator = new LeanEstimator(calibrationFromGravity(scale(axes.up, 9.81)));
    let lean = null;
    for (const sample of simulate(axes, { seconds: 8, speedKmh: 70, leanAt: () => 30 })) lean = estimator.update(sample, 70);
    expect(lean).toBeCloseTo(30, 0);
  });

  test('engine vibration does not move the reading much', () => {
    const results = run(mount(), { seconds: 8, speedKmh: 90, leanAt: () => 25, noiseDeg: 25 });
    expect(Math.abs(at(results, 6) - 25)).toBeLessThan(3);
  });

  test('no reading below 15 km/h, nor with a knock, nor beyond the possible', () => {
    const axes = mount();
    const estimator = new LeanEstimator(calibrationFromGravity(restGravity(axes)));
    const sample = { timestamp: 1000, rotationRateDeg: { x: 0, y: 0, z: 0 }, gravity: null };
    expect(estimator.update(sample, 10)).toBeNull();
    expect(estimator.update(sample, null)).toBeNull();
    expect(estimator.update({ ...sample, timestamp: 1050, rotationRateDeg: { x: 500, y: 0, z: 0 } }, 60)).toBeNull();
    // A turn rate that would need 80° of lean.
    const turn = scale(axes.up, (-G * Math.tan(80 * DEG)) / (60 / 3.6) / DEG);
    let lean = 0;
    for (let i = 0; i < 100; i += 1) lean = estimator.update({ ...sample, timestamp: 1100 + i * 50, rotationRateDeg: turn }, 60);
    expect(lean).toBeNull();
    expect(MAX_LEAN_DEG).toBe(65);
  });

  test('the turn formula', () => {
    // 72 km/h turning at 0.3 rad/s to the left: atan(20·0.3/9.81) ≈ 31.5° left.
    expect(turnLeanDeg(72, 0.3)).toBeCloseTo(-31.45, 1);
    expect(turnLeanDeg(72, -0.3)).toBeCloseTo(31.45, 1);
  });
});

describe('calibration', () => {
  test('needs two seconds still and stopped', () => {
    const detector = new StillnessDetector();
    const sample = (t, rate = 0.5) => ({ timestamp: t, rotationRateDeg: { x: rate, y: 0, z: 0 }, gravity: { x: 0, y: -1, z: 0 } });
    expect(detector.update(sample(0), 0)).toBeNull();
    expect(detector.update(sample(1500), 0)).toBeNull();
    // Moving resets it.
    expect(detector.update(sample(1600), 20)).toBeNull();
    expect(detector.update(sample(1700), 0)).toBeNull();
    expect(detector.update(sample(2500, 10), 0)).toBeNull();
    expect(detector.update(sample(3000), null)).toBeNull();
    expect(detector.update(sample(5000), null)).toEqual({ x: 0, y: -1, z: 0 });
  });

  test('a phone lying flat takes its top as forward', () => {
    const calibration = calibrationFromGravity({ x: 0, y: 0, z: -1 });
    expect(calibration.up.z).toBeCloseTo(1);
    expect(calibration.forward.y).toBeCloseTo(1);
  });

  test('no calibration from an empty or broken reading', () => {
    expect(calibrationFromGravity({ x: 0, y: 0, z: 0 })).toBeNull();
    expect(calibrationFromGravity({ x: Number.NaN, y: 1, z: 0 })).toBeNull();
  });
});

describe('maximums', () => {
  test('only leans held for half a second count, on each side', () => {
    const peaks = new LeanPeaks();
    // A 0.2 s spike of 60° (a bump) and a 1 s bend at 35° to the left.
    for (let t = 0; t <= 200; t += 50) peaks.add(t, 60);
    peaks.add(250, null);
    for (let t = 300; t <= 1300; t += 50) peaks.add(t, -35);
    expect(peaks.maxRightDeg).toBe(0);
    expect(peaks.maxLeftDeg).toBe(35);
    expect(peaks.takeSegmentPeak()).toBe(-35);
    expect(peaks.takeSegmentPeak()).toBeNull();
    for (let t = 1400; t <= 2000; t += 50) peaks.add(t, 20 + (t - 1400) / 100);
    expect(peaks.maxRightDeg).toBeCloseTo(21, 5);
    expect(peaks.takeSegmentPeak()).toBe(21);
  });

  test('ride maximums from its points; none for rides without lean', () => {
    expect(leanMaxima([{ leanDeg: 12 }, {}, { leanDeg: -40.5 }, { leanDeg: 33 }])).toEqual({ leftDeg: 40.5, rightDeg: 33 });
    expect(leanMaxima([{}, {}])).toBeNull();
  });
});

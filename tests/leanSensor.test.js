jest.mock('expo-sensors', () => ({
  DeviceMotion: {
    isAvailableAsync: async () => globalThis.__motion.available,
    setUpdateInterval: (ms) => { globalThis.__motion.interval = ms; },
    addListener: (listener) => {
      globalThis.__motion.listener = listener;
      return { remove: () => { globalThis.__motion.listener = null; globalThis.__motion.removed += 1; } };
    },
  },
}));

const G = 9.80665;

/** An iPhone upright in its mount: gravity down its -y axis (CoreMotion), as DeviceMotion sends it. */
function reading(t, { rateZ = 0, rateX = 0 } = {}) {
  return {
    acceleration: { x: 0.1, y: 0.2, z: 0, timestamp: t },
    accelerationIncludingGravity: { x: 0.1, y: 0.2 - G, z: 0, timestamp: t },
    rotation: { alpha: 0, beta: 0, gamma: 0, timestamp: t },
    // iOS module: alpha is the Z axis, beta Y, gamma X (degrees per second).
    rotationRate: { alpha: rateZ, beta: 0, gamma: rateX, timestamp: t },
    interval: 50,
    orientation: 0,
  };
}

let sensor;
beforeEach(() => {
  jest.resetModules();
  globalThis.__motion = { available: true, listener: null, removed: 0, interval: null };
  sensor = require('../src/services/leanSensor');
});

test('maps the gyroscope axes of each system and keeps only the gravity', () => {
  const ios = sensor.toMotionSample(reading(10, { rateZ: 5, rateX: 7 }), 'ios');
  expect(ios.rotationRateDeg).toEqual({ x: 7, y: 0, z: 5 });
  expect(ios.timestamp).toBe(10000);
  expect(ios.gravity.y).toBeCloseTo(-G);
  expect(ios.gravity.x).toBeCloseTo(0);
  const android = sensor.toMotionSample({ ...reading(10), rotationRate: { alpha: 1, beta: 2, gamma: 3, timestamp: 10 } }, 'android');
  expect(android.rotationRateDeg).toEqual({ x: 1, y: 2, z: 3 });
  expect(sensor.toMotionSample({ rotationRate: null }, 'ios')).toBeNull();
  expect(sensor.toMotionSample('nonsense', 'ios')).toBeNull();
});

test('calibrates standing still, then measures a bend and gives each point its lean', async () => {
  const shown = [];
  sensor.subscribeToLean((snapshot) => shown.push(snapshot.status));
  sensor.resetLeanRide();
  await sensor.startLeanSensor();
  expect(globalThis.__motion.interval).toBe(50);
  expect(sensor.getLeanSnapshot().status).toBe('calibrating');

  // Two seconds still and stopped.
  sensor.setLeanSpeed(0);
  for (let t = 0; t <= 2.1; t += 0.05) globalThis.__motion.listener(reading(t));
  expect(sensor.getLeanSnapshot().status).toBe('measuring');
  expect(shown).toContain('measuring');

  // A steady right bend at 72 km/h: turning right is a negative rate about the phone's up (+y here).
  // ω = g·tan(30°)/v, all of it about the true vertical.
  sensor.setLeanSpeed(72);
  const omegaDeg = (G * Math.tan(Math.PI / 6) / 20) * 180 / Math.PI;
  const lean = Math.PI / 6;
  for (let t = 3; t <= 9; t += 0.05) {
    // The vertical seen from the bike leaning right: cos·up − sin·right (right = forward × up = +x here).
    const vertical = { x: -Math.sin(lean), y: Math.cos(lean), z: 0 };
    globalThis.__motion.listener({
      ...reading(t),
      rotationRate: { alpha: 0, beta: -omegaDeg * vertical.y, gamma: -omegaDeg * vertical.x, timestamp: t },
    });
  }
  expect(sensor.getLeanSnapshot().leanDeg).toBeCloseTo(30, 0);
  expect(sensor.getLeanSnapshot().maxRightDeg).toBeCloseTo(30, 0);
  const pointLean = sensor.takeLeanSincePreviousPoint();
  expect(pointLean).toBeGreaterThan(29);
  expect(sensor.takeLeanSincePreviousPoint()).toBeNull();

  // Pause: the sensor goes off, the maximums stay; a new ride starts from zero.
  sensor.stopLeanSensor();
  expect(globalThis.__motion.removed).toBe(1);
  expect(sensor.getLeanSnapshot().status).toBe('off');
  expect(sensor.getLeanSnapshot().maxRightDeg).toBeGreaterThan(29);
  sensor.resetLeanRide();
  expect(sensor.getLeanSnapshot()).toEqual({ status: 'off', leanDeg: null, maxLeftDeg: 0, maxRightDeg: 0 });
});

test('a phone without motion sensor says so and measures nothing', async () => {
  globalThis.__motion.available = false;
  await sensor.startLeanSensor();
  expect(sensor.getLeanSnapshot().status).toBe('unavailable');
  expect(globalThis.__motion.listener).toBeNull();
});

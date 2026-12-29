import { addSpeedSample, averageSpeed, isAccurateEnough, toSpeedKmh } from '../src/utils/rideMetrics';

test('accepts fixes up to 25 m and fixes without accuracy; rejects worse or invalid ones', () => {
  expect(isAccurateEnough(5)).toBe(true);
  expect(isAccurateEnough(25)).toBe(true);
  expect(isAccurateEnough(null)).toBe(true);
  expect(isAccurateEnough(undefined)).toBe(true);
  expect(isAccurateEnough(25.1)).toBe(false);
  expect(isAccurateEnough(-1)).toBe(false);
  expect(isAccurateEnough(Number.NaN)).toBe(false);
});

test('converts m/s to km/h; unknown stays null and an invalid negative speed counts as stopped', () => {
  expect(toSpeedKmh(10)).toBe(36);
  expect(toSpeedKmh(-1)).toBe(0);
  expect(toSpeedKmh(null)).toBeNull();
  expect(toSpeedKmh(Number.NaN)).toBeNull();
});

test('moving average of the last 5 readings within 10 s', () => {
  let samples = [];
  for (const [i, speedKmh] of [10, 20, 30, 40, 50, 60].entries()) {
    samples = addSpeedSample(samples, { timestamp: i * 1000, speedKmh });
  }
  expect(samples.map((s) => s.speedKmh)).toEqual([20, 30, 40, 50, 60]);
  expect(averageSpeed(samples)).toBe(40);

  samples = addSpeedSample(samples, { timestamp: 20_000, speedKmh: 80 });
  expect(samples.map((s) => s.speedKmh)).toEqual([80]);
  expect(averageSpeed([])).toBeNull();
});

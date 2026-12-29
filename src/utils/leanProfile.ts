import type { Coordinate, RoutePoint } from '../types/route';
import { calculateDistanceMeters } from './geo';
import { leanMaxima } from './lean';

/** The bend with the most lean of a ride. */
export interface LeanPeak {
  leanDeg: number;
  /** Kilometre of the ride where it happened. */
  km: number;
  speedKmh: number;
  coordinate: Coordinate;
}

/** A sample of the chart: the strongest lean of a stretch, or null where it was not measured. */
export interface LeanChartSample {
  km: number;
  leanDeg: number | null;
}

export interface LeanProfile {
  maxLeftDeg: number;
  maxRightDeg: number;
  peak: LeanPeak;
  series: LeanChartSample[];
  totalKm: number;
}

/** The chart is drawn with this many stretches at most, whatever the length of the ride. */
export const LEAN_CHART_SAMPLES = 120;

/**
 * Everything the ride detail shows about the lean: maximums, the bend with the
 * most lean and the chart along the route. Null for rides without lean (old
 * ones, or recorded with measuring off).
 */
export function leanProfile(points: readonly RoutePoint[], samples = LEAN_CHART_SAMPLES): LeanProfile | null {
  const maxima = leanMaxima(points);
  if (!maxima || points.length === 0) return null;

  const kms: number[] = [];
  let meters = 0;
  points.forEach((point, index) => {
    if (index > 0) meters += calculateDistanceMeters(points[index - 1], point);
    kms.push(meters / 1000);
  });
  const totalKm = meters / 1000;

  let peakIndex = -1;
  points.forEach((point, index) => {
    if (point.leanDeg === undefined) return;
    if (peakIndex < 0 || Math.abs(point.leanDeg) > Math.abs(points[peakIndex].leanDeg ?? 0)) peakIndex = index;
  });
  const peakPoint = points[peakIndex];

  // Each stretch keeps its strongest lean, so no bend disappears from the chart.
  const count = Math.max(1, Math.min(samples, points.length));
  const series: LeanChartSample[] = [];
  for (let bucket = 0; bucket < count; bucket += 1) {
    const from = Math.floor((bucket * points.length) / count);
    const to = Math.max(from + 1, Math.floor(((bucket + 1) * points.length) / count));
    let strongest: number | null = null;
    for (let index = from; index < to; index += 1) {
      const lean = points[index].leanDeg;
      if (lean !== undefined && (strongest === null || Math.abs(lean) > Math.abs(strongest))) strongest = lean;
    }
    series.push({ km: kms[from], leanDeg: strongest });
  }

  return {
    maxLeftDeg: maxima.leftDeg,
    maxRightDeg: maxima.rightDeg,
    peak: {
      leanDeg: peakPoint.leanDeg ?? 0,
      km: kms[peakIndex],
      speedKmh: peakPoint.speed,
      coordinate: { latitude: peakPoint.latitude, longitude: peakPoint.longitude },
    },
    series,
    totalKm,
  };
}

/** "42° a la izquierda a 64 km/h". */
export function describeLeanPeak(peak: Pick<LeanPeak, 'leanDeg' | 'speedKmh'>): string {
  const side = peak.leanDeg < 0 ? 'a la izquierda' : 'a la derecha';
  return `${Math.round(Math.abs(peak.leanDeg))}° ${side} a ${Math.round(peak.speedKmh)} km/h`;
}

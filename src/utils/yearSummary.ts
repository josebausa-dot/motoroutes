import type { RideSummary } from '../services/rideStorage';
import type { FuelLog } from '../types/maintenance';
import type { Motorcycle } from '../types/motorcycle';

/**
 * The year summary (Rodadas → Resumen anual), worked out on the phone from the
 * saved rides, the garage and the refuels. Years and months in local time.
 * A figure with no data is null, so the screen leaves it out instead of showing 0.
 */

export interface YearSummary {
  year: number;
  rides: number;
  distanceKm: number;
  durationSeconds: number;
  /** The ride with the most km. */
  longest: { name: string; date: string; distanceKm: number } | null;
  maxSpeedKmh: number | null;
  maxLeanDeg: number | null;
  /** Month (0 = January) with the most km. */
  topMonth: { month: number; distanceKm: number } | null;
  /** The garage motorcycle with the most km that year (one that still exists). */
  topMotorcycle: { id: string; name: string; distanceKm: number; rides: number } | null;
  /** Refuels dated that year; null without any. */
  fuel: { euros: number; liters: number; refuels: number } | null;
}

/** Change against the year before, in %; null when there is nothing to compare with. */
export interface YearComparison {
  previousYear: number;
  distanceKm: number | null;
  rides: number | null;
  durationSeconds: number | null;
  fuelEuros: number | null;
}

const yearOf = (iso: string) => new Date(iso).getFullYear();

/** Years with saved rides, newest first; the current year if there are none. */
export function summaryYears(rides: RideSummary[], now: Date = new Date()): number[] {
  const years = [...new Set(rides.map((ride) => yearOf(ride.date)))].sort((a, b) => b - a);
  return years.length > 0 ? years : [now.getFullYear()];
}

function largest(values: (number | null)[]): number | null {
  const known = values.filter((value): value is number => value !== null && value > 0);
  return known.length > 0 ? Math.max(...known) : null;
}

export function buildYearSummary(
  year: number,
  allRides: RideSummary[],
  fuelLogs: FuelLog[],
  motorcycles: Pick<Motorcycle, 'id' | 'brand' | 'model'>[],
): YearSummary {
  const rides = allRides.filter((ride) => yearOf(ride.date) === year);

  const longestRide = rides.reduce<RideSummary | null>(
    (best, ride) => (ride.distanceKm > 0 && (!best || ride.distanceKm > best.distanceKm) ? ride : best),
    null,
  );

  const byMonth = new Array<number>(12).fill(0);
  for (const ride of rides) byMonth[new Date(ride.date).getMonth()] += ride.distanceKm;
  const month = byMonth.reduce((best, km, index) => (km > byMonth[best] ? index : best), 0);

  const names = new Map(motorcycles.map((motorcycle) => [motorcycle.id, `${motorcycle.brand} ${motorcycle.model}`.trim()]));
  const perMotorcycle = new Map<string, { distanceKm: number; rides: number }>();
  for (const ride of rides) {
    if (!ride.motorcycleId || !names.has(ride.motorcycleId)) continue;
    const current = perMotorcycle.get(ride.motorcycleId) ?? { distanceKm: 0, rides: 0 };
    perMotorcycle.set(ride.motorcycleId, { distanceKm: current.distanceKm + ride.distanceKm, rides: current.rides + 1 });
  }
  let topMotorcycle: YearSummary['topMotorcycle'] = null;
  for (const [id, figures] of perMotorcycle) {
    const better = !topMotorcycle
      || figures.distanceKm > topMotorcycle.distanceKm
      || (figures.distanceKm === topMotorcycle.distanceKm && figures.rides > topMotorcycle.rides);
    if (better) topMotorcycle = { id, name: names.get(id) ?? '', ...figures };
  }

  const refuels = fuelLogs.filter((log) => yearOf(log.date) === year);

  return {
    year,
    rides: rides.length,
    distanceKm: rides.reduce((sum, ride) => sum + ride.distanceKm, 0),
    durationSeconds: rides.reduce((sum, ride) => sum + ride.durationSeconds, 0),
    longest: longestRide ? { name: longestRide.name, date: longestRide.date, distanceKm: longestRide.distanceKm } : null,
    maxSpeedKmh: largest(rides.map((ride) => ride.maxSpeedKmh)),
    maxLeanDeg: largest(rides.map((ride) => ride.maxLeanDeg)),
    topMonth: byMonth[month] > 0 ? { month, distanceKm: byMonth[month] } : null,
    topMotorcycle,
    fuel: refuels.length > 0
      ? {
        euros: refuels.reduce((sum, log) => sum + log.totalEuros, 0),
        liters: refuels.reduce((sum, log) => sum + log.liters, 0),
        refuels: refuels.length,
      }
      : null,
  };
}

/** % change from `before` to `now`; null if `before` is 0 (nothing to compare with). */
export function percentChange(now: number, before: number): number | null {
  return before > 0 ? Math.round(((now - before) / before) * 100) : null;
}

/** Against the year before; null if that year had no rides. */
export function compareWithPreviousYear(current: YearSummary, previous: YearSummary): YearComparison | null {
  if (previous.rides === 0) return null;
  return {
    previousYear: previous.year,
    distanceKm: percentChange(current.distanceKm, previous.distanceKm),
    rides: percentChange(current.rides, previous.rides),
    durationSeconds: percentChange(current.durationSeconds, previous.durationSeconds),
    fuelEuros: current.fuel && previous.fuel ? percentChange(current.fuel.euros, previous.fuel.euros) : null,
  };
}

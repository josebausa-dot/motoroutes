import type { FuelLog } from '../types/maintenance';

const SHORT_MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** € per litre of a refuel; null without litres. */
export function pricePerLiter(liters: number, totalEuros: number): number | null {
  return liters > 0 ? totalEuros / liters : null;
}

/** Refuels in odometer order (then date), oldest first. */
function byOdometer(logs: FuelLog[]): FuelLog[] {
  return [...logs].sort((first, second) =>
    first.odometerKm - second.odometerKm || Date.parse(first.date) - Date.parse(second.date));
}

/**
 * Real consumption in L/100 km, full tank to full tank: from the first full tank
 * to the last one, every litre put in after the first (partial refuels too)
 * divided by the km between them. Null with fewer than two full tanks.
 */
export function averageConsumption(logs: FuelLog[]): number | null {
  const sorted = byOdometer(logs);
  const first = sorted.findIndex((log) => log.fullTank);
  let last = -1;
  sorted.forEach((log, index) => {
    if (log.fullTank) last = index;
  });
  if (first < 0 || last <= first) return null;
  const km = sorted[last].odometerKm - sorted[first].odometerKm;
  if (km <= 0) return null;
  const liters = sorted.slice(first + 1, last + 1).reduce((total, log) => total + log.liters, 0);
  return (liters / km) * 100;
}

/** € spent in the calendar month of `now` (local time). */
export function spentInMonth(logs: FuelLog[], now: Date): number {
  return logs
    .filter((log) => {
      const date = new Date(log.date);
      return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
    })
    .reduce((total, log) => total + log.totalEuros, 0);
}

/** Average € per litre over every refuel; null without any. */
export function averagePrice(logs: FuelLog[]): number | null {
  const liters = logs.reduce((total, log) => total + log.liters, 0);
  const euros = logs.reduce((total, log) => total + log.totalEuros, 0);
  return liters > 0 ? euros / liters : null;
}

export interface MonthSpend {
  /** "jul", "ago"… */
  label: string;
  total: number;
  /** The month of `now`, drawn in lime. */
  current: boolean;
}

/** € spent in each of the last `count` months (oldest first), for the chart. */
export function monthlySpend(logs: FuelLog[], now: Date, count = 6): MonthSpend[] {
  return Array.from({ length: count }, (_, index) => {
    const month = new Date(now.getFullYear(), now.getMonth() - (count - 1 - index), 1);
    return {
      label: SHORT_MONTHS[month.getMonth()],
      total: spentInMonth(logs, month),
      current: index === count - 1,
    };
  });
}

/** Newest first, for the list. */
export function newestFirst(logs: FuelLog[]): FuelLog[] {
  return [...logs].sort((first, second) => Date.parse(second.date) - Date.parse(first.date));
}

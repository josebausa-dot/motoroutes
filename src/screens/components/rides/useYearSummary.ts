import { useCallback, useEffect, useMemo, useState } from 'react';
import { getAllFuelLogs } from '../../../services/maintenanceStorage';
import { getSavedMotorcycles } from '../../../services/motorcycleStorage';
import { getRideSummaries, type RideSummary } from '../../../services/rideStorage';
import type { FuelLog } from '../../../types/maintenance';
import type { Motorcycle } from '../../../types/motorcycle';
import {
  buildYearSummary,
  compareWithPreviousYear,
  summaryYears,
  type YearComparison,
  type YearSummary,
} from '../../../utils/yearSummary';

interface SummaryData {
  rides: RideSummary[];
  fuelLogs: FuelLog[];
  motorcycles: Motorcycle[];
}

/** The rides are needed; the refuels and the garage are extras and fall back to none. */
async function readSummaryData(): Promise<SummaryData | null> {
  try {
    const [rides, fuelLogs, motorcycles] = await Promise.all([
      getRideSummaries(),
      getAllFuelLogs().catch((): FuelLog[] => []),
      getSavedMotorcycles().catch((): Motorcycle[] => []),
    ]);
    return { rides, fuelLogs, motorcycles };
  } catch {
    return null;
  }
}

/**
 * Resumen anual: reads the saved rides (without points), the refuels and the
 * garage once, and works out the chosen year and its comparison on the phone.
 * The refuels and the garage are extras: if they cannot be read, the summary
 * goes on without them.
 */
export function useYearSummary(now: Date = new Date()) {
  const [data, setData] = useState<SummaryData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [chosenYear, setChosenYear] = useState<number | null>(null);

  const apply = useCallback((result: SummaryData | null) => {
    if (result) setData(result);
    else setError('No se pudieron leer tus rodadas.');
  }, []);

  useEffect(() => {
    let active = true;
    void readSummaryData().then((result) => {
      if (active) apply(result);
    });
    return () => {
      active = false;
    };
  }, [apply]);

  const retry = useCallback(async () => {
    setError(null);
    apply(await readSummaryData());
  }, [apply]);

  const currentYear = now.getFullYear();
  const years = useMemo(() => summaryYears(data?.rides ?? [], new Date(currentYear, 6, 1)), [data, currentYear]);
  const year = chosenYear !== null && years.includes(chosenYear) ? chosenYear : years[0];

  const { summary, comparison } = useMemo((): { summary: YearSummary | null; comparison: YearComparison | null } => {
    if (!data) return { summary: null, comparison: null };
    const current = buildYearSummary(year, data.rides, data.fuelLogs, data.motorcycles);
    const previous = buildYearSummary(year - 1, data.rides, data.fuelLogs, data.motorcycles);
    return { summary: current, comparison: compareWithPreviousYear(current, previous) };
  }, [data, year]);

  const index = years.indexOf(year);
  return {
    isLoading: data === null && error === null,
    error,
    retry,
    years,
    year,
    summary,
    comparison,
    /** Older and newer years with rides, for the ‹ › of the selector. */
    olderYear: index >= 0 && index < years.length - 1 ? years[index + 1] : null,
    newerYear: index > 0 ? years[index - 1] : null,
    chooseYear: setChosenYear,
  };
}

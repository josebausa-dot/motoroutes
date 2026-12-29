/** A maintenance job of one motorcycle, repeated every so many km and/or months. */
export interface MaintenanceTask {
  id: string;
  motorcycleId: string;
  name: string;
  /** Every how many km; null if it only goes by time. */
  intervalKm: number | null;
  /** Every how many months; null if it only goes by km. */
  intervalMonths: number | null;
  /** Odometer the last time it was done. */
  lastDoneKm: number;
  /** ISO 8601 timestamp of the last time it was done. */
  lastDoneDate: string;
}

/** ITV and insurance of one motorcycle: when they expire (ISO 8601), if known. */
export interface MotorcyclePapers {
  motorcycleId: string;
  itvExpires: string | null;
  insuranceExpires: string | null;
}

export type PaperKind = 'itv' | 'insurance';

/** One refuel. The price per litre is not stored: it comes from total / litres. */
export interface FuelLog {
  id: string;
  motorcycleId: string;
  /** ISO 8601 timestamp. */
  date: string;
  liters: number;
  totalEuros: number;
  odometerKm: number;
  /** Fuel station as written or suggested ("Repsol · Collado Villalba"); may be empty. */
  station: string;
  /** Filled up: needed for the real consumption (full tank to full tank). */
  fullTank: boolean;
}

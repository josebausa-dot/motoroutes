import type { NavigatorScreenParams } from '@react-navigation/native';
import type { PlaceResult } from '../services/geocodingService';

/**
 * Navigation params carry only IDs and small values. The planned route being
 * followed lives in useActivePlannedRoute, not in params (it can be thousands of points).
 */

export type SalidaStackParamList = {
  /**
   * Set by SaveRide when a ride has just been saved, to show it on the map;
   * odometerFailed when its km could not be added to the motorcycle.
   * groupRideId: the rider just agreed to share with that group ride; recording starts.
   */
  TrackerHome: { savedRideId?: string; odometerFailed?: boolean; groupRideId?: string } | undefined;
  SaveRide: { rideId: string };
};

export type PlannerStackParamList = {
  /** pickedPlace: set by PlaceChoices with the place the rider chose. */
  PlannerHome: { pickedPlace?: { field: 'origin' | 'destination'; place: PlaceResult } } | undefined;
  SavedPlans: undefined;
  PlaceChoices: { field: 'origin' | 'destination'; query: string; places: PlaceResult[] };
};

export type RidesStackParamList = {
  RidesList: undefined;
  RideDetail: { rideId: string };
  /** Figma "Rodadas · Curva en mapa": the bend with the most lean of a ride. */
  RideLeanMap: { rideId: string };
  /** Resumen anual: the year's km, rides and records, worked out on the phone. */
  YearSummary: undefined;
};

/** A meeting point picked on the map: small values only. */
export interface PickedMeetingPoint {
  latitude: number;
  longitude: number;
  name: string;
}

export type GroupRidesStackParamList = {
  /** notice: a short message after leaving the detail ("Quedada cancelada"). */
  GroupRidesHome: { notice?: 'cancelled' } | undefined;
  /** The rider's account: name, sign out, delete. */
  Account: undefined;
  GroupRideDetail: { rideId: string };
  /**
   * Without rideId the form creates a group ride. The pickers come back with
   * pickedMeeting or pickedRouteId (null: without a route), merged into the params.
   */
  GroupRideForm: { rideId?: string; pickedMeeting?: PickedMeetingPoint; pickedRouteId?: string | null } | undefined;
  MeetingPointPicker: Partial<PickedMeetingPoint> | undefined;
  GroupRideRoutePicker: undefined;
  JoinGroupRide: undefined;
};

export type GarageStackParamList = {
  GarageList: undefined;
  /** Figma "Mantenimiento" / "Repostajes": a motorcycle with its two tabs. */
  MotorcycleDetail: { motorcycleId: string; tab?: 'maintenance' | 'fuel' };
  /** Without motorcycleId the form adds a new motorcycle. */
  MotorcycleForm: { motorcycleId?: string } | undefined;
  /** Without taskId it adds a task of the rider's own. */
  MaintenanceTaskForm: { motorcycleId: string; taskId?: string };
  /** When the ITV or the insurance expires. */
  PaperForm: { motorcycleId: string; kind: 'itv' | 'insurance' };
  /** Figma "Repostar"; with fuelLogId it edits that refuel. */
  FuelLogForm: { motorcycleId: string; fuelLogId?: string };
};

export type RootTabParamList = {
  Salida: NavigatorScreenParams<SalidaStackParamList> | undefined;
  Planificar: NavigatorScreenParams<PlannerStackParamList> | undefined;
  Rodadas: NavigatorScreenParams<RidesStackParamList> | undefined;
  Quedadas: NavigatorScreenParams<GroupRidesStackParamList> | undefined;
  Garaje: NavigatorScreenParams<GarageStackParamList> | undefined;
};

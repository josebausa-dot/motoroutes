/**
 * What travels on a group ride's channel. Positions carry no names: the others
 * know who is who from the ride's members. Coordinates go with 5 decimals (~1 m).
 */
export const POSITION_EVENT = 'position';
export const LEAVE_EVENT = 'leave';
/** The creator moved the regroup point: no data, the others read the ride again. */
export const REGROUP_EVENT = 'regroup';

export function groupRideTopic(rideId: string): string {
  return `group-ride:${rideId}`;
}

export interface PositionMessage {
  /** User id of the sender. */
  u: string;
  lat: number;
  lon: number;
  /** Speed in km/h, or null when the GPS does not give it. */
  s: number | null;
  /** Heading in degrees (0 = north), or null. */
  h: number | null;
  /** When the GPS took the position (ms since 1970). */
  t: number;
}

export interface LeaveMessage {
  u: string;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
const isNumberOrNull = (value: unknown, min: number, max: number) =>
  value === null || (typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max);

export function isPositionMessage(value: unknown): value is PositionMessage {
  return isRecord(value) && typeof value.u === 'string' && value.u.length > 0 && value.u.length <= 64
    && typeof value.lat === 'number' && Number.isFinite(value.lat) && value.lat >= -90 && value.lat <= 90
    && typeof value.lon === 'number' && Number.isFinite(value.lon) && value.lon >= -180 && value.lon <= 180
    && isNumberOrNull(value.s, 0, 500) && isNumberOrNull(value.h, 0, 360)
    && typeof value.t === 'number' && Number.isFinite(value.t);
}

export function isLeaveMessage(value: unknown): value is LeaveMessage {
  return isRecord(value) && typeof value.u === 'string' && value.u.length > 0 && value.u.length <= 64;
}

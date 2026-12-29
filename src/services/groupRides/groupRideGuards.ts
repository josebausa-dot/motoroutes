import type { GroupRide, GroupRideMember, GroupRideResponse, GroupRideRoute } from '../../types/groupRide';
import type { Coordinate, RouteStyle } from '../../types/route';
import { DEFAULT_DISPLAY_NAME, cleanDisplayName } from '../account/accountService';
import { isInviteCode } from './inviteCode';

/**
 * Type guards for group rides: what the server sends (rows of group_rides with
 * their members) and what the local cache keeps (GroupRide). Anything that does
 * not fit is left out.
 */

type Row = Record<string, unknown>;

const isRecord = (value: unknown): value is Row => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value.trim().length > 0 && value.length <= max;
const isDate = (value: unknown): value is string => typeof value === 'string' && Number.isFinite(Date.parse(value));
const isLatitude = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= -90 && value <= 90;
const isLongitude = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= -180 && value <= 180;
const isStyle = (value: unknown): value is RouteStyle => value === 'direct' || value === 'balanced' || value === 'curvy';
const isResponse = (value: unknown): value is GroupRideResponse =>
  value === 'pending' || value === 'going' || value === 'not_going';

function isCoordinate(value: unknown): value is Coordinate {
  return isRecord(value) && isLatitude(value.latitude) && isLongitude(value.longitude);
}

/** numeric columns can arrive as a number or as text. */
function toKm(value: unknown): number | null {
  const km = typeof value === 'string' ? Number(value) : value;
  return typeof km === 'number' && Number.isFinite(km) && km >= 0 && km <= 5000 ? km : null;
}

/** [[lat, lon], …] from the server. */
function toLine(value: unknown): Coordinate[] | null {
  if (!Array.isArray(value) || value.length < 2 || value.length > 200) return null;
  const line: Coordinate[] = [];
  for (const point of value) {
    if (!Array.isArray(point) || point.length !== 2 || !isLatitude(point[0]) || !isLongitude(point[1])) return null;
    line.push({ latitude: point[0], longitude: point[1] });
  }
  return line;
}

function toMember(value: unknown): (GroupRideMember & { joinedAt: string }) | null {
  if (!isRecord(value) || !isText(value.user_id, 64) || !isResponse(value.response)) return null;
  const profile = isRecord(value.profiles) ? value.profiles : null;
  const name = typeof profile?.display_name === 'string' ? cleanDisplayName(profile.display_name) : null;
  return {
    userId: value.user_id,
    displayName: name ?? DEFAULT_DISPLAY_NAME,
    response: value.response,
    joinedAt: isDate(value.joined_at) ? value.joined_at : '',
  };
}

/** A group_rides row (with group_ride_members and their profiles) as a GroupRide, or null if it is not valid. */
export function parseGroupRideRow(value: unknown): GroupRide | null {
  if (!isRecord(value)) return null;
  const row = value;
  if (
    !isText(row.id, 64) || !isText(row.creator_id, 64) || !isText(row.name, 60) || !isDate(row.starts_at)
    || !isText(row.meeting_name, 80) || !isLatitude(row.meeting_latitude) || !isLongitude(row.meeting_longitude)
    || !isInviteCode(row.invite_code) || !(row.cancelled_at === null || isDate(row.cancelled_at))
  ) {
    return null;
  }
  let route: GroupRideRoute | null = null;
  if (row.route_line !== null && row.route_line !== undefined) {
    const line = toLine(row.route_line);
    const km = toKm(row.route_km);
    if (!line || km === null) return null;
    route = { line, distanceKm: km, style: isStyle(row.route_style) ? row.route_style : null };
  }
  const creatorId = row.creator_id;
  const members = (Array.isArray(row.group_ride_members) ? row.group_ride_members : [])
    .map(toMember)
    .filter((member): member is GroupRideMember & { joinedAt: string } => member !== null)
    .sort((a, b) => Number(b.userId === creatorId) - Number(a.userId === creatorId) || a.joinedAt.localeCompare(b.joinedAt))
    .map(({ userId, displayName, response }) => ({ userId, displayName, response }));

  // Set by the creator (set_group_ride_regroup); missing on a server without that migration.
  const regroup = isLatitude(row.regroup_latitude) && isLongitude(row.regroup_longitude)
    ? { latitude: row.regroup_latitude, longitude: row.regroup_longitude }
    : null;

  return {
    id: row.id,
    creatorId,
    name: row.name,
    startsAt: row.starts_at,
    meeting: { name: row.meeting_name, coordinate: { latitude: row.meeting_latitude, longitude: row.meeting_longitude } },
    route,
    inviteCode: row.invite_code,
    cancelledAt: row.cancelled_at,
    members,
    regroup,
  };
}

function isMember(value: unknown): value is GroupRideMember {
  return isRecord(value) && isText(value.userId, 64) && isText(value.displayName, 40) && isResponse(value.response);
}

function isRoute(value: unknown): value is GroupRideRoute {
  return isRecord(value) && Array.isArray(value.line) && value.line.length >= 2 && value.line.length <= 200
    && value.line.every(isCoordinate) && toKm(value.distanceKm) !== null
    && (value.style === null || isStyle(value.style));
}

/** A GroupRide as the cache keeps it. */
export function isGroupRide(value: unknown): value is GroupRide {
  return isRecord(value) && isText(value.id, 64) && isText(value.creatorId, 64) && isText(value.name, 60)
    && isDate(value.startsAt) && isRecord(value.meeting) && isText(value.meeting.name, 80)
    && isCoordinate(value.meeting.coordinate) && (value.route === null || isRoute(value.route))
    && isInviteCode(value.inviteCode) && (value.cancelledAt === null || isDate(value.cancelledAt))
    && Array.isArray(value.members) && value.members.every(isMember)
    && (value.regroup === undefined || value.regroup === null || isCoordinate(value.regroup));
}

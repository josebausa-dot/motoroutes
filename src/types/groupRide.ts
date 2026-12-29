import type { Coordinate, RouteStyle } from './route';

/** A member's answer. "pending": joined with the code but has not said VOY or NO VOY yet. */
export type GroupRideResponse = 'pending' | 'going' | 'not_going';

export interface GroupRideMember {
  userId: string;
  displayName: string;
  response: GroupRideResponse;
}

/** The route of a group ride: only what the others need to see it (simplified line, km, style). */
export interface GroupRideRoute {
  line: Coordinate[];
  distanceKm: number;
  style: RouteStyle | null;
}

export interface MeetingPoint {
  name: string;
  coordinate: Coordinate;
}

export interface GroupRide {
  id: string;
  creatorId: string;
  name: string;
  /** ISO 8601. */
  startsAt: string;
  meeting: MeetingPoint;
  route: GroupRideRoute | null;
  /** Six characters without the dashes ("K7M42Q"); shown as "K7M-42Q". */
  inviteCode: string;
  /** ISO 8601 when the creator cancelled it, or null. */
  cancelledAt: string | null;
  /** The creator first, then in the order they joined. */
  members: GroupRideMember[];
  /**
   * Where the creator wants the group to regroup, or null. Missing in rides
   * cached by earlier versions of the app (read it as null).
   */
  regroup?: Coordinate | null;
}

/** What the form sends to create or edit a group ride. */
export interface GroupRideInput {
  name: string;
  startsAt: Date;
  meeting: MeetingPoint;
  route: GroupRideRoute | null;
}

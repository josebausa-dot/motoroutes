import type { GroupRide, GroupRideMember, GroupRideResponse } from '../../types/groupRide';

export function isRideCreator(ride: GroupRide, userId: string | null): boolean {
  return userId !== null && ride.creatorId === userId;
}

/** The rider's own answer, or null if they are not in the list. */
export function myResponse(ride: GroupRide, userId: string | null): GroupRideResponse | null {
  return ride.members.find((member) => member.userId === userId)?.response ?? null;
}

export function membersWith(ride: GroupRide, response: GroupRideResponse): GroupRideMember[] {
  return ride.members.filter((member) => member.response === response);
}

export function creatorName(ride: GroupRide): string | null {
  return ride.members.find((member) => member.userId === ride.creatorId)?.displayName ?? null;
}

/** "1 va" / "4 van". */
export function goingLabel(ride: GroupRide): string {
  const count = membersWith(ride, 'going').length;
  return `${count} ${count === 1 ? 'va' : 'van'}`;
}

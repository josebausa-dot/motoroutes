import { formatRideDate, formatRideDistance } from '../../shared/lib/format';
import type { GroupRide } from '../../types/groupRide';
import type { RouteStyle } from '../../types/route';
import { formatInviteCode } from './inviteCode';

/** A group ride counts as upcoming until 12 hours after it starts (the same window as the server). */
export const UPCOMING_GRACE_MS = 12 * 60 * 60 * 1000;

export function isUpcoming(ride: GroupRide, now: Date = new Date()): boolean {
  return Date.parse(ride.startsAt) > now.getTime() - UPCOMING_GRACE_MS;
}

/**
 * In the list, a ride goes to PASADAS 4 hours after it starts (or as soon as it
 * is cancelled), so it does not stay on top all day. The server lets the creator
 * delete it from then on (delete_group_ride). Joining, answering and the group
 * ride keep the 12-hour window of isUpcoming.
 */
export const PAST_AFTER_MS = 4 * 60 * 60 * 1000;

export function isPast(ride: GroupRide, now: Date = new Date()): boolean {
  return Boolean(ride.cancelledAt) || Date.parse(ride.startsAt) <= now.getTime() - PAST_AFTER_MS;
}

const STYLE_LABELS: Record<RouteStyle, string> = { direct: 'Directa', balanced: 'Equilibrada', curvy: 'Curvas' };

export function routeStyleLabel(style: RouteStyle | null): string | null {
  return style ? STYLE_LABELS[style] : null;
}

/** "09:30", in the phone's time zone. */
export function formatStartTime(isoDate: string): string {
  const date = new Date(isoDate);
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

/** "Domingo 14 de diciembre · 09:30". */
export function formatStartsAt(isoDate: string, now: Date = new Date()): string {
  return `${formatRideDate(isoDate, 'long', now)} · ${formatStartTime(isoDate)}`;
}

/** The calendar badge of a card (Figma): "DOM", "14", "DIC". */
export function dateBadge(isoDate: string): { weekday: string; day: string; month: string } {
  const [weekday, day, month] = formatRideDate(isoDate, 'short', new Date(isoDate)).split(' ');
  return { weekday: weekday.toUpperCase(), day, month: month.toUpperCase() };
}

/** "Curvas · 128 km", or null without a route. */
export function routeSummary(ride: GroupRide): string | null {
  if (!ride.route) return null;
  const style = routeStyleLabel(ride.route.style);
  const km = `${formatRideDistance(ride.route.distanceKm)} km`;
  return style ? `${style} · ${km}` : km;
}

/** The text for WhatsApp (or any app in the share sheet): name, day, time, meeting point and code. */
export function shareMessage(ride: GroupRide, now: Date = new Date()): string {
  const day = formatRideDate(ride.startsAt, 'long', now).toLowerCase();
  return [
    `🏍️ ${ride.name}`,
    `📅 ${day}, a las ${formatStartTime(ride.startsAt)}`,
    `📍 Encuentro: ${ride.meeting.name}`,
    googleMapsUrl(ride),
    ride.route ? `🛣️ ${routeSummary(ride)}` : null,
    '',
    `Únete en MotoRoutes › Quedadas › Unirse con código: ${formatInviteCode(ride.inviteCode)}`,
  ].filter((line) => line !== null).join('\n');
}

/**
 * Google Maps with a pin on the meeting point: the link in the shared text,
 * because it opens on iPhone and on Android alike.
 */
export function googleMapsUrl(ride: GroupRide): string {
  const { latitude, longitude } = ride.meeting.coordinate;
  return `https://www.google.com/maps/search/?api=1&query=${latitude}%2C${longitude}`;
}

/** "Abrir en Mapas" inside the app: Apple Maps on iPhone, Google Maps on Android. */
export function meetingMapsUrl(ride: GroupRide, platform: string): string {
  return platform === 'ios' ? appleMapsUrl(ride) : googleMapsUrl(ride);
}

/** Apple Maps with a pin on the meeting point and its name. */
export function appleMapsUrl(ride: GroupRide): string {
  const { latitude, longitude } = ride.meeting.coordinate;
  return `https://maps.apple.com/?ll=${latitude},${longitude}&q=${encodeURIComponent(ride.meeting.name)}`;
}

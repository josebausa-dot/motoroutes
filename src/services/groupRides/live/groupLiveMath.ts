import type { Coordinate } from '../../../types/route';
import { calculateDistanceMeters } from '../../../utils/geo';
import { type MeasuredRoute, progressOnRoute } from '../../../utils/routeGeometry';
import { DEFAULT_GROUP_ALERTS, type GroupAlertSettings } from './groupAlertSettings';
import type { PositionMessage } from './groupLiveMessages';

/** Without a position for this long, "sin señal". The other thresholds are the rider's (groupAlertSettings). */
export const NO_SIGNAL_MS = 2 * 60 * 1000;
export const STOPPED_SPEED_KMH = 5;

/** A companion as this phone knows them: their last position and since when they stand still. */
export interface Companion {
  userId: string;
  coordinate: Coordinate;
  speedKmh: number | null;
  heading: number | null;
  /** When this phone last heard from them (ms). */
  heardAt: number;
  /** Since when their speed is under 5 km/h (ms), or null while moving. */
  stoppedSince: number | null;
}

export function applyPosition(previous: Companion | undefined, message: PositionMessage, now: number): Companion {
  const stopped = message.s !== null && message.s < STOPPED_SPEED_KMH;
  return {
    userId: message.u,
    coordinate: { latitude: message.lat, longitude: message.lon },
    speedKmh: message.s,
    heading: message.h,
    heardAt: now,
    stoppedSince: stopped ? previous?.stoppedSince ?? now : null,
  };
}

/** Me, to measure the others from. */
export interface Me {
  coordinate: Coordinate;
  /** Degrees, 0 = north; null when unknown (standing still). */
  heading: number | null;
}

export interface Gap {
  meters: number;
  /** null when it cannot be told (no route and no heading). */
  direction: 'ahead' | 'behind' | null;
}

function bearingDegrees(from: Coordinate, to: Coordinate): number {
  const rad = Math.PI / 180;
  const y = Math.sin((to.longitude - from.longitude) * rad) * Math.cos(to.latitude * rad);
  const x = Math.cos(from.latitude * rad) * Math.sin(to.latitude * rad)
    - Math.sin(from.latitude * rad) * Math.cos(to.latitude * rad) * Math.cos((to.longitude - from.longitude) * rad);
  return (Math.atan2(y, x) / rad + 360) % 360;
}

/**
 * How far a companion is and whether ahead or behind. On the ride's route,
 * measured along it; off it or without a route, in a straight line, ahead
 * if they are in front of where I am heading.
 */
export function gapTo(me: Me, other: Coordinate, route: MeasuredRoute | null, myAlongMeters: number | null): Gap {
  if (route && myAlongMeters !== null) {
    const theirs = progressOnRoute(route, other, null);
    if (theirs !== null) {
      const meters = Math.abs(theirs - myAlongMeters);
      return { meters, direction: theirs >= myAlongMeters ? 'ahead' : 'behind' };
    }
  }
  const meters = calculateDistanceMeters(me.coordinate, other);
  if (me.heading === null) return { meters, direction: null };
  const difference = Math.abs(((bearingDegrees(me.coordinate, other) - me.heading + 540) % 360) - 180);
  return { meters, direction: difference <= 90 ? 'ahead' : 'behind' };
}

export type CompanionState = 'noSignal' | 'stopped' | 'behind' | 'ok';

/**
 * `behind` is the gap that counts for "se ha quedado atrás": on the route, to the
 * rider just ahead of them; without a route, to me.
 */
export function companionState(
  companion: Companion,
  behind: Gap,
  now: number,
  thresholds: GroupAlertSettings = DEFAULT_GROUP_ALERTS,
): CompanionState {
  if (now - companion.heardAt > NO_SIGNAL_MS) return 'noSignal';
  if (companion.stoppedSince !== null && now - companion.stoppedSince > thresholds.stoppedMinutes * 60_000) return 'stopped';
  if (behind.direction === 'behind' && behind.meters > thresholds.behindKm * 1000) return 'behind';
  return 'ok';
}

/** "300 m", "1,2 km"; under 50 m, "junto a ti". */
export function formatGap(meters: number): string {
  if (meters < 50) return 'junto a ti';
  // Rounded first, so 990 m reads "1,0 km" and not "1000 m".
  const toFifty = Math.round(meters / 50) * 50;
  if (toFifty < 1000) return `${toFifty} m`;
  return `${(Math.round(meters / 100) / 10).toFixed(1).replace('.', ',')} km`;
}

function gapText(gap: Gap): string {
  const distance = formatGap(gap.meters);
  if (gap.meters < 50 || gap.direction === null) return gap.meters < 50 ? distance : `a ${distance}`;
  return `${distance} ${gap.direction === 'ahead' ? 'delante' : 'detrás'}`;
}

/** The line in the list: "Carlos · 300 m delante", "Ana · sin moverse · 1,2 km detrás", "Luis · sin señal". */
export function companionLine(name: string, gap: Gap, state: CompanionState): string {
  if (state === 'noSignal') return `${name} · sin señal`;
  if (state === 'stopped') return `${name} · sin moverse · ${gapText(gap)}`;
  return `${name} · ${gapText(gap)}`;
}

const MINUTES_SPOKEN: Record<number, string> = { 2: 'dos', 3: 'tres', 5: 'cinco', 10: 'diez' };

/** The alert banner, and what is said aloud. */
export function alertTexts(
  name: string,
  gap: Gap,
  state: Exclude<CompanionState, 'ok'>,
  stoppedMinutes: number = DEFAULT_GROUP_ALERTS.stoppedMinutes,
): { text: string; spoken: string } {
  const distance = formatGap(gap.meters);
  const spokenDistance = distance.replace(/ km$/, ' kilómetros').replace(/ m$/, ' metros');
  if (state === 'noSignal') return { text: `${name} está sin señal`, spoken: `${name} está sin señal.` };
  if (state === 'behind') {
    return { text: `${name} se ha quedado ${distance} detrás`, spoken: `${name} se ha quedado ${spokenDistance} detrás.` };
  }
  return {
    text: `${name} se ha parado · ${gapText(gap)}`,
    spoken: `${name} lleva más de ${MINUTES_SPOKEN[stoppedMinutes] ?? stoppedMinutes} minutos sin moverse${gap.meters >= 50 ? `, a ${spokenDistance}` : ''}.`,
  };
}

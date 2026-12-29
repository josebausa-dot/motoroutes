import * as Speech from 'expo-speech';
import { useEffect, useRef, useState } from 'react';
import { refreshGroupRides } from '../../../hooks/useGroupRides';
import { setGroupRideRegroup } from '../../../services/groupRides/groupRideService';
import {
  REGROUP_ARRIVAL_TEXT,
  REGROUP_ARRIVED_METERS,
  regroupDistance,
  regroupKey,
  regroupLine,
} from '../../../services/groupRides/live/groupRegroup';
import type { GroupRide } from '../../../types/groupRide';
import type { Coordinate } from '../../../types/route';
import type { MeasuredRoute } from '../../../utils/routeGeometry';

export interface GroupRegroup {
  coordinate: Coordinate;
  meters: number | null;
  /** "REAGRUPAR · 4,2 KM" (null until there is a position). */
  line: string | null;
}

export interface RegroupAlert {
  key: string;
  text: string;
}

export interface RegroupControls {
  regroup: GroupRegroup | null;
  /** "Llegas al reagrupamiento" while there (said once per point). */
  arrival: RegroupAlert | null;
  /** The ride's creator (or the simulation): REAGRUPAR AQUÍ and QUITAR. */
  canMark: boolean;
  busy: boolean;
  error: string | null;
  markHere: () => void;
  clear: () => void;
}

interface RegroupOptions {
  ride: GroupRide | undefined;
  userId: string | null;
  /** The point in use (the ride's, or the simulation's). */
  point: Coordinate | null;
  simulating: boolean;
  me: Coordinate | null;
  route: MeasuredRoute | null;
  myAlongMeters: number | null;
  voice: boolean;
  /** While simulating, marking stays on the phone. */
  markSimulated: (point: 'here' | null) => void;
}

/**
 * The regroup point in Salida: how far it is, the arrival (on screen while
 * there, and said once), and marking or taking it away (only its creator; the
 * server checks it too).
 */
export function useGroupRegroup({ ride, userId, point, simulating, me, route, myAlongMeters, voice, markSimulated }: RegroupOptions): RegroupControls {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const announced = useRef(new Set<string>());

  const meters = point && me ? regroupDistance(me, point, route, myAlongMeters) : null;
  const arrivalKey = point && meters !== null && meters <= REGROUP_ARRIVED_METERS ? regroupKey(point) : null;

  // Said once for each point, even if the rider moves off and comes back.
  useEffect(() => {
    if (!arrivalKey || announced.current.has(arrivalKey)) return;
    announced.current.add(arrivalKey);
    if (!voice) return;
    try {
      Speech.speak(REGROUP_ARRIVAL_TEXT, { language: 'es-ES' });
    } catch {
      // Speech is a bonus: the banner shows it.
    }
  }, [arrivalKey, voice]);

  const send = async (next: 'here' | null) => {
    if (simulating) {
      markSimulated(next);
      return;
    }
    if (!ride || (next === 'here' && !me)) return;
    setBusy(true);
    setError(null);
    try {
      await setGroupRideRegroup(ride.id, next === 'here' ? me : null);
      await refreshGroupRides();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'No se pudo guardar el punto. Inténtalo de nuevo.');
    } finally {
      setBusy(false);
    }
  };

  return {
    regroup: point ? { coordinate: point, meters, line: meters === null ? null : regroupLine(meters) } : null,
    arrival: arrivalKey ? { key: arrivalKey, text: REGROUP_ARRIVAL_TEXT } : null,
    canMark: simulating || Boolean(ride && userId && ride.creatorId === userId),
    busy,
    error,
    markHere: () => void send('here'),
    clear: () => void send(null),
  };
}

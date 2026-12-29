import type { LocationObject } from 'expo-location';
import * as Speech from 'expo-speech';
import { useEffect, useMemo, useRef, useState } from 'react';
import { refreshGroupRides, useGroupRides } from '../../../hooks/useGroupRides';
import { useGroupAlertSettings } from '../../../services/groupRides/live/groupAlertSettings';
import { listenToGroupRide, type ChannelStatus } from '../../../services/groupRides/live/groupLiveChannel';
import { applyPosition, STOPPED_SPEED_KMH, type Companion, type Me } from '../../../services/groupRides/live/groupLiveMath';
import {
  readVoiceAlerts,
  setGroupLiveSessionPaused,
  useGroupLiveSession,
} from '../../../services/groupRides/live/groupLiveSession';
import {
  SIM_ME_ID,
  SIMULATED_RIDERS,
  simulatedMe,
  stopGroupSimulation,
  useGroupSimulation,
} from '../../../services/groupRides/live/groupSimulation';
import { sendLeave, shareRideLocations, stopSharing } from '../../../services/groupRides/live/positionSender';
import { setContinuousRideUpdates } from '../../../services/backgroundLocation';
import type { Coordinate, PlannedRoute } from '../../../types/route';
import { toSpeedKmh } from '../../../utils/rideMetrics';
import { measureRoute } from '../../../utils/routeGeometry';
import { useGroupRegroup, type RegroupControls } from './useGroupRegroup';
import { useSimulatedGroup } from './useSimulatedGroup';
import { groupColors } from '../../../shared/theme';
import type { RouteTrackerStatus } from '../../../hooks/useRouteTracker';
import {
  buildGroupView,
  type CompanionView,
  type GroupMemberInput,
  type GroupRiderRow,
  type GroupSummary,
} from './groupLiveView';

export type { CompanionView, GroupRiderRow, GroupSummary } from './groupLiveView';

/** How often the list is checked again (who is stopped or without signal). */
const TICK_MS = 15_000;

export interface GroupAlert {
  key: string;
  text: string;
}

export interface GroupRideLive {
  active: boolean;
  sharing: boolean;
  /** Members who said VOY, the rider included ("4 motos"). */
  riders: number;
  companions: CompanionView[];
  /** Where I am for the group (simulated while simulating). */
  meCoordinate: Coordinate | null;
  /** Every rider, me included, in the order of the group. */
  rows: GroupRiderRow[];
  summary: GroupSummary;
  alert: GroupAlert | null;
  /** Every alert now: the arrival at the regroup point first, then the riders'. */
  alerts: GroupAlert[];
  /** The regroup point, how far it is, and marking it (its creator). */
  regroup: RegroupControls;
  channel: ChannelStatus;
  /** Development builds only: fake riders instead of the channel. */
  simulating: boolean;
  leave: () => void;
}

const EMPTY_SUMMARY: GroupSummary = { hasRoute: false, spanMeters: null, spreadMeters: null };

/**
 * The group ride in Salida: sends the rider's position (in the foreground; the
 * background GPS task sends it too), listens to the others, works out the
 * group's order on the ride's route, who is stopped, without signal or left
 * behind, and raises (and says) the alerts with the rider's thresholds.
 * Pausing stops sharing; finishing or leaving the group ends it.
 *
 * In a development build a simulation can take the channel's place: nothing is
 * sent or received then (see groupSimulation.ts).
 */
export function useGroupRideLive(status: RouteTrackerStatus, location: LocationObject | null, plannedRoute: PlannedRoute | undefined): GroupRideLive {
  const session = useGroupLiveSession();
  const simulation = useGroupSimulation();
  const { rides, userId } = useGroupRides();
  const thresholds = useGroupAlertSettings();
  const rideId = simulation?.rideId ?? session?.rideId ?? null;
  const ride = rideId ? rides.find((item) => item.id === rideId) : undefined;
  const [companions, setCompanions] = useState<Record<string, Companion>>({});
  const [channel, setChannel] = useState<ChannelStatus>('connecting');
  const [now, setNow] = useState(() => Date.now());
  const [voice, setVoice] = useState(true);
  const spoken = useRef(new Set<string>());
  // Each rider's last metre on the route (a memory between renders, filled after each one).
  const [along] = useState(() => new Map<string, number>());
  const previousStatus = useRef(status);
  const simulating = Boolean(simulation && ride?.route && status === 'recording');
  // While simulating, nothing goes to the network, even with a real session.
  const sharing = !simulation && Boolean(session && !session.paused && status === 'recording');
  const liveRideId = simulation ? null : session?.rideId ?? null;

  // While in a group ride, the GPS also reports while standing still (signs of life).
  useEffect(() => {
    setContinuousRideUpdates(liveRideId !== null);
  }, [liveRideId]);

  // The ride's members (names, who goes) and the voice setting.
  useEffect(() => {
    if (!rideId) return;
    void refreshGroupRides();
    void readVoiceAlerts().then(setVoice);
  }, [rideId]);

  // Listen to the group while sharing.
  useEffect(() => {
    if (!liveRideId || !sharing) return;
    const stop = listenToGroupRide(liveRideId, {
      onPosition: (message) => setCompanions((current) => ({
        ...current,
        [message.u]: applyPosition(current[message.u], message, Date.now()),
      })),
      onLeave: (leaver) => setCompanions((current) => {
        const next = { ...current };
        delete next[leaver];
        return next;
      }),
      onStatus: setChannel,
      // The creator moved the regroup point: read the ride again.
      onRegroup: () => void refreshGroupRides(),
    });
    const timer = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => {
      stop();
      clearInterval(timer);
    };
  }, [liveRideId, sharing]);

  const measured = useMemo(() => {
    const line = ride?.route?.line ?? plannedRoute?.routeCoordinates;
    return line && line.length >= 2 ? measureRoute(line) : null;
  }, [ride?.route?.line, plannedRoute?.routeCoordinates]);

  // The regroup point: the ride's, or the one marked while simulating (which never goes to the server).
  const regroupPoint = simulating && simulation?.regroup ? simulation.regroup.coordinate : ride?.regroup ?? null;
  const { simRegroup, markSimulatedRegroup } = useSimulatedGroup({ simulating, simulation, measured, regroupPoint, setCompanions, setNow });

  // Send from the foreground too: each new fix, and a sign of life while stopped.
  useEffect(() => {
    if (sharing && location) void shareRideLocations([location]);
  }, [sharing, location, now]);

  // Pausing stops sharing; finishing ends the group ride (and a simulation).
  useEffect(() => {
    const before = previousStatus.current;
    previousStatus.current = status;
    if (before === status) return;
    if (status === 'idle' && before !== 'idle') stopGroupSimulation();
    if (!session || simulation) return;
    if (status === 'paused') {
      void setGroupLiveSessionPaused(true).then(() => sendLeave(session));
    } else if (status === 'recording' && before === 'paused') {
      void setGroupLiveSessionPaused(false);
    } else if (status === 'idle' && before !== 'idle') {
      void stopSharing(session);
    }
  }, [status, session, simulation]);

  const going = ride?.members.filter((member) => member.response === 'going') ?? [];
  const members: GroupMemberInput[] = simulating
    ? SIMULATED_RIDERS.map((rider, index) => ({ userId: rider.userId, displayName: rider.displayName, color: groupColors[(index + 1) % groupColors.length] }))
    : going.filter((member) => member.userId !== userId).map((member) => ({
      userId: member.userId,
      displayName: member.displayName,
      color: groupColors[Math.max(0, ride?.members.findIndex((item) => item.userId === member.userId) ?? 0) % groupColors.length],
    }));

  const me: Me | null = simulating && measured && simulation?.startedAt
    ? { coordinate: simulatedMe(measured, simulation.startedAt, now, simRegroup), heading: null }
    : location ? {
      coordinate: { latitude: location.coords.latitude, longitude: location.coords.longitude },
      heading: typeof location.coords.heading === 'number' && location.coords.heading >= 0 ? location.coords.heading : null,
    } : null;
  const mySpeed = toSpeedKmh(location?.coords.speed ?? null);
  const view = me && (sharing || simulating)
    ? buildGroupView({
      me,
      meId: simulating ? SIM_ME_ID : userId ?? 'me',
      meMoving: simulating || (mySpeed !== null && mySpeed >= STOPPED_SPEED_KMH),
      members,
      companions,
      route: measured,
      now,
      thresholds,
      previousAlong: along,
      regroup: regroupPoint,
    })
    : null;

  // Keeps each rider's place on the route for the next time (loops, there-and-backs).
  const nextAlong = view?.along;
  useEffect(() => {
    if (!nextAlong) return;
    along.clear();
    for (const [rider, meters] of nextAlong) along.set(rider, meters);
  }, [along, nextAlong]);

  const regroup = useGroupRegroup({
    ride, userId, point: regroupPoint, simulating, me: me?.coordinate ?? null, route: measured, voice,
    myAlongMeters: view?.along.get(simulating ? SIM_ME_ID : userId ?? 'me') ?? null,
    markSimulated: (point) => markSimulatedRegroup(point, now),
  });

  const alerts = view?.alerts ?? [];
  const alertKeys = alerts.map((alert) => alert.key).join('|');

  // Each alert is said once while it lasts; it can be said again if it comes back.
  useEffect(() => {
    const current = new Set(alerts.map((alert) => alert.key));
    for (const alert of alerts) {
      if (!spoken.current.has(alert.key) && voice) {
        try {
          Speech.speak(alert.spoken, { language: 'es-ES' });
        } catch {
          // Speech is a bonus: the banner stays on screen.
        }
      }
    }
    spoken.current = current;
    // alertKeys stands for the alerts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alertKeys, voice]);

  return {
    active: Boolean(session) || simulating,
    sharing: sharing || simulating,
    riders: simulating ? SIMULATED_RIDERS.length + 1 : going.length,
    companions: view?.companions ?? [],
    meCoordinate: me?.coordinate ?? null,
    rows: view?.rows ?? [],
    summary: view?.summary ?? EMPTY_SUMMARY,
    alert: regroup.arrival ?? (alerts[0] ? { key: alerts[0].key, text: alerts[0].text } : null),
    alerts: [...(regroup.arrival ? [regroup.arrival] : []), ...alerts.map(({ key, text }) => ({ key, text }))],
    regroup,
    channel: simulating ? 'connected' : channel,
    simulating,
    leave: () => (simulation ? stopGroupSimulation() : void stopSharing(session)),
  };
}

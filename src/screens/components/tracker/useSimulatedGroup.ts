import { useEffect, useMemo, type Dispatch, type SetStateAction } from 'react';
import { applyPosition, type Companion } from '../../../services/groupRides/live/groupLiveMath';
import {
  runGroupSimulation,
  setSimulatedRegroup,
  SIM_TICK_MS,
  simulatedPositions,
  simulatedRegroupPoint,
  type GroupSimulation,
  type SimRegroup,
} from '../../../services/groupRides/live/groupSimulation';
import type { Coordinate } from '../../../types/route';
import { progressOnRoute, type MeasuredRoute } from '../../../utils/routeGeometry';

interface SimulatedGroupOptions {
  simulating: boolean;
  simulation: GroupSimulation | null;
  measured: MeasuredRoute | null;
  /** The regroup point in use: the fake riders ride to it. */
  regroupPoint: Coordinate | null;
  setCompanions: Dispatch<SetStateAction<Record<string, Companion>>>;
  setNow: (time: number) => void;
}

/**
 * MODO SIMULACIÓN (development builds only): the fake riders "send" a
 * position every 5 s while recording, riding to the regroup point if there is
 * one. Returns that point on the route (for "my" simulated position too) and
 * how to mark it while simulating: 1 km ahead of the first rider, never sent.
 */
export function useSimulatedGroup({ simulating, simulation, measured, regroupPoint, setCompanions, setNow }: SimulatedGroupOptions): {
  simRegroup: SimRegroup | null;
  markSimulatedRegroup: (point: 'here' | null, now: number) => void;
} {
  const regroupLat = regroupPoint?.latitude ?? null;
  const regroupLon = regroupPoint?.longitude ?? null;
  const simRegroup = useMemo(() => {
    if (!simulating || !measured || regroupLat === null || regroupLon === null) return null;
    const alongMeters = progressOnRoute(measured, { latitude: regroupLat, longitude: regroupLon }, null);
    const setAt = simulation?.regroup?.setAt ?? simulation?.startedAt ?? 0;
    return alongMeters === null ? null : { alongMeters, setAt };
  }, [simulating, measured, regroupLat, regroupLon, simulation?.regroup?.setAt, simulation?.startedAt]);

  useEffect(() => {
    if (!simulating || !measured) return;
    runGroupSimulation();
    const tick = () => {
      const time = Date.now();
      const startedAt = simulation?.startedAt ?? time;
      setCompanions((current) => {
        const next = { ...current };
        for (const message of simulatedPositions(measured, startedAt, time, simRegroup)) next[message.u] = applyPosition(current[message.u], message, time);
        return next;
      });
      setNow(time);
    };
    tick();
    const timer = setInterval(tick, SIM_TICK_MS);
    return () => clearInterval(timer);
  }, [simulating, measured, simulation?.startedAt, simRegroup, setCompanions, setNow]);

  const markSimulatedRegroup = (point: 'here' | null, now: number) => {
    const startedAt = simulation?.startedAt;
    if (point === null) setSimulatedRegroup(null);
    else if (measured && startedAt) setSimulatedRegroup(simulatedRegroupPoint(measured, startedAt, now, simRegroup));
  };
  return { simRegroup, markSimulatedRegroup };
}

import { useCallback, useEffect, useRef, useState } from 'react';
import type { LocationObject } from 'expo-location';
import {
  startRideLocationUpdates,
  stopRideLocationUpdates,
  subscribeToRideLocations,
} from '../services/backgroundLocation';
import {
  appendRidePoint,
  finishRide,
  pauseRide,
  resumeRide,
  startRide,
} from '../services/rideStorage';
import { resetLeanRide, setLeanSpeed, takeLeanSincePreviousPoint } from '../services/leanSensor';
import type { RecordedRoute, RoutePoint } from '../types/route';
import { calculateDistanceMeters } from '../utils/geo';
import {
  addSpeedSample,
  averageSpeed,
  isAccurateEnough,
  MAX_POINT_ACCURACY_METERS,
  type SpeedSample,
  toSpeedKmh,
} from '../utils/rideMetrics';

export type RouteTrackerStatus = 'idle' | 'recording' | 'paused';
/** 'background' keeps recording with the screen locked; 'foreground' only while the app is open. */
export type RouteTrackingMode = 'background' | 'foreground';

export interface StartRouteOptions {
  /** True when the rider granted "Always" location access. */
  background: boolean;
  /** Garage motorcycle for this ride; its odometer gets the kilometres when saved. */
  motorcycleId?: string | null;
}

const MIN_POINT_DISTANCE_METERS = 3;
const RIDE_STORAGE_ERROR =
  'No se pudo guardar la salida en el móvil. Sigue grabando, pero si la app se cierra podrías perder parte del recorrido.';

function createRoutePoint(location: LocationObject): RoutePoint {
  const { latitude, longitude, speed, altitude } = location.coords;
  const point: RoutePoint = {
    latitude,
    longitude,
    timestamp: location.timestamp,
    speed: toSpeedKmh(speed) ?? 0,
  };
  if (altitude !== null && Number.isFinite(altitude)) {
    point.altitude = altitude;
  }
  return point;
}

/** Recent precise speed readings and their moving average, for the speed shown on screen. */
interface SpeedDisplay {
  location: LocationObject | null;
  samples: SpeedSample[];
  speedKmh: number | null;
}

function updateSpeedDisplay(previous: SpeedDisplay, location: LocationObject | null): SpeedDisplay {
  if (!location) {
    return { ...previous, location };
  }
  const speedKmh = toSpeedKmh(location.coords.speed);
  if (speedKmh === null) {
    return { location, samples: [], speedKmh: null };
  }
  if (!isAccurateEnough(location.coords.accuracy)) {
    return { ...previous, location };
  }
  const samples = addSpeedSample(previous.samples, { timestamp: location.timestamp, speedKmh });
  return { location, samples, speedKmh: averageSpeed(samples) };
}

/** Records GPS updates, route distance, and elapsed time, writing each point to SQLite. */
export function useRouteTracker(location: LocationObject | null) {
  const [status, setStatus] = useState<RouteTrackerStatus>('idle');
  const [points, setPoints] = useState<RoutePoint[]>([]);
  const [distanceKm, setDistanceKm] = useState(0);
  const [durationSeconds, setDurationSeconds] = useState(0);
  const [completedRoute, setCompletedRoute] = useState<RecordedRoute | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [trackingMode, setTrackingMode] = useState<RouteTrackingMode>('foreground');
  const [maxSpeedKmh, setMaxSpeedKmh] = useState(0);
  const [speedDisplay, setSpeedDisplay] = useState<SpeedDisplay>({
    location: null,
    samples: [],
    speedKmh: null,
  });
  // Adjusted while rendering when the location changes, as React recommends over an effect.
  if (speedDisplay.location !== location) {
    setSpeedDisplay(updateSpeedDisplay(speedDisplay, location));
  }
  const currentSpeedKmh = speedDisplay.speedKmh;

  const pointsRef = useRef<RoutePoint[]>([]);
  const distanceMetersRef = useRef(0);
  const elapsedMillisecondsRef = useRef(0);
  const recordingStartedAtRef = useRef<number | null>(null);
  const routeDateRef = useRef<Date | null>(null);
  const rideIdRef = useRef<string | null>(null);
  const motorcycleIdRef = useRef<string | null>(null);
  const maxSpeedKmhRef = useRef(0);
  /** Recent speeds of the ride, for its smoothed maximum. */
  const rideSpeedSamplesRef = useRef<SpeedSample[]>([]);
  /** B3: the first point after resuming starts a new stretch and adds no distance. */
  const resumedSincePauseRef = useRef(false);

  /** Every change is written to SQLite at once; a failed write only shows a warning. */
  const persist = useCallback((write: Promise<void>) => {
    write.catch(() => setError(RIDE_STORAGE_ERROR));
  }, []);

  const appendLocation = useCallback((updatedLocation: LocationObject) => {
    // Imprecise fixes (tunnels, gorges, city) would add false jumps.
    if (!isAccurateEnough(updatedLocation.coords.accuracy)) {
      return;
    }

    const speedKmh = toSpeedKmh(updatedLocation.coords.speed);
    // The lean's turn formula needs the latest speed.
    setLeanSpeed(speedKmh);
    if (speedKmh !== null) {
      rideSpeedSamplesRef.current = addSpeedSample(rideSpeedSamplesRef.current, {
        timestamp: updatedLocation.timestamp,
        speedKmh,
      });
      const smoothedSpeed = averageSpeed(rideSpeedSamplesRef.current) ?? 0;
      if (smoothedSpeed > maxSpeedKmhRef.current) {
        maxSpeedKmhRef.current = smoothedSpeed;
        setMaxSpeedKmh(smoothedSpeed);
      }
    }

    const newPoint = createRoutePoint(updatedLocation);
    const previousPoint = pointsRef.current[pointsRef.current.length - 1];
    const startsNewStretch = resumedSincePauseRef.current;
    const segmentDistance = previousPoint && !startsNewStretch
      ? calculateDistanceMeters(previousPoint, newPoint)
      : 0;

    if (previousPoint && !startsNewStretch && segmentDistance < MIN_POINT_DISTANCE_METERS) {
      return;
    }

    resumedSincePauseRef.current = false;
    const leanDeg = takeLeanSincePreviousPoint();
    if (leanDeg !== null) {
      newPoint.leanDeg = leanDeg;
    }
    const nextPoints = [...pointsRef.current, newPoint];
    pointsRef.current = nextPoints;
    distanceMetersRef.current += segmentDistance;
    setPoints(nextPoints);
    setDistanceKm(distanceMetersRef.current / 1000);
    if (rideIdRef.current !== null) {
      persist(appendRidePoint(
        rideIdRef.current,
        newPoint,
        distanceMetersRef.current / 1000,
        maxSpeedKmhRef.current,
      ));
    }
  }, [persist]);

  /** Builds the ride as it stands now, without stopping the recording. */
  const buildRouteSnapshot = useCallback((): RecordedRoute => {
    const startedAt = recordingStartedAtRef.current;
    const elapsedMilliseconds =
      elapsedMillisecondsRef.current + (startedAt === null ? 0 : Date.now() - startedAt);
    const routeDate = routeDateRef.current ?? new Date();
    const route: RecordedRoute = {
      id: `${routeDate.getTime()}`,
      name: `Ruta del ${routeDate.toLocaleDateString('es-ES')}`,
      points: pointsRef.current,
      distanceKm: distanceMetersRef.current / 1000,
      durationSeconds: Math.floor(elapsedMilliseconds / 1000),
      maxSpeedKmh: maxSpeedKmhRef.current,
      date: routeDate.toISOString(),
    };
    if (motorcycleIdRef.current !== null) {
      route.motorcycleId = motorcycleIdRef.current;
    }
    return route;
  }, []);

  useEffect(() => {
    // Stop updates left running by a ride that ended without "Finalizar" (crash or kill).
    stopRideLocationUpdates().catch(() => undefined);
  }, []);

  useEffect(() => {
    if (status !== 'recording' || trackingMode !== 'background') {
      return;
    }

    let isActive = true;
    const unsubscribe = subscribeToRideLocations((locations) => {
      for (const updatedLocation of locations) {
        appendLocation(updatedLocation);
      }
    });
    startRideLocationUpdates().catch(() => {
      if (isActive) {
        setError('No se pudo activar la grabación en segundo plano. Se grabará solo con la app abierta.');
        setTrackingMode('foreground');
      }
    });

    // Pausing or finishing stops the GPS task to save battery.
    return () => {
      isActive = false;
      unsubscribe();
      stopRideLocationUpdates().catch(() => undefined);
    };
  }, [appendLocation, status, trackingMode]);

  useEffect(() => {
    if (status === 'recording' && trackingMode === 'foreground' && location) {
      appendLocation(location);
    }
  }, [appendLocation, location, status, trackingMode]);

  useEffect(() => {
    if (status !== 'recording') {
      return;
    }

    const intervalId = setInterval(() => {
      const startedAt = recordingStartedAtRef.current;
      if (startedAt !== null) {
        setDurationSeconds(
          Math.floor(
            (elapsedMillisecondsRef.current + Date.now() - startedAt) / 1000,
          ),
        );
      }
    }, 1000);

    return () => clearInterval(intervalId);
  }, [status]);

  const start = useCallback(({ background, motorcycleId = null }: StartRouteOptions) => {
    if (!location) {
      setError('Espera a que el GPS encuentre tu posición antes de iniciar.');
      return;
    }
    if (!isAccurateEnough(location.coords.accuracy)) {
      setError(
        `La señal GPS aún es débil (más de ${MAX_POINT_ACCURACY_METERS} m de margen). ` +
          'Espera unos segundos a que mejore antes de iniciar.',
      );
      return;
    }

    const startedAt = Date.now();
    pointsRef.current = [createRoutePoint(location)];
    distanceMetersRef.current = 0;
    elapsedMillisecondsRef.current = 0;
    recordingStartedAtRef.current = startedAt;
    routeDateRef.current = new Date(startedAt);
    maxSpeedKmhRef.current = 0;
    motorcycleIdRef.current = motorcycleId;
    rideSpeedSamplesRef.current = [];
    resumedSincePauseRef.current = false;
    resetLeanRide();
    setLeanSpeed(null);
    const route = buildRouteSnapshot();
    rideIdRef.current = route.id;
    persist(startRide(route, startedAt));

    setPoints(pointsRef.current);
    setDistanceKm(0);
    setDurationSeconds(0);
    setMaxSpeedKmh(0);
    setCompletedRoute(null);
    setError(null);
    setTrackingMode(background ? 'background' : 'foreground');
    setStatus('recording');
  }, [buildRouteSnapshot, location, persist]);

  const pause = useCallback(() => {
    const startedAt = recordingStartedAtRef.current;
    if (status !== 'recording' || startedAt === null) {
      return;
    }

    elapsedMillisecondsRef.current += Date.now() - startedAt;
    recordingStartedAtRef.current = null;
    if (rideIdRef.current !== null) {
      persist(pauseRide(rideIdRef.current, elapsedMillisecondsRef.current));
    }
    setDurationSeconds(Math.floor(elapsedMillisecondsRef.current / 1000));
    setLeanSpeed(null);
    setStatus('paused');
  }, [persist, status]);

  const resume = useCallback(() => {
    if (status !== 'paused') {
      return;
    }

    const resumedAt = Date.now();
    recordingStartedAtRef.current = resumedAt;
    // The bike may have moved while paused: do not join or count that gap.
    resumedSincePauseRef.current = true;
    rideSpeedSamplesRef.current = [];
    if (rideIdRef.current !== null) {
      persist(resumeRide(rideIdRef.current, resumedAt));
    }
    setStatus('recording');
  }, [persist, status]);

  const finish = useCallback((): RecordedRoute | null => {
    if (status === 'idle') {
      return null;
    }

    const route = buildRouteSnapshot();
    elapsedMillisecondsRef.current = route.durationSeconds * 1000;
    recordingStartedAtRef.current = null;
    // The ride stays in SQLite as "finished" until the user saves or discards it.
    persist(finishRide(route.id, route.distanceKm, elapsedMillisecondsRef.current));
    rideIdRef.current = null;

    setDurationSeconds(route.durationSeconds);
    setCompletedRoute(route);
    setError(null);
    setStatus('idle');
    return route;
  }, [buildRouteSnapshot, persist, status]);

  return {
    completedRoute,
    currentSpeedKmh,
    distanceKm,
    durationSeconds,
    error,
    finish,
    maxSpeedKmh,
    pause,
    points,
    resume,
    start,
    status,
    trackingMode,
  };
}

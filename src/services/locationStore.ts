import * as Location from 'expo-location';

export type LocationStatus = 'requesting' | 'ready' | 'denied' | 'error';

export interface LocationSnapshot {
  status: LocationStatus;
  location: Location.LocationObject | null;
  error: string | null;
}

export interface LocationStore {
  getSnapshot(): LocationSnapshot;
  subscribe(listener: () => void): () => void;
  /** Asks for permission and gets one position. Continuous GPS waits for requestUpdates. */
  start(): void;
  /**
   * Keeps the GPS watching while at least one caller holds a request.
   * Returns the function that releases it; with no requests left, the GPS stops.
   */
  requestUpdates(): () => void;
  /** Asks for permission and the position again, e.g. after the user allows it in Settings. */
  retry(): void;
  /** Stops the GPS. start() can be called again afterwards (React StrictMode remounts). */
  dispose(): void;
}

const WATCH_OPTIONS: Location.LocationOptions = {
  accuracy: Location.Accuracy.BestForNavigation,
  timeInterval: 3000,
  distanceInterval: 5,
};

const INITIAL_SNAPSHOT: LocationSnapshot = { status: 'requesting', location: null, error: null };

/**
 * One shared source of location for the whole app: a single permission request
 * and, at most, a single GPS watch, which runs only while someone needs it.
 */
export function createLocationStore(): LocationStore {
  let snapshot = INITIAL_SNAPSHOT;
  const listeners = new Set<() => void>();
  let started = false;
  let granted = false;
  let requests = 0;
  /** Bumped on retry/dispose so late answers from an older attempt are ignored. */
  let generation = 0;
  let subscription: Location.LocationSubscription | null = null;
  let isStartingWatch = false;

  const setSnapshot = (next: LocationSnapshot) => {
    snapshot = next;
    for (const listener of listeners) {
      listener();
    }
  };

  const reportError = (error: unknown, fallback: string) => {
    setSnapshot({
      ...snapshot,
      status: snapshot.location ? 'ready' : 'error',
      error: error instanceof Error ? error.message : fallback,
    });
  };

  const stopWatch = () => {
    subscription?.remove();
    subscription = null;
  };

  const syncWatch = () => {
    if (requests === 0) {
      stopWatch();
      return;
    }
    if (!granted || subscription !== null || isStartingWatch) {
      return;
    }

    const attempt = generation;
    isStartingWatch = true;
    Location.watchPositionAsync(
      WATCH_OPTIONS,
      (location) => {
        if (attempt === generation) {
          setSnapshot({ status: 'ready', location, error: null });
        }
      },
      (message) => {
        if (attempt === generation) {
          setSnapshot({ ...snapshot, status: snapshot.location ? 'ready' : 'error', error: message });
        }
      },
    )
      .then((newSubscription) => {
        isStartingWatch = false;
        if (attempt !== generation) {
          newSubscription.remove();
          return;
        }
        subscription = newSubscription;
        // Requests may have been released while the watch was starting.
        syncWatch();
      })
      .catch((error: unknown) => {
        isStartingWatch = false;
        if (attempt === generation) {
          reportError(error, 'No se pudo iniciar el seguimiento de ubicación.');
        }
      });
  };

  const initialize = async () => {
    const attempt = generation;
    granted = false;
    setSnapshot(INITIAL_SNAPSHOT);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (attempt !== generation) {
        return;
      }
      if (!permission.granted) {
        setSnapshot({ status: 'denied', location: null, error: null });
        return;
      }
      granted = true;
      // The watch can start while the first position is still on its way.
      syncWatch();

      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.BestForNavigation,
      });
      // A newer position from the watch wins over this first one.
      if (attempt === generation && snapshot.location === null) {
        setSnapshot({ status: 'ready', location, error: null });
      }
    } catch (error) {
      if (attempt === generation) {
        reportError(error, 'No se pudo obtener tu ubicación.');
      }
    }
  };

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    start() {
      if (started) {
        return;
      }
      started = true;
      void initialize();
    },
    requestUpdates() {
      requests += 1;
      syncWatch();
      let released = false;
      return () => {
        if (released) {
          return;
        }
        released = true;
        requests -= 1;
        syncWatch();
      };
    },
    retry() {
      generation += 1;
      stopWatch();
      isStartingWatch = false;
      started = true;
      void initialize();
    },
    dispose() {
      generation += 1;
      stopWatch();
      isStartingWatch = false;
      started = false;
      granted = false;
    },
  };
}

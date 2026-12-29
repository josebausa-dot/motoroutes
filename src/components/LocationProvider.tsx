import {
  createContext,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { createLocationStore, type LocationStore } from '../services/locationStore';

const LocationContext = createContext<LocationStore | null>(null);

/** The single source of location for every screen: one permission request, one GPS watch. */
export function LocationProvider({ children }: { children: ReactNode }) {
  const [store] = useState(createLocationStore);

  useEffect(() => {
    store.start();
    return () => store.dispose();
  }, [store]);

  return <LocationContext.Provider value={store}>{children}</LocationContext.Provider>;
}

function useLocationStore(): LocationStore {
  const store = useContext(LocationContext);
  if (store === null) {
    throw new Error('useLocation debe usarse dentro de <LocationProvider>.');
  }
  return store;
}

/** The latest known position and permission state. It does not keep the GPS on by itself. */
export function useLocation() {
  const store = useLocationStore();
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot);
  return { ...snapshot, retry: store.retry };
}

/** Keeps the GPS updating while `active` is true; it stops when no screen needs it. */
export function useLocationUpdates(active: boolean): void {
  const store = useLocationStore();
  useEffect(() => {
    if (!active) {
      return;
    }
    return store.requestUpdates();
  }, [active, store]);
}

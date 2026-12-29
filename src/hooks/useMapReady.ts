import { useCallback, useRef, useState } from 'react';

/**
 * Whether the native map exists and can take commands (move, frame). A command
 * sent before onMapReady, or to a map that is gone, can crash iOS (Sentry:
 * RCTMountingManager synchronouslyDispatchCommand). The map calls onMapReady when
 * it is ready and onMapGone when it unmounts; `ready` re-runs effects, `readyRef`
 * is for callbacks.
 */
export function useMapReady() {
  const [ready, setReady] = useState(false);
  const readyRef = useRef(false);
  const onMapReady = useCallback(() => {
    readyRef.current = true;
    setReady(true);
  }, []);
  const onMapGone = useCallback(() => {
    readyRef.current = false;
    setReady(false);
  }, []);
  return { ready, readyRef, onMapReady, onMapGone };
}

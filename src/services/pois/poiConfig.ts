import type { PoiSource } from '../poiService';
import { createGeoapifyProvider } from './geoapifyProvider';
import { createOverpassProvider } from './overpassProvider';
import type { PoiProvider } from './poiProvider';

/**
 * Which points-of-interest service the app uses, from environment variables
 * (like the routing service, see routing/routingConfig.ts):
 *
 * - EXPO_PUBLIC_POI_PROVIDER: "geoapify" (default when there is a key) or "overpass".
 * - EXPO_PUBLIC_GEOAPIFY_KEY: the Geoapify key. Without it, everything goes to Overpass.
 *
 * Put them in .env (git-ignored) for development and set them with
 * `eas env:create` for EAS builds. Never write a key in the code.
 *
 * EXPO_PUBLIC_ values are embedded in the app and anyone can read them;
 * Geoapify cannot restrict a key to an iOS app, so watch its usage in the
 * Geoapify dashboard. If the quota runs out, searches fall back to Overpass.
 */
export interface PoiConfig {
  provider: string | null;
  geoapifyKey: string | null;
}

function clean(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

/** Expo only inlines `process.env.EXPO_PUBLIC_*` written literally like this. */
export function readPoiConfig(): PoiConfig {
  return {
    provider: clean(process.env.EXPO_PUBLIC_POI_PROVIDER)?.toLowerCase() ?? null,
    geoapifyKey: clean(process.env.EXPO_PUBLIC_GEOAPIFY_KEY),
  };
}

/** The main provider; Overpass when Geoapify is not chosen or has no key. */
export function createPoiProvider(config: PoiConfig): PoiProvider {
  const wanted: PoiSource = config.provider === 'overpass' ? 'overpass' : 'geoapify';
  if (wanted === 'geoapify' && config.geoapifyKey) return createGeoapifyProvider(config.geoapifyKey);
  return createOverpassProvider();
}

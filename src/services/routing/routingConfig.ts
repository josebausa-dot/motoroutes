import { createOsrmProvider } from './osrmProvider';
import type { RoutingProvider, RoutingProviderId } from './routingProvider';

/**
 * Which routing service the app uses. It comes from environment variables so that
 * changing service does not touch the code:
 *
 * - EXPO_PUBLIC_ROUTING_PROVIDER: provider ID ("osrm" by default).
 * - EXPO_PUBLIC_ROUTING_API_KEY: the provider's API key, when it needs one.
 *
 * Put them in .env.local (git-ignored) for development and set them with
 * `eas env:set` for EAS builds. Never write a key in the code.
 *
 * EXPO_PUBLIC_ values are embedded in the app and anyone can read them, so the key
 * must be restricted in the provider's dashboard (app ID, quotas) or go through a proxy.
 */
export interface RoutingConfig {
  provider: string;
  apiKey: string | null;
}

const DEFAULT_PROVIDER: RoutingProviderId = 'osrm';

function clean(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

/** Reads the configuration. Expo only inlines `process.env.EXPO_PUBLIC_*` written literally like this. */
export function readRoutingConfig(): RoutingConfig {
  return {
    provider: clean(process.env.EXPO_PUBLIC_ROUTING_PROVIDER)?.toLowerCase() ?? DEFAULT_PROVIDER,
    apiKey: clean(process.env.EXPO_PUBLIC_ROUTING_API_KEY),
  };
}

/** A provider that cannot work: every route request explains why. */
function unavailableProvider(message: string): RoutingProvider {
  return {
    id: 'unavailable',
    attribution: '© Colaboradores de OpenStreetMap',
    calculateRoute: () => Promise.reject(new Error(message)),
  };
}

/**
 * Builds the configured provider. To add one (e.g. GraphHopper or Mapbox), write its
 * implementation of RoutingProvider, add its ID to RoutingProviderId and a case here
 * that passes it `config.apiKey`.
 */
export function createRoutingProvider(config: RoutingConfig): RoutingProvider {
  switch (config.provider) {
    case 'osrm':
      return createOsrmProvider();
    default:
      return unavailableProvider(
        `El servicio de rutas configurado («${config.provider}») no está disponible en esta versión.`,
      );
  }
}

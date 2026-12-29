/**
 * What MotoRoutes lets Sentry receive (P2.6): crash diagnostics only, never the
 * rider's IP address or position. Pure functions, used by beforeSend and
 * beforeBreadcrumb in src/services/sentry.ts.
 */

/** Keys whose values are (or reveal) a position. Their whole value is dropped. */
const LOCATION_KEYS = new Set([
  'latitude',
  'longitude',
  'lat',
  'lon',
  'lng',
  'coords',
  'coordinate',
  'coordinates',
  'routecoordinates',
  'waypoints',
  'points',
  'location',
  'position',
  'region',
  'altitude',
  'accuracy',
  'heading',
]);

const REDACTED = '[eliminado]';
/** "40.41678, -3.70379", "-3.7,40.4;-3.8,40.5"…: pairs of decimal numbers that look like coordinates. */
const COORDINATE_PAIR = /-?\d{1,3}\.\d{3,}\s*[,;\s]\s*-?\d{1,3}\.\d{3,}/g;

type JsonLike = string | number | boolean | null | undefined | JsonLike[] | { [key: string]: JsonLike };

/** Removes location keys and coordinate-looking text, at any depth. */
export function scrubLocation<T>(value: T): T {
  return scrubValue(value as JsonLike, 0) as T;
}

function scrubValue(value: JsonLike, depth: number): JsonLike {
  if (depth > 12) return REDACTED;
  if (typeof value === 'string') return value.replace(COORDINATE_PAIR, REDACTED);
  if (Array.isArray(value)) return value.map((item) => scrubValue(item, depth + 1));
  if (value && typeof value === 'object') {
    const result: { [key: string]: JsonLike } = {};
    for (const [key, item] of Object.entries(value)) {
      result[key] = LOCATION_KEYS.has(key.toLowerCase()) ? REDACTED : scrubValue(item, depth + 1);
    }
    return result;
  }
  return value;
}

/** Only scheme and host of a URL: routing and POI URLs carry coordinates in their path or query. */
export function hostOnly(url: string): string {
  const match = /^([a-z][a-z0-9+.-]*:\/\/[^/?#]+)/i.exec(url);
  return match ? `${match[1]}/[eliminado]` : REDACTED;
}

type Bag = Record<string, unknown>;

/** beforeSend: no IP (null also stops Sentry inferring it), no device name, no positions. */
export function scrubEvent<T extends object>(event: T): T {
  const scrubbed = scrubLocation(event);
  const fields = scrubbed as unknown as Bag;
  fields.user = { ip_address: null };
  const contexts = fields.contexts as Record<string, Bag | undefined> | undefined;
  if (contexts?.device) {
    delete contexts.device.name;
  }
  if (contexts?.geo) {
    delete contexts.geo;
  }
  const request = fields.request as Bag | undefined;
  if (request && typeof request.url === 'string') {
    request.url = hostOnly(request.url);
  }
  return scrubbed;
}

/**
 * beforeBreadcrumb: console messages are dropped (they may print positions);
 * network breadcrumbs keep only the host; everything else loses any coordinates.
 */
export function scrubBreadcrumb<T extends { category?: string }>(breadcrumb: T): T | null {
  if (breadcrumb.category === 'console') {
    return null;
  }
  const scrubbed = scrubLocation(breadcrumb);
  const data = (scrubbed as unknown as Bag).data as Bag | undefined;
  if (data && typeof data.url === 'string') {
    data.url = hostOnly(data.url);
  }
  return scrubbed;
}

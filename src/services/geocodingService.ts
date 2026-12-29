import * as Location from 'expo-location';
import type { Coordinate } from '../types/route';

/**
 * Address search with the system geocoder (Apple's on iOS) through expo-location.
 * The searched text is sent to that service; nothing else is.
 */

export interface PlaceResult {
  coordinate: Coordinate;
  /** Readable name for the list and the field, e.g. "Puerta del Sol, Madrid, España". */
  label: string;
}

/** Thrown when the search could not be made (no connection, too many requests…). */
export class GeocodingError extends Error {}

const MAX_RESULTS = 5;

function isCoordinate(value: unknown): value is Coordinate {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const { latitude, longitude } = value as Record<string, unknown>;
  return (
    typeof latitude === 'number' && Number.isFinite(latitude) && latitude >= -90 && latitude <= 90 &&
    typeof longitude === 'number' && Number.isFinite(longitude) && longitude >= -180 && longitude <= 180
  );
}

export function formatCoordinate(coordinate: Coordinate): string {
  return `${coordinate.latitude.toFixed(5)}, ${coordinate.longitude.toFixed(5)}`;
}

function textField(address: Record<string, unknown>, key: string): string | null {
  const value = address[key];
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

/** Builds a short name from a reverse-geocoded address, or null if it has nothing useful. */
export function describeAddress(address: unknown): string | null {
  if (typeof address !== 'object' || address === null) {
    return null;
  }
  const fields = address as Record<string, unknown>;
  const street = textField(fields, 'street');
  const number = textField(fields, 'streetNumber');
  const parts = [
    textField(fields, 'name'),
    street && number ? `${street} ${number}` : street,
    textField(fields, 'city') ?? textField(fields, 'subregion'),
    textField(fields, 'region'),
    textField(fields, 'country'),
  ].filter((part): part is string => part !== null);
  // "name" often repeats the street ("Calle Mayor 1"): keep each piece once.
  const unique = parts.filter((part, index) =>
    !parts.slice(0, index).some((previous) => previous.includes(part) || part.includes(previous)));
  if (unique.length > 0) {
    return unique.join(', ');
  }
  return textField(fields, 'formattedAddress');
}

/** A short name for a meeting point: the place (or street) and the town, e.g. "Gasolinera Repsol, Collado Villalba". */
export function describeShortAddress(address: unknown): string | null {
  if (typeof address !== 'object' || address === null) {
    return null;
  }
  const fields = address as Record<string, unknown>;
  const street = textField(fields, 'street');
  const number = textField(fields, 'streetNumber');
  const parts = [
    textField(fields, 'name') ?? (street && number ? `${street} ${number}` : street),
    textField(fields, 'city') ?? textField(fields, 'subregion') ?? textField(fields, 'region'),
  ].filter((part): part is string => part !== null);
  const unique = parts.filter((part, index) =>
    !parts.slice(0, index).some((previous) => previous.includes(part) || part.includes(previous)));
  const label = unique.join(', ');
  return label ? label.slice(0, 80) : null;
}

/**
 * The name of the place at a point (Apple's geocoder through iOS, which
 * receives that point), or null if there is none or the request fails.
 */
export async function placeNameAt(coordinate: Coordinate): Promise<string | null> {
  try {
    const addresses: unknown = await Location.reverseGeocodeAsync(coordinate);
    if (Array.isArray(addresses)) {
      for (const address of addresses) {
        const label = describeShortAddress(address);
        if (label) return label;
      }
    }
  } catch {
    // No name: the rider writes one.
  }
  return null;
}

async function labelFor(coordinate: Coordinate): Promise<string> {
  try {
    const addresses: unknown = await Location.reverseGeocodeAsync(coordinate);
    if (Array.isArray(addresses)) {
      for (const address of addresses) {
        const label = describeAddress(address);
        if (label) {
          return label;
        }
      }
    }
  } catch {
    // The coordinates are still a usable label.
  }
  return formatCoordinate(coordinate);
}

/**
 * Searches an address or place. Resolves to an empty list when nothing is found
 * and rejects with GeocodingError when the search itself fails. With several
 * results, each one gets a readable name so the rider can choose.
 */
export async function searchPlaces(query: string): Promise<PlaceResult[]> {
  const text = query.trim();
  if (!text) {
    return [];
  }

  let results: unknown;
  try {
    results = await Location.geocodeAsync(text);
  } catch (error) {
    throw new GeocodingError(
      'No se pudo buscar la dirección. Comprueba la conexión e inténtalo de nuevo.',
      { cause: error },
    );
  }
  if (!Array.isArray(results)) {
    return [];
  }

  const coordinates: Coordinate[] = [];
  for (const result of results) {
    if (!isCoordinate(result)) {
      continue;
    }
    const coordinate = { latitude: result.latitude, longitude: result.longitude };
    const key = formatCoordinate(coordinate);
    if (!coordinates.some((known) => formatCoordinate(known) === key)) {
      coordinates.push(coordinate);
    }
    if (coordinates.length === MAX_RESULTS) {
      break;
    }
  }

  if (coordinates.length === 1) {
    // One match: no list to show, so the searched text is a good enough name.
    return [{ coordinate: coordinates[0], label: text }];
  }
  // One request at a time: Apple limits how many geocoding requests an app makes.
  const places: PlaceResult[] = [];
  for (const coordinate of coordinates) {
    places.push({ coordinate, label: await labelFor(coordinate) });
  }
  return places;
}

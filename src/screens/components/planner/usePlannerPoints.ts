import { useMemo, useRef, useState } from 'react';
import type { LocationObject } from 'expo-location';
import type MapView from 'react-native-maps';
import type { LongPressEvent, MapPressEvent } from 'react-native-maps';
import {
  formatCoordinate,
  GeocodingError,
  searchPlaces,
  type PlaceResult,
} from '../../../services/geocodingService';
import type { Coordinate } from '../../../types/route';
import { CURRENT_LOCATION_LABEL, parseCoordinate, type PointField } from './plannerShared';

export interface PlaceChoices {
  field: PointField;
  query: string;
  places: PlaceResult[];
}

/**
 * Origin, destination and waypoints of the plan: typed coordinates, address
 * search (P1.7), taps on the map and long presses for waypoints.
 */
export function usePlannerPoints(
  location: LocationObject | null,
  clearMessage: () => void,
  /** Several places match: the screen lets the rider choose (PlaceChoices). */
  showChoices: (choices: PlaceChoices) => void,
) {
  const [waypoints, setWaypoints] = useState<Coordinate[]>([]);
  const [origin, setOrigin] = useState<Coordinate | null>(null);
  const [destination, setDestination] = useState<Coordinate | null>(null);
  const [originText, setOriginText] = useState(CURRENT_LOCATION_LABEL);
  const [destinationText, setDestinationText] = useState('');
  const [coordinateError, setCoordinateError] = useState<string | null>(null);
  const [searchingField, setSearchingField] = useState<PointField | null>(null);
  const [selecting, setSelecting] = useState<PointField>('destination');
  /** Bumped whenever a search becomes outdated, so its late answer is ignored. */
  const searchIdRef = useRef(0);
  const mapRef = useRef<MapView | null>(null);

  const originPoint = useMemo(() => origin ?? (originText.trim() === CURRENT_LOCATION_LABEL && location ? {
    latitude: location.coords.latitude,
    longitude: location.coords.longitude,
  } : null), [origin, originText, location]);
  const destinationPending = !destination && !!destinationText.trim();
  const routePoints = useMemo(() => originPoint && !destinationPending
    ? [originPoint, ...waypoints, ...(destination ? [destination] : [])]
    : [], [originPoint, waypoints, destination, destinationPending]);

  const cancelSearch = () => {
    searchIdRef.current += 1;
    setSearchingField(null);
  };

  const setPoint = (field: PointField, coordinate: Coordinate | null, label: string) => {
    if (field === 'origin') {
      setOrigin(coordinate);
      setOriginText(label);
    } else {
      setDestination(coordinate);
      setDestinationText(label);
    }
  };

  /** Puts a found or typed point on the map and moves the map to it. */
  const placePoint = (field: PointField, coordinate: Coordinate, label: string) => {
    setPoint(field, coordinate, label);
    if (field === 'origin') setSelecting('destination');
    setCoordinateError(null);
    clearMessage();
    mapRef.current?.animateToRegion({ ...coordinate, latitudeDelta: 0.05, longitudeDelta: 0.05 }, 600);
  };

  const searchAddress = async (field: PointField, query: string) => {
    const searchId = searchIdRef.current + 1;
    searchIdRef.current = searchId;
    setSearchingField(field);
    setCoordinateError(null);
    try {
      const places = await searchPlaces(query);
      if (searchId !== searchIdRef.current) return;
      if (places.length === 0) {
        setCoordinateError(
          `No se encontró «${query.trim()}». Prueba a añadir la ciudad o el país, ` +
            'escribe latitud, longitud o toca el punto en el mapa.',
        );
      } else if (places.length === 1) {
        placePoint(field, places[0].coordinate, places[0].label);
      } else {
        showChoices({ field, query: query.trim(), places });
      }
    } catch (searchError) {
      if (searchId !== searchIdRef.current) return;
      setCoordinateError(
        searchError instanceof GeocodingError ? searchError.message : 'No se pudo buscar la dirección.',
      );
    } finally {
      if (searchId === searchIdRef.current) setSearchingField(null);
    }
  };

  const handleMapPress = (event: MapPressEvent) => {
    if (event.nativeEvent.action === 'marker-press') {
      return;
    }
    cancelSearch();
    clearMessage();
    const { coordinate } = event.nativeEvent;
    setPoint(selecting, coordinate, formatCoordinate(coordinate));
    if (selecting === 'origin') setSelecting('destination');
    setCoordinateError(null);
  };

  /** Intro or Buscar on the keyboard: coordinates are placed as before, any other text is searched. */
  const submitField = (field: PointField) => {
    const text = field === 'origin' ? originText : destinationText;
    cancelSearch();
    if ((field === 'origin' && text.trim() === CURRENT_LOCATION_LABEL) ||
        (field === 'destination' && !text.trim())) {
      if (field === 'origin') setOrigin(null);
      else setDestination(null);
      setCoordinateError(null);
      return;
    }
    const coordinate = parseCoordinate(text);
    if (!coordinate) {
      void searchAddress(field, text);
      return;
    }
    if (field === 'origin') setOrigin(coordinate);
    else setDestination(coordinate);
    setCoordinateError(null);
  };

  const changeText = (field: PointField, text: string) => {
    cancelSearch();
    setPoint(field, null, text);
    setCoordinateError(null);
  };

  const setOriginToGps = () => {
    cancelSearch();
    setPoint('origin', null, CURRENT_LOCATION_LABEL);
    setCoordinateError(null);
    setSelecting('destination');
  };

  const handleMapLongPress = (event: LongPressEvent) => {
    clearMessage();
    setWaypoints((current) => [...current, event.nativeEvent.coordinate]);
  };

  const reset = () => {
    cancelSearch();
    setWaypoints([]);
    setOriginToGps();
    setPoint('destination', null, '');
  };

  return {
    mapRef,
    waypoints,
    destination,
    originText,
    destinationText,
    originPoint,
    destinationPending,
    routePoints,
    hasPlan: waypoints.length > 0 || destination !== null || destinationPending,
    selecting,
    setSelecting,
    coordinateError,
    searchingField,
    placePoint,
    changeText,
    submitField,
    setOriginToGps,
    handleMapPress,
    handleMapLongPress,
    undoWaypoint: () => setWaypoints((current) => current.slice(0, -1)),
    reset,
  };
}

import { useEffect, useMemo, useState } from 'react';
import type { CompositeScreenProps } from '@react-navigation/native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { Region } from 'react-native-maps';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { HudHeader } from '../components/hud/HudHeader';
import { HudPanel } from '../components/hud/HudPanel';
import { useLocation } from '../components/LocationProvider';
import { hasGeoapifyPois } from '../components/PoiAttribution';
import { setActivePlannedRoute } from '../hooks/useActivePlannedRoute';
import { usePlannedRoute } from '../hooks/usePlannedRoute';
import { poiZoneKey, useNearbyPois } from '../hooks/useNearbyPois';
import { useRoutePois } from '../hooks/useRoutePois';
import type { PlannerStackParamList, RootTabParamList } from '../navigation/types';
import { poiServiceNames } from '../services/poiSearch';
import type { Poi, PoiType } from '../services/poiService';
import { getRoutePois } from '../services/routePoiStorage';
import { routeGeometryKey } from '../utils/routeGeometry';
import type { Coordinate, RouteStyle } from '../types/route';
import { SavePlanModal } from './components/planner/PlannerDialogs';
import { PlannerFields } from './components/planner/PlannerFields';
import { PlannerMap } from './components/planner/PlannerMap';
import { PlannerMapButtons } from './components/planner/PlannerMapButtons';
import { PoiButtons, RouteStyleSwitch } from './components/planner/PlannerOptions';
import { PlannerRouteLine } from './components/planner/PlannerRouteLine';
import { MAP_INSET, poiButtonsFitInColumn, SCREEN_MARGIN } from './components/planner/plannerLayout';
import { nearbyEntries, poiListTitle, routeEntries } from './components/planner/poiListEntries';
import { useRouteFraming } from './components/planner/useRouteFraming';
import { useMapReady } from '../hooks/useMapReady';
import { logPlanner, useRouteLineFolding } from './components/planner/useRouteLineFolding';
import { PlannerMessages, RouteSummary } from './components/planner/PlannerStatus';
import { MapCredits } from './components/planner/MapCredits';
import { PoiListSheet } from './components/planner/PoiListSheet';
import { CURRENT_LOCATION_LABEL, poiCountSummary, routeStyles } from './components/planner/plannerShared';
import { usePlannerPoints } from './components/planner/usePlannerPoints';
import { buildPlannedRoute, useSavePlan } from './components/planner/useSavedPlans';
import { useAndroidCompactLayout, useCompactLayout } from '../hooks/useCompactLayout';
import { colors } from '../shared/theme';

type PlannerScreenProps = CompositeScreenProps<
  NativeStackScreenProps<PlannerStackParamList, 'PlannerHome'>,
  BottomTabScreenProps<RootTabParamList>
>;

/**
 * Planificar (Figma "Planificar · Ruta calculada", "· Origen y destino" and
 * "· Gasolineras visibles"), in a column: the module header, the route card
 * (origin and destination, folded with a route, and the route profile), the map
 * in a HUD panel with its buttons, and the route panel with INICIAR EN SALIDA.
 * Opening the fields with a route is "Editar ruta": the "‹" folds them again.
 */
export default function PlannerScreen({ navigation, route: screenRoute }: PlannerScreenProps) {
  const insets = useSafeAreaInsets();
  const { location, status: locationStatus, error: locationError, retry: retryLocation } = useLocation();
  const [message, setMessage] = useState<string | null>(null);
  const points = usePlannerPoints(
    location,
    () => setMessage(null),
    (choices) => navigation.navigate('PlaceChoices', choices),
  );
  const [routeStyle, setRouteStyle] = useState<RouteStyle>('curvy');
  const [visiblePois, setVisiblePois] = useState<PoiType[]>([]);
  const [mapCenter, setMapCenter] = useState<Coordinate | null>(null);
  const { route, error, isLoading, retry } = usePlannedRoute(points.routePoints, routeStyle);
  // With a route, the POI buttons search along it; without one, around the map as before.
  const routeCoordinates = route?.routeCoordinates ?? null;
  const nearbyPois = useNearbyPois(routeCoordinates ? null : mapCenter ?? location?.coords ?? null, visiblePois);
  const routePois = useRoutePois(routeCoordinates, visiblePois);
  const poiCategories = routeCoordinates ? routePois : nearbyPois;
  const pois = [...poiCategories.passes.pois, ...poiCategories.viewpoints.pois, ...poiCategories.fuel.pois];
  // Who receives the map centre or the route: the services for these categories, and Overpass if it stood in.
  const poiServices = [...new Set([
    ...poiServiceNames(visiblePois),
    ...(pois.some((poi) => poi.source === 'overpass') ? ['Overpass'] : []),
  ])];
  const poiSummary = poiCountSummary(pois, !!routeCoordinates);
  // The list starts closed; it is built only while open.
  const [listOpen, setListOpen] = useState(false);
  const poiEntries = listOpen
    ? routeCoordinates ? routeEntries(routePois) : nearbyEntries(pois, mapCenter ?? location?.coords ?? null)
    : [];
  // iPhone SE and the like: a smaller header and figures, so the map keeps its room.
  const compact = useCompactLayout();
  // Narrow or large-font Android: tighter fields and gaps, so the map keeps its room.
  const dense = useAndroidCompactLayout();
  const routeKey = useMemo(() => routeCoordinates ? routeGeometryKey(routeCoordinates) : null, [routeCoordinates]);
  // What the rider chose (not where the GPS puts "Mi ubicación"): a route caused by a change
  // here folds origin and destination into one line; one caused by the GPS does not.
  const usesGpsOrigin = points.originText.trim() === CURRENT_LOCATION_LABEL;
  const planKey = JSON.stringify([
    usesGpsOrigin ? 'gps' : points.originPoint,
    points.waypoints,
    points.destination,
    routeStyle,
  ]);
  const routeLine = useRouteLineFolding(routeKey, isLoading, planKey);
  const folded = routeLine.folded;
  // Real height of the map panel, for the framing and the POI buttons (column or row).
  const [mapHeight, setMapHeight] = useState(0);
  const measureMap = (event: LayoutChangeEvent) => {
    const height = Math.round(event.nativeEvent.layout.height);
    setMapHeight((current) => (current === height ? current : height));
  };
  const mapReady = useMapReady();
  const frameRoute = useRouteFraming(points.mapRef, routeCoordinates, routeKey, mapHeight, mapReady.ready);
  // The POI buttons: always without a route; with one, while the line is folded (editing hides them).
  const showsPoiButtons = !routeLine.hasRoute || folded;
  const poiButtonsInColumn = mapHeight === 0 || poiButtonsFitInColumn(mapHeight, !!route);
  const editing = routeLine.hasRoute && routeLine.editing;
  const savePlan = useSavePlan({
    route,
    routePoints: points.routePoints,
    routeStyle,
    onSaved: () => setMessage('Ruta planificada guardada.'),
  });

  // PlaceChoices returns the place the rider chose; place it once and clear the param.
  const pickedPlace = screenRoute.params?.pickedPlace;
  useEffect(() => {
    if (!pickedPlace) return;
    points.placePoint(pickedPlace.field, pickedPlace.place.coordinate, pickedPlace.place.label);
    navigation.setParams({ pickedPlace: undefined });
    // Runs only when a new place arrives; placePoint changes on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickedPlace, navigation]);

  const handleRegionChangeComplete = (region: Region) => {
    const center = { latitude: region.latitude, longitude: region.longitude };
    setMapCenter((current) => {
      const previous = current ?? location?.coords;
      return previous && poiZoneKey(previous) === poiZoneKey(center) ? current : center;
    });
  };

  const togglePoi = (type: PoiType) => {
    if (!visiblePois.includes(type)) poiCategories[type].retry();
    setVisiblePois((current) => current.includes(type) ? current.filter((value) => value !== type) : [...current, type]);
  };

  const showOnMap = (poi: Poi) => {
    points.mapRef.current?.animateToRegion({ ...poi.coordinate, latitudeDelta: 0.02, longitudeDelta: 0.02 }, 600);
  };

  const handleStart = () => {
    if (!route) return;
    // Salida shows the next petrol station without network: fetch (or reuse) them now.
    getRoutePois(route.routeCoordinates, 'fuel').catch(() => undefined);
    // Salida follows it from the shared store; only the tab switch goes through navigation.
    setActivePlannedRoute(buildPlannedRoute('Ruta planificada', route, points.routePoints, routeStyle));
    navigation.navigate('Salida', { screen: 'TrackerHome' });
  };

  const handleClear = () => {
    setActivePlannedRoute(null);
    points.reset();
    setMessage(null);
  };

  const hint = points.selecting === 'origin'
    ? 'Toca el mapa para elegir el origen.'
    : 'Toca el mapa para el destino; mantén pulsado para un punto de paso.';

  return (
    <View testID="planner-screen" style={[styles.screen, { paddingTop: insets.top + (compact ? 4 : 8) }]}>
      <View style={[styles.column, dense && styles.columnCompact]}>
        <HudHeader
          title={editing ? 'Editar ruta' : 'Planificar'}
          code="02"
          section={editing ? 'NAVEGACIÓN / ORIGEN Y DESTINO' : 'NAVEGACIÓN / RUTA'}
          compact={compact}
          onBack={editing ? routeLine.fold : undefined}
          backLabel="Recoger origen y destino"
        />
        <HudPanel testID="planner-top" style={[styles.routeCard, dense && styles.routeCardCompact]}>
          {folded ? (
            <PlannerRouteLine originText={points.originText} destinationText={points.destinationText} onEdit={routeLine.unfold} />
          ) : (
            <PlannerFields
              compact={dense}
              originText={points.originText}
              destinationText={points.destinationText}
              selecting={points.selecting}
              searchingField={points.searchingField}
              canUseGps={!!location}
              onFocus={(field) => {
                logPlanner(`foco en el campo ${field === 'origin' ? 'Origen' : 'Destino'}`);
                points.setSelecting(field);
              }}
              onChangeText={points.changeText}
              onSubmit={points.submitField}
              onUseGps={points.setOriginToGps}
            />
          )}
          <RouteStyleSwitch routeStyle={routeStyle} onRouteStyle={setRouteStyle} />
        </HudPanel>
        <PlannerMessages
          coordinateError={points.coordinateError}
          alongRoute={!!routeCoordinates}
          poiCategories={poiCategories}
          isLoading={isLoading}
          needsConfirmation={points.hasPlan && (!points.originPoint || points.destinationPending)}
          routeError={error}
          onRetryRoute={retry}
          routeNotice={route?.notice}
          message={message}
        />
        <HudPanel testID="planner-map-panel" clipContent style={styles.mapPanel}>
          <View testID="planner-map-area" style={StyleSheet.absoluteFill} onLayout={measureMap}>
            <PlannerMap
              mapRef={points.mapRef}
              location={location}
              locationStatus={locationStatus}
              locationError={locationError}
              onRetryLocation={retryLocation}
              origin={points.originPoint}
              destination={points.destination}
              waypoints={points.waypoints}
              pois={pois}
              routeCoordinates={routeCoordinates}
              onPress={points.handleMapPress}
              onLongPress={points.handleMapLongPress}
              onRegionChangeComplete={handleRegionChangeComplete}
              onMapReady={mapReady.onMapReady}
              onMapGone={mapReady.onMapGone}
            />
          </View>
          {showsPoiButtons ? (
            <View pointerEvents="box-none" testID="poi-buttons" style={styles.poiButtons}>
              <PoiButtons
                visiblePois={visiblePois}
                alongRoute={!!routeCoordinates}
                poiCategories={poiCategories}
                onTogglePoi={togglePoi}
                onFitRoute={route ? frameRoute : undefined}
                horizontal={!poiButtonsInColumn}
              />
            </View>
          ) : null}
          <View pointerEvents="box-none" style={styles.mapBottom}>
            <View pointerEvents="box-none" style={styles.credits}>
              {location && (route || pois.length > 0) ? (
                <MapCredits route={!!route} geoapify={hasGeoapifyPois(pois)} poiServices={poiServices} />
              ) : null}
            </View>
            {folded ? null : (
              <PlannerMapButtons
                onOpenList={() => navigation.navigate('SavedPlans')}
                canUndo={points.waypoints.length > 0}
                onUndoWaypoint={points.undoWaypoint}
                onClear={handleClear}
              />
            )}
          </View>
        </HudPanel>
        <View testID="planner-bottom">
          <RouteSummary
            route={route}
            routeStyleLabel={routeStyles.find((item) => item.value === routeStyle)?.label ?? ''}
            waypointCount={points.waypoints.length}
            hint={hint}
            poiSummary={poiSummary}
            onOpenPoiList={() => setListOpen(true)}
            compact={compact}
            dense={dense}
            onSave={savePlan.open}
            onStart={handleStart}
          />
        </View>
      </View>
      <SavePlanModal
        visible={savePlan.visible}
        name={savePlan.name}
        onChangeName={savePlan.setName}
        error={savePlan.error}
        busy={savePlan.busy}
        onSave={() => void savePlan.save()}
        onClose={savePlan.close}
      />
      <PoiListSheet
        visible={listOpen}
        title={poiListTitle(pois, !!routeCoordinates)}
        entries={poiEntries}
        onClose={() => setListOpen(false)}
        onSelect={showOnMap}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  column: { flex: 1, gap: 12, paddingHorizontal: SCREEN_MARGIN, paddingBottom: 12 },
  columnCompact: { gap: 8, paddingBottom: 8 },
  routeCard: { gap: 10, paddingHorizontal: 14, paddingVertical: 10 },
  routeCardCompact: { gap: 6, paddingVertical: 4 },
  // The map takes what the rest leaves.
  mapPanel: { flex: 1, minHeight: 120 },
  poiButtons: { position: 'absolute', top: MAP_INSET, right: MAP_INSET },
  mapBottom: {
    position: 'absolute',
    left: MAP_INSET,
    right: MAP_INSET,
    bottom: MAP_INSET,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 12,
  },
  credits: { flexShrink: 1 },
});

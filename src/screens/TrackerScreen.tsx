import { useEffect, useState } from 'react';
import { useIsFocused } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { CompositeScreenProps } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  ActivityIndicator,
  Alert,
  Platform,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { HudHeader } from '../components/hud/HudHeader';
import { HudPanel } from '../components/hud/HudPanel';
import { useLocation } from '../components/LocationProvider';
import { useCompactLayout } from '../hooks/useCompactLayout';
import { useLeanAngle, useLeanSetting } from '../hooks/useLeanAngle';
import { useRouteTracker } from '../hooks/useRouteTracker';
import { requestWelcomeReplay } from '../hooks/welcomeReplay';
import { setActivePlannedRoute, useActivePlannedRoute } from '../hooks/useActivePlannedRoute';
import { useRoadHazards } from '../hooks/useRoadHazards';
import type { RootTabParamList, SalidaStackParamList } from '../navigation/types';
import type { RoadHazardType } from '../types/roadHazard';
import { HazardBanner, ReportHazardModal } from './components/RoadHazardUI';
import { FuelAheadLine, STOPPED_SPEED_KMH } from './components/tracker/FuelAheadLine';
import { GroupAlertBanner, GroupMarkers } from './components/tracker/GroupRideLiveUI';
import { RegroupMarker } from '../components/RegroupMarker';
import { GroupDriveCard, groupListRows, useGroupAlertFlash } from './components/tracker/GroupDriveCard';
import { SIMULATED_ME } from '../services/groupRides/live/groupSimulation';
import { GroupRideSheet } from './components/tracker/GroupRideSheet';
import { useGroupRideLive } from './components/tracker/useGroupRideLive';
import { DriveStatusLine, DriveTelemetryPanel } from './components/tracker/DriveModeUI';
import { LeanTelemetryPanel } from './components/tracker/LeanTelemetryPanel';
import { RideControlsModal } from './components/tracker/RideControlsModal';
import { RideButtons, TelemetryPanel } from './components/tracker/TelemetryPanel';
import {
  BLOCK_GAP,
  DRIVE_BUTTON_HEIGHT,
  DRIVE_GAP,
  DRIVE_TOP_PADDING,
  MAP_BUTTON_SIZE,
  SCREEN_MARGIN,
  speedometerSizeFor,
} from './components/tracker/trackerLayout';
import { controlsTitleFor, statusMessageFor } from './components/tracker/trackerMessages';
import { TrackerMap } from './components/tracker/TrackerMap';
import { TrackerOverlay } from './components/tracker/TrackerOverlay';
import { TrackerTopBar, type RideStatusPill } from './components/tracker/TrackerTopBar';
import { useRideSaveFlow } from './components/tracker/useRideSaveFlow';
import { useJustSavedRide } from './components/tracker/useJustSavedRide';
import { useStartRide } from './components/tracker/useStartRide';
import { useFuelAhead } from './components/tracker/useFuelAhead';
import { useTrackerLiveLocation } from './components/tracker/useTrackerLiveLocation';
import { useTrackerMap } from './components/tracker/useTrackerMap';
import { useTrackerMotorcycles } from './components/tracker/useTrackerMotorcycles';
import { colors } from '../shared/theme';

type TrackerScreenProps = CompositeScreenProps<
  NativeStackScreenProps<SalidaStackParamList, 'TrackerHome'>,
  BottomTabScreenProps<RootTabParamList>
>;

/** Driving mode: the map runs edge to edge and keeps only its two lower cut corners. */
const DRIVE_MAP_CORNERS = ['bl', 'br'] as const;

/** Space inside the map panel around its labels and buttons. */
const MAP_INSET = 12;

/** Header text after "MR // 01": what Salida is doing. */
function cockpitSection(status: 'idle' | 'recording' | 'paused', hasLocation: boolean): string {
  if (status === 'recording') return 'COCKPIT / GRABACIÓN';
  if (status === 'paused') return 'COCKPIT / PAUSA';
  return hasLocation ? 'COCKPIT / LISTO' : 'COCKPIT / SIN GPS';
}

/**
 * Salida (Figma "Salida · Grabando" and "Salida · Lista"): in a column, the
 * module header, the map in a HUD panel, the telemetry and the ride buttons.
 */
export default function TrackerScreen({ navigation, route }: TrackerScreenProps) {
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const compact = useCompactLayout();
  const speedometerSize = speedometerSizeFor(windowWidth, compact);
  const { error: locationError, location, retry, status: locationStatus } = useLocation();
  const routeTracker = useRouteTracker(location);
  const leanSetting = useLeanSetting();
  const lean = useLeanAngle(routeTracker.status === 'recording', leanSetting.enabled);
  const isFocused = useIsFocused();
  useTrackerLiveLocation(isFocused || routeTracker.status === 'recording');
  const hazardLocation = locationError ? null : location?.coords ?? null;
  const roadHazards = useRoadHazards(hazardLocation, isFocused);
  const garage = useTrackerMotorcycles();
  const plannedRoute = useActivePlannedRoute() ?? undefined;
  const group = useGroupRideLive(routeTracker.status, location, plannedRoute);
  const fuelAhead = useFuelAhead(plannedRoute?.routeCoordinates ?? null, routeTracker.status !== 'idle', location);
  const saveFlow = useRideSaveFlow((rideId) => navigation.navigate('SaveRide', { rideId }));
  const { selectedRoute, notice, clearShownRide } = useJustSavedRide({
    navigation,
    savedRideId: route.params?.savedRideId,
    odometerFailed: route.params?.odometerFailed,
    plannedRoute,
    acknowledgeSaved: saveFlow.acknowledgeSaved,
  });
  // The map's size and what covers its bottom in a group ride (the group card
  // and what is stacked over it), so the rider and the route are never under it.
  const [mapSize, setMapSize] = useState({ width: 0, height: 0 });
  const [groupCover, setGroupCover] = useState(0);
  const coveredBottom = group.sharing && groupCover > 0 ? groupCover + MAP_INSET : 0;
  const map = useTrackerMap({
    location,
    selectedRoute,
    plannedRoute,
    status: routeTracker.status,
    // Keep fitted routes clear of the status label at the top of the map panel.
    insets: { top: MAP_INSET + MAP_BUTTON_SIZE, bottom: MAP_INSET },
    coveredBottom,
    mapWidth: mapSize.width,
  });
  const groupAlert = useGroupAlertFlash(group.alerts);
  const regroup = group.regroup;
  const [isReportModalVisible, setIsReportModalVisible] = useState(false);
  const [isControlsModalVisible, setIsControlsModalVisible] = useState(false);
  const [isGroupSheetVisible, setIsGroupSheetVisible] = useState(false);
  const [reportConfirmation, setReportConfirmation] = useState(0);

  useEffect(() => {
    if (!reportConfirmation) return;
    const timer = setTimeout(() => setReportConfirmation(0), 3000);
    return () => clearTimeout(timer);
  }, [reportConfirmation]);

  const beginRecording = (background: boolean) => {
    clearShownRide();
    const motorcycleId = garage.selectedMotorcycle?.id ?? null;
    routeTracker.start({ background, motorcycleId });
  };
  const handleStartRoute = useStartRide({
    unsavedRide: saveFlow.routeToSave,
    openSaveModal: saveFlow.openSavePending,
    discardUnsavedRide: saveFlow.discardRideToSave,
    beginRecording,
  });

  // Coming from "EMPEZAR SALIDA EN GRUPO": start recording as with Iniciar (once there is GPS).
  const groupRideId = route.params?.groupRideId;
  useEffect(() => {
    if (!groupRideId || !location) return;
    navigation.setParams({ groupRideId: undefined });
    if (routeTracker.status === 'idle') handleStartRoute();
    // Runs when a group ride arrives; handleStartRoute changes on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupRideId, !!location]);

  const showGroupOnMap = () => {
    const points = group.companions.map((companion) => companion.coordinate);
    if (group.meCoordinate) points.push(group.meCoordinate);
    if (points.length > 1) {
      map.mapRef.current?.fitToCoordinates(points, {
        edgePadding: { top: MAP_INSET + MAP_BUTTON_SIZE + 40, right: MAP_BUTTON_SIZE + 40, bottom: coveredBottom + 40, left: 40 },
        animated: true,
      });
    }
  };
  const leaveGroup = () => (group.simulating ? group.leave() : Alert.alert(
    '¿Salir del grupo?',
    'Dejarás de compartir tu ubicación y de ver a los demás. Tu salida se sigue grabando.',
    [{ text: 'Seguir en el grupo', style: 'cancel' }, { text: 'Salir del grupo', style: 'destructive', onPress: group.leave }],
  ));

  const handleFinishRoute = () => {
    const finishedRoute = routeTracker.finish();
    if (finishedRoute) saveFlow.showRideToSave(finishedRoute, plannedRoute ?? null);
  };

  const handleReportHazard = async (type: RoadHazardType) => {
    if (await roadHazards.report(type)) {
      setIsReportModalVisible(false);
      setReportConfirmation((count) => count + 1);
    }
  };

  const showRecordedPoints = !plannedRoute ||
    routeTracker.status !== 'idle' ||
    (!!routeTracker.completedRoute && saveFlow.completedGuide === plannedRoute);
  const ridePoints = selectedRoute?.points ?? (showRecordedPoints ? routeTracker.points : []);
  const displayedDistance = selectedRoute?.distanceKm ?? (showRecordedPoints ? routeTracker.distanceKm : 0);
  const displayedDuration = selectedRoute?.durationSeconds ?? (showRecordedPoints ? routeTracker.durationSeconds : 0);
  const averageSpeed = displayedDuration > 0 ? displayedDistance / (displayedDuration / 3600) : null;
  const activeHazard = roadHazards.alert;
  const errors = [
    locationError, routeTracker.error, notice, roadHazards.error, garage.motorcycleError,
  ];
  // Driving mode (recording): a thin status line, the map edge to edge and compact telemetry.
  const driving = routeTracker.status === 'recording';
  const statusPill: RideStatusPill | null = driving
    ? null
    : routeTracker.status === 'paused' ? 'paused' : location ? 'ready' : null;
  const canRetryLocation = !!locationError || (!location && locationStatus !== 'requesting');
  const statusMessage = statusMessageFor(errors, !!location, locationStatus);

  return (
    <View style={[styles.screen, { paddingTop: insets.top + (driving ? DRIVE_TOP_PADDING : compact ? 4 : 8) }]}>
      <StatusBar style="light" />
      <View style={[styles.column, driving && styles.driveColumn]}>
        {driving ? (
          <DriveStatusLine durationSeconds={displayedDuration} groupRiders={group.sharing ? group.riders : null} />
        ) : (
        // Figma "Salida en grupo": the same cockpit, titled EN GRUPO while the position is shared.
        <HudHeader
          title={group.sharing ? 'EN GRUPO' : 'SALIDA'}
          code="01"
          section={group.sharing
            ? `COCKPIT / ${group.riders === 1 ? '1 MOTO' : `${group.riders} MOTOS`}`
            : cockpitSection(routeTracker.status, !!location)}
          compact={compact}
        />
        )}
        <HudPanel
          testID="salida-map-panel"
          clipContent
          fill={colors.panel}
          corners={driving ? DRIVE_MAP_CORNERS : undefined}
          style={[styles.mapPanel, driving && styles.driveMap]}
          onLayout={(event) => {
            const { width, height } = event.nativeEvent.layout;
            setMapSize((size) => (size.width === width && size.height === height ? size : { width, height }));
          }}
        >
          {location ? (
            <TrackerMap
              mapRef={map.mapRef}
              location={location}
              hazards={roadHazards.hazards}
              plannedRoute={plannedRoute}
              ridePoints={ridePoints}
              // With the group card the camera centres above it (useTrackerMap), not on the native follow.
              followsUser={Platform.OS === 'ios' && coveredBottom === 0 && selectedRoute === null && (!plannedRoute || routeTracker.status !== 'idle')}
              onReady={map.onMapReady}
              onGone={map.onMapGone}
              onResize={map.fitDisplayedRoute}
            >
              {group.sharing ? <GroupMarkers companions={group.companions} /> : null}
              {group.sharing && regroup.regroup ? <RegroupMarker coordinate={regroup.regroup.coordinate} /> : null}
            </TrackerMap>
          ) : locationStatus === 'requesting' ? (
            <View style={styles.mapLoading}>
              <ActivityIndicator size="large" color={colors.primary} />
            </View>
          ) : null}
          <View pointerEvents="box-none" style={styles.topControls}>
            <TrackerTopBar
              pill={statusPill}
              // Riding, the status line above already says EN GRUPO · N MOTOS.
              groupRiders={group.sharing && !driving ? group.riders : null}
              hasLocation={!!location}
              onOpenControls={() => setIsControlsModalVisible(true)}
              onCenterMap={map.centerOnUser}
              onReportHazard={() => setIsReportModalVisible(true)}
            />
          </View>
          {activeHazard || groupAlert ? (
            <View style={[styles.hazardOverlay, driving && styles.driveHazardOverlay]}>
              {groupAlert ? <GroupAlertBanner alert={groupAlert} /> : null}
              {activeHazard ? (
                <HazardBanner
                  hazard={activeHazard.hazard}
                  distance={activeHazard.distance}
                  busy={roadHazards.busy}
                  onConfirm={() => roadHazards.confirm(activeHazard.hazard.id)}
                  onRemove={() => void roadHazards.remove(activeHazard.hazard.id)}
                />
              ) : null}
            </View>
          ) : null}
          <View
            pointerEvents="box-none"
            style={styles.bottomOverlay}
            // Everything stacked at the bottom of the map (route, fuel and the group card).
            onLayout={(event) => setGroupCover(Math.round(event.nativeEvent.layout.height))}
          >
            <TrackerOverlay
              statusMessage={statusMessage}
              canRetryLocation={canRetryLocation}
              onRetryLocation={retry}
              onOpenControls={() => setIsControlsModalVisible(true)}
              pendingRide={routeTracker.status === 'idle' ? saveFlow.routeToSave : null}
              onSavePendingRide={saveFlow.openSavePending}
              showReportConfirmation={reportConfirmation > 0}
              hasPlannedRoute={!!plannedRoute}
              onRemovePlannedRoute={() => {
                clearShownRide();
                setActivePlannedRoute(null);
              }}
            />
            {fuelAhead ? <FuelAheadLine fuel={fuelAhead} speedKmh={routeTracker.currentSpeedKmh} /> : null}
            {group.sharing ? (
              <GroupDriveCard
                rows={group.rows}
                riders={group.riders}
                summary={group.summary}
                simulating={group.simulating}
                // The simulated rider rides at its own speed, so the card behaves as on the road.
                speedKmh={group.simulating ? SIMULATED_ME.speedKmh : routeTracker.currentSpeedKmh}
                maxRows={groupListRows(mapSize.height)}
                regroupLine={regroup.regroup?.line ?? null}
                onViewGroup={() => setIsGroupSheetVisible(true)}
                onLeave={leaveGroup}
              />
            ) : null}
          </View>
        </HudPanel>
        {driving ? (
          <DriveTelemetryPanel
            speedKmh={routeTracker.currentSpeedKmh}
            distanceKm={displayedDistance}
            lean={leanSetting.enabled ? lean : null}
          />
        ) : leanSetting.enabled && routeTracker.status !== 'idle' ? (
          <LeanTelemetryPanel
            lean={lean}
            speedKmh={routeTracker.currentSpeedKmh}
            distanceKm={displayedDistance}
            durationSeconds={displayedDuration}
            compact={compact}
          />
        ) : <TelemetryPanel
          size={speedometerSize}
          compact={compact}
          speedKmh={routeTracker.currentSpeedKmh}
          distanceKm={displayedDistance}
          durationSeconds={displayedDuration}
          status={routeTracker.status}
          hasGps={!!location}
          motorcycle={garage.selectedMotorcycle}
        />}
        <RideButtons
          status={routeTracker.status}
          canStart={!!location}
          motorcycle={garage.selectedMotorcycle}
          garageEmpty={garage.garageEmpty}
          onChooseMotorcycle={() => setIsControlsModalVisible(true)}
          onOpenGarage={() => navigation.navigate('Garaje', { screen: 'GarageList' })}
          onStart={handleStartRoute}
          onPause={routeTracker.pause}
          onResume={routeTracker.resume}
          onFinish={handleFinishRoute}
          height={driving ? DRIVE_BUTTON_HEIGHT : undefined}
        />
      </View>
      <RideControlsModal
        visible={isControlsModalVisible}
        onClose={() => setIsControlsModalVisible(false)}
        statusTitle={controlsTitleFor(routeTracker.status, selectedRoute?.name ?? plannedRoute?.name, !!location)}
        errors={errors.filter((message): message is string => !!message)}
        isSearchingGps={!location && locationStatus === 'requesting'}
        canRetryLocation={canRetryLocation}
        onRetryLocation={retry}
        canRetryHazards={!!roadHazards.error && !roadHazards.loaded}
        onRetryHazards={roadHazards.retryLoad}
        showMotorcycles={routeTracker.status === 'idle' && !garage.motorcycleError}
        motorcycles={garage.motorcycles}
        selectedMotorcycleId={garage.selectedMotorcycleId}
        onSelectMotorcycle={garage.setSelectedMotorcycleId}
        onAddMotorcycle={() => {
          setIsControlsModalVisible(false);
          navigation.navigate('Garaje');
        }}
        canCloseShownRoute={!!selectedRoute || !!plannedRoute}
        onCloseShownRoute={() => {
          clearShownRide();
          setActivePlannedRoute(null);
        }}
        averageSpeedKmh={averageSpeed}
        leanEnabled={leanSetting.enabled}
        onChangeLeanEnabled={leanSetting.setEnabled}
        onReplayWelcome={() => {
          setIsControlsModalVisible(false);
          requestWelcomeReplay();
        }}
      />
      <GroupRideSheet
        visible={isGroupSheetVisible && group.sharing}
        rows={group.rows}
        riders={group.riders}
        summary={group.summary}
        regroup={{
          line: regroup.regroup?.line ?? null,
          exists: regroup.regroup !== null,
          canMark: regroup.canMark,
          stopped: group.simulating || (routeTracker.currentSpeedKmh ?? 0) < STOPPED_SPEED_KMH,
          busy: regroup.busy,
          error: regroup.error,
          onMarkHere: regroup.markHere,
          onClear: regroup.clear,
        }}
        onShowOnMap={showGroupOnMap}
        onClose={() => setIsGroupSheetVisible(false)}
      />
      <ReportHazardModal
        visible={isReportModalVisible}
        busy={roadHazards.busy}
        canReport={!!hazardLocation && roadHazards.loaded}
        hasLocation={!!hazardLocation}
        error={roadHazards.error}
        onClose={() => setIsReportModalVisible(false)}
        onReport={(type) => void handleReportHazard(type)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  column: { flex: 1, gap: BLOCK_GAP, paddingHorizontal: SCREEN_MARGIN, paddingBottom: BLOCK_GAP },
  // The map takes what the header, the telemetry and the buttons leave.
  mapPanel: { flex: 1, minHeight: 160 },
  driveColumn: { gap: DRIVE_GAP, paddingBottom: DRIVE_GAP },
  // Edge to edge: the map leaves the column margins.
  driveMap: { marginHorizontal: -SCREEN_MARGIN },
  mapLoading: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  topControls: { position: 'absolute', top: MAP_INSET, left: MAP_INSET, right: MAP_INSET },
  // Under the status label, clear of the column of map buttons on the right.
  hazardOverlay: {
    position: 'absolute',
    top: MAP_INSET + MAP_BUTTON_SIZE + 8,
    left: MAP_INSET,
    right: MAP_INSET + MAP_BUTTON_SIZE + 8,
    gap: 8,
  },
  // No status label on the map in driving mode (it is in the line above): the notices go up.
  driveHazardOverlay: { top: MAP_INSET },
  bottomOverlay: { position: 'absolute', left: MAP_INSET, right: MAP_INSET, bottom: MAP_INSET, gap: 8 },
});

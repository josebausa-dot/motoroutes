import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { CompositeScreenProps } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useRef, useState } from 'react';
import { Linking, Platform, ScrollView, Share, StyleSheet } from 'react-native';
import { Text } from '../components/Text';
import MapView, { Marker, Polyline } from 'react-native-maps';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HudButton } from '../components/hud/HudButton';
import { HudHeader } from '../components/hud/HudHeader';
import { HudPanel } from '../components/hud/HudPanel';
import { setActivePlannedRoute } from '../hooks/useActivePlannedRoute';
import { refreshGroupRides, useGroupRides } from '../hooks/useGroupRides';
import type { GroupRidesStackParamList, RootTabParamList } from '../navigation/types';
import { setContinuousRideUpdates } from '../services/backgroundLocation';
import { isRideCreator, myResponse } from '../services/groupRides/groupRideMembers';
import { groupRideAsPlannedRoute } from '../services/groupRides/groupRideRoute';
import {
  isInLiveWindow,
  saveVoiceAlerts,
  startGroupLiveSession,
  useGroupLiveSession,
} from '../services/groupRides/live/groupLiveSession';
import {
  cancelGroupRide,
  deleteGroupRide,
  dismissGroupRide,
  leaveGroupRide,
  removeGroupRideMember,
  respondToGroupRide,
  setGroupRideRegroup,
} from '../services/groupRides/groupRideService';
import { formatStartsAt, isUpcoming, meetingMapsUrl, shareMessage } from '../services/groupRides/groupRideText';
import { startGroupSimulation } from '../services/groupRides/live/groupSimulation';
import type { GroupRide } from '../types/groupRide';
import type { Coordinate } from '../types/route';
import { RegroupMarker } from '../components/RegroupMarker';
import { formatRideDistance } from '../shared/lib/format';
import { GroupRideRegroupPanel, snapToRoute } from './components/groupRides/GroupRideRegroup';
import { colors, fonts } from '../shared/theme';
import { GroupRideDetailSheet } from './components/groupRides/GroupRideDetailSheet';
import { GroupShareConsent } from './components/groupRides/GroupShareConsent';
import { useGroupRideAction } from './components/groupRides/useGroupRideAction';
import { removalConfirmation, useHudConfirm } from './components/groupRides/useHudConfirm';
import { useCompactLayout } from '../hooks/useCompactLayout';
import { platformMapProps } from '../shared/mapPlatform';

type GroupRideDetailScreenProps = CompositeScreenProps<
  NativeStackScreenProps<GroupRidesStackParamList, 'GroupRideDetail'>,
  BottomTabScreenProps<RootTabParamList>
>;

const MAP_HEIGHT = 190;
const MAP_HEIGHT_COMPACT = 150;
const MAP_EDGE = 32;

/**
 * Figma "Detalle de quedada": the name as the module title with "‹", the day,
 * the meeting point and the route on a map in a HUD panel, who goes and the actions.
 */
export default function GroupRideDetailScreen({ navigation, route }: GroupRideDetailScreenProps) {
  const compact = useCompactLayout();
  const { rides, userId, error: listError } = useGroupRides();
  const ride = rides.find((item) => item.id === route.params.rideId);
  const action = useGroupRideAction();
  const confirmation = useHudConfirm();
  const session = useGroupLiveSession();
  const [consentVisible, setConsentVisible] = useState(false);
  const [missedRoute, setMissedRoute] = useState(false);
  // Up to date on opening (someone may have answered, or the ride changed, since the list loaded).
  useFocusEffect(useCallback(() => {
    void refreshGroupRides();
  }, []));

  const header = (title: string) => (
    <HudHeader
      title={title}
      code="04"
      section="RED / DETALLE DE QUEDADA"
      compact={compact}
      lines={2}
      onBack={() => navigation.goBack()}
      backLabel="Volver a Quedadas"
    />
  );

  if (!ride) {
    return (
      <SafeAreaView edges={['top', 'left', 'right']} style={[styles.screen, styles.content]}>
        {header('Quedada')}
        <Text style={styles.gone}>Esta quedada ya no está disponible: se canceló hace tiempo, se borró o ya no estás en ella.</Text>
      </SafeAreaView>
    );
  }

  const confirm = (title: string, message: string, confirmLabel: string, onConfirm: () => void) =>
    confirmation.ask({ title, message, confirmLabel, cancelLabel: 'VOLVER', onConfirm });

  // The day of the ride (2 h before to 12 h after), for those who said VOY.
  const live = session?.rideId === ride.id && !session.paused
    ? 'resume' as const
    : !ride.cancelledAt && userId && myResponse(ride, userId) === 'going' && isInLiveWindow(ride.startsAt) ? 'start' as const : null;
  const goToSalida = () => navigation.navigate('Salida', { screen: 'TrackerHome', params: { groupRideId: ride.id } });
  const startLive = async (voice: boolean) => {
    setConsentVisible(false);
    if (!userId) return;
    await saveVoiceAlerts(voice);
    await startGroupLiveSession(ride.id, userId, ride.startsAt);
    setContinuousRideUpdates(true);
    const groupRoute = groupRideAsPlannedRoute(ride);
    if (groupRoute) setActivePlannedRoute(groupRoute);
    goToSalida();
  };
  // Development builds only: fake riders on this ride's route, nothing shared (groupSimulation.ts).
  const simulate = () => {
    const groupRoute = groupRideAsPlannedRoute(ride);
    if (!groupRoute) return;
    startGroupSimulation(ride.id);
    setActivePlannedRoute(groupRoute);
    goToSalida();
  };

  // Only its creator marks the regroup point, by tapping the route, while the ride is still on (the server checks it too).
  const canMarkRegroup = isRideCreator(ride, userId) && !!ride.route && !ride.cancelledAt && isUpcoming(ride);
  const markRegroup = (tap: Coordinate) => {
    const snapped = ride.route ? snapToRoute(ride.route.line, tap) : null;
    setMissedRoute(!snapped);
    if (!snapped) return;
    confirmation.ask({
      title: ride.regroup ? '¿Cambiar el reagrupamiento?' : '¿Reagrupar aquí?',
      message: `En el km ${formatRideDistance(snapped.km)} de la ruta. Lo verán todos los del grupo en el mapa.`,
      confirmLabel: 'MARCAR',
      cancelLabel: 'VOLVER',
      destructive: false,
      onConfirm: () => void action.run(() => setGroupRideRegroup(ride.id, snapped.point)),
    });
  };
  const clearRegroup = () => confirm(
    '¿Quitar el reagrupamiento?',
    'El punto desaparecerá del mapa de todos los del grupo.',
    'QUITAR',
    () => void action.run(() => setGroupRideRegroup(ride.id, null)),
  );

  const actions = {
    live,
    startLive: () => (live === 'resume' ? navigation.navigate('Salida', { screen: 'TrackerHome' }) : setConsentVisible(true)),
    busy: action.busy,
    error: action.error,
    stale: listError,
    openMaps: () => void Linking.openURL(meetingMapsUrl(ride, Platform.OS)),
    share: () => void Share.share({ message: shareMessage(ride) }),
    respond: (answer: 'going' | 'not_going') => void action.run(() => respondToGroupRide(ride.id, answer)),
    edit: () => navigation.navigate('GroupRideForm', { rideId: ride.id }),
    cancel: () => confirm(
      '¿Cancelar la quedada?',
      'Los demás la verán como cancelada y el código dejará de valer. Se borrará del servidor en 7 días.',
      'CANCELAR QUEDADA',
      () => void action.run(() => cancelGroupRide(ride.id)).then((cancelled) => {
        // Back to the list, where it is now under PASADAS, with a short notice.
        if (cancelled) navigation.popTo('GroupRidesHome', { notice: 'cancelled' });
      }),
    ),
    removeRide: () => confirmation.ask(removalConfirmation(ride, userId, () => {
      const remove = isRideCreator(ride, userId) ? deleteGroupRide : dismissGroupRide;
      void action.run(() => remove(ride.id)).then((removed) => {
        if (removed) navigation.goBack();
      });
    })),
    leave: () => confirm(
      '¿Salirte de la quedada?',
      'Dejarás de verla. Podrás volver a unirte con el código.',
      'SALIRME',
      () => void action.run(() => leaveGroupRide(ride.id)).then((left) => {
        if (left) navigation.goBack();
      }),
    ),
    remove: (member: { userId: string; displayName: string }) => confirm(
      `¿Quitar a ${member.displayName}?`,
      'Dejará de ver la quedada y no podrá volver a unirse con el código.',
      'QUITAR',
      () => void action.run(() => removeGroupRideMember(ride.id, member.userId)),
    ),
  };

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {header(ride.name)}
        <Text style={styles.date}>{formatStartsAt(ride.startsAt).toUpperCase()}</Text>
        <HudPanel testID="group-ride-map-panel" clipContent style={{ height: compact ? MAP_HEIGHT_COMPACT : MAP_HEIGHT }}>
          <GroupRideMap ride={ride} onPressMap={canMarkRegroup ? markRegroup : undefined} />
        </HudPanel>
        <GroupRideRegroupPanel ride={ride} canMark={canMarkRegroup} busy={action.busy} missedRoute={missedRoute} onClear={clearRegroup} />
        <GroupRideDetailSheet ride={ride} userId={userId} actions={actions} />
        {__DEV__ && ride.route ? (
          <HudButton label="SIMULAR SALIDA EN GRUPO (DEV)" variant="secondary" icon="test-tube" height={48} onPress={simulate} />
        ) : null}
      </ScrollView>
      <GroupShareConsent
        visible={consentVisible}
        others={ride.members.filter((member) => member.response === 'going' && member.userId !== userId).length}
        onAccept={(voice) => void startLive(voice)}
        onCancel={() => setConsentVisible(false)}
      />
      {confirmation.dialog}
    </SafeAreaView>
  );
}

/** The meeting point (orange), the route (lime, like a planned route) and the regroup point, framed together. */
function GroupRideMap({ ride, onPressMap }: { ride: GroupRide; onPressMap?: (point: Coordinate) => void }) {
  const mapRef = useRef<MapView | null>(null);
  const meeting = ride.meeting.coordinate;
  const frame = () => {
    const points = ride.route ? [meeting, ...ride.route.line] : [meeting];
    if (points.length > 1) {
      mapRef.current?.fitToCoordinates(points, {
        edgePadding: { top: MAP_EDGE, right: MAP_EDGE, bottom: MAP_EDGE, left: MAP_EDGE },
        animated: false,
      });
    }
  };
  return (
    <MapView
      ref={mapRef}
      style={StyleSheet.absoluteFill}
      initialRegion={{ ...meeting, latitudeDelta: 0.02, longitudeDelta: 0.02 }}
      onMapReady={frame}
      userInterfaceStyle="dark"
      {...platformMapProps()}
      showsPointsOfInterests={false}
      accessibilityLabel={`Mapa con el punto de encuentro${ride.route ? ' y la ruta' : ''}${ride.regroup ? ' y el reagrupamiento' : ''}`}
      accessibilityHint={onPressMap ? 'Toca un punto de la ruta para marcar el reagrupamiento' : undefined}
      onPress={onPressMap ? (event) => onPressMap(event.nativeEvent.coordinate) : undefined}
    >
      {ride.route ? (
        <Polyline coordinates={ride.route.line} strokeColor={colors.plannedRoute} strokeWidth={4} lineCap="round" lineJoin="round" />
      ) : null}
      <Marker coordinate={meeting} title={ride.meeting.name} testID="meeting-marker" tracksViewChanges={false} pinColor={colors.primary} />
      {ride.regroup ? <RegroupMarker coordinate={ride.regroup} /> : null}
    </MapView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { gap: 12, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 32 },
  date: { color: colors.data, fontFamily: fonts.mono, fontSize: 12, letterSpacing: 0.8 },
  gone: { color: colors.textMuted, fontSize: 16, lineHeight: 22, fontWeight: '600' },
});

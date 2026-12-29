import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../../components/Text';
import { HudButton } from '../../../components/hud/HudButton';
import { HudFieldBox } from '../../../components/hud/HudField';
import { HudPanel } from '../../../components/hud/HudPanel';
import { formatRideDistance } from '../../../shared/lib/format';
import { isRideCreator, myResponse } from '../../../services/groupRides/groupRideMembers';
import { isPast, routeStyleLabel } from '../../../services/groupRides/groupRideText';
import type { GroupRide, GroupRideMember } from '../../../types/groupRide';
import { colors, fonts } from '../../../shared/theme';
import { GroupRideMembers } from './GroupRideMembers';
import { GroupRideReminderToggle } from './GroupRideReminderToggle';
import { ResponseButtons } from './ResponseButtons';

export interface GroupRideDetailActions {
  busy: boolean;
  error: string | null;
  /** The last reload failed: what is shown may be out of date (why, in Spanish). */
  stale: string | null;
  openMaps: () => void;
  share: () => void;
  respond: (answer: 'going' | 'not_going') => void;
  edit: () => void;
  cancel: () => void;
  leave: () => void;
  /** A past or cancelled ride: the creator deletes it for everyone, anyone else takes it off their list. */
  removeRide: () => void;
  remove: (member: GroupRideMember) => void;
  /** null: not today or not going; 'start': EMPEZAR SALIDA EN GRUPO; 'resume': already sharing this ride. */
  live: 'start' | 'resume' | null;
  startLive: () => void;
}

/**
 * Under the map (Figma "Detalle de quedada"): the meeting point, the route and
 * its style, who goes with the code, and the actions.
 */
export function GroupRideDetailSheet({ ride, userId, actions }: { ride: GroupRide; userId: string | null; actions: GroupRideDetailActions }) {
  const creator = isRideCreator(ride, userId);
  // 4 hours after its start (or cancelled) it is in PASADAS: no more answers or changes, only taking it away.
  const past = isPast(ride);
  const style = ride.route ? routeStyleLabel(ride.route.style) : null;

  return (
    <View style={styles.sheet}>
      {ride.cancelledAt ? (
        <Text accessibilityRole="alert" style={styles.cancelled}>Quedada cancelada por quien la creó.</Text>
      ) : past ? <Text style={styles.past}>Esta quedada ya pasó.</Text> : null}
      {actions.stale ? (
        <Text accessibilityRole="alert" style={styles.error}>No se ha podido actualizar: {actions.stale}</Text>
      ) : null}

      <HudFieldBox label="PUNTO DE ENCUENTRO" tone="data" style={styles.box}>
        <Text style={styles.value}>{ride.meeting.name}</Text>
        <Pressable
          accessibilityRole="link"
          accessibilityHint={`Abre el punto de encuentro en ${Platform.OS === 'ios' ? 'Apple Maps' : 'Google Maps'}`}
          hitSlop={10}
          onPress={actions.openMaps}
          style={({ pressed }) => [styles.linkRow, pressed && styles.pressed]}
        >
          <Text style={styles.link}>Abrir en Mapas</Text>
          <MaterialCommunityIcons name="arrow-top-right" size={16} color={colors.primary} />
        </Pressable>
      </HudFieldBox>

      {ride.route ? (
        <HudPanel corners={['tr']} cut={10} style={styles.pair}>
          <View accessible accessibilityLabel={`Ruta: ${formatRideDistance(ride.route.distanceKm)} km`} style={styles.half}>
            <Text style={styles.label}>RUTA</Text>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1} style={[styles.big, styles.lime]}>
              {formatRideDistance(ride.route.distanceKm)} km
            </Text>
          </View>
          {style ? (
            <>
              <View style={styles.divider} />
              <View accessible accessibilityLabel={`Estilo: ${style}`} style={styles.half}>
                <Text style={styles.label}>ESTILO</Text>
                <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1} style={styles.big}>{style}</Text>
              </View>
            </>
          ) : null}
        </HudPanel>
      ) : null}

      <GroupRideMembers ride={ride} userId={userId} onRemove={creator && !past ? actions.remove : undefined} />

      {actions.error ? <Text accessibilityRole="alert" style={styles.error}>{actions.error}</Text> : null}

      {!past ? (
        <>
          <ResponseButtons response={myResponse(ride, userId)} disabled={actions.busy} onRespond={actions.respond} />
          {myResponse(ride, userId) === 'going' ? <GroupRideReminderToggle rideId={ride.id} /> : null}
          <HudButton
            label="COMPARTIR POR WHATSAPP"
            variant="secondary"
            icon="whatsapp"
            accessibilityHint="Abre la hoja de compartir con el día, la hora, el punto de encuentro y el código"
            onPress={actions.share}
          />
        </>
      ) : null}
      {/* The group ride lasts up to 12 hours after the start, also once the ride is in PASADAS. */}
      {actions.live ? (
        <HudButton
          label={actions.live === 'resume' ? 'VOLVER A LA SALIDA EN GRUPO' : 'EMPEZAR SALIDA EN GRUPO'}
          icon="motorbike"
          accessibilityHint="Pide permiso para compartir tu ubicación con el grupo y empieza a grabar en Salida"
          onPress={actions.startLive}
        />
      ) : null}

      {past ? (
        <TextButton
          label={creator ? 'Borrar quedada' : 'Quitar de mi lista'}
          danger={creator}
          disabled={actions.busy}
          onPress={actions.removeRide}
        />
      ) : creator ? (
        <>
          <TextButton label="Editar quedada" disabled={actions.busy} onPress={actions.edit} />
          <TextButton label="Cancelar quedada" danger disabled={actions.busy} onPress={actions.cancel} />
        </>
      ) : (
        <TextButton label="Salirme de la quedada" danger disabled={actions.busy} onPress={actions.leave} />
      )}
    </View>
  );
}

function TextButton({ label, danger = false, disabled, onPress }: { label: string; danger?: boolean; disabled: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.textButton, pressed && styles.pressed]}
    >
      <Text style={[styles.textButtonText, danger && styles.danger]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sheet: { gap: 12 },
  cancelled: { color: colors.dangerText, fontSize: 14, fontWeight: '600' },
  past: { color: colors.textMuted, fontSize: 14 },
  box: { paddingBottom: 12 },
  value: { marginTop: 4, color: colors.text, fontSize: 17, fontWeight: '600' },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', minHeight: 32 },
  link: { color: colors.primaryText, fontSize: 15, fontWeight: '600' },
  pair: { flexDirection: 'row', gap: 14, paddingHorizontal: 14, paddingVertical: 12 },
  half: { flex: 1, minWidth: 0, gap: 4 },
  divider: { width: StyleSheet.hairlineWidth, backgroundColor: colors.metal },
  label: { color: colors.textMuted, fontFamily: fonts.mono, fontSize: 11, letterSpacing: 0.8 },
  big: { paddingRight: 4, color: colors.text, fontFamily: fonts.figures, fontSize: 38 },
  lime: { color: colors.data },
  pressed: { opacity: 0.75 },
  error: { color: colors.warningText, fontSize: 14, textAlign: 'center' },
  textButton: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  textButtonText: { color: colors.text, fontSize: 16, fontWeight: '600' },
  danger: { color: colors.dangerText },
});

import { StyleSheet, View } from 'react-native';
import { Text } from '../../../components/Text';
import { HudButton } from '../../../components/hud/HudButton';
import { HudLabel } from '../../../components/hud/HudLabel';
import { HudPanel } from '../../../components/hud/HudPanel';
import type { RouteTrackerStatus } from '../../../hooks/useRouteTracker';
import type { Motorcycle } from '../../../types/motorcycle';
import { formatDecimal, formatDuration } from '../../../shared/lib/format';
import { colors, fonts } from '../../../shared/theme';
import { Speedometer } from './Speedometer';
import { ACTION_BUTTON_HEIGHT, BLOCK_GAP, DATA_COLUMN_WIDTH, PANEL_PADDING } from './trackerLayout';

const panelTitles: Record<RouteTrackerStatus, string> = {
  idle: '01 / LISTO PARA SALIR',
  recording: '01 / TELEMETRÍA EN VIVO',
  paused: '01 / EN PAUSA',
};

interface TelemetryPanelProps {
  /** Speedometer width. */
  size: number;
  /** Low screens: smaller figures. */
  compact?: boolean;
  speedKmh: number | null;
  distanceKm: number;
  durationSeconds: number;
  status: RouteTrackerStatus;
  hasGps: boolean;
  motorcycle: Motorcycle | null;
}

/**
 * Telemetry of Salida (Figma "Salida · Grabando"): the segmented speedometer,
 * the distance in lime and the time, with the motorcycle in use and the GPS below.
 */
export function TelemetryPanel(props: TelemetryPanelProps) {
  const { compact = false } = props;
  return (
    <HudPanel style={styles.panel}>
      <HudLabel text={panelTitles[props.status]} />
      <View style={styles.row}>
        <Speedometer size={props.size} speedKmh={props.speedKmh} />
        <View style={styles.divider} />
        <View style={styles.data}>
          <Figure label="DISTANCIA" value={formatDecimal(props.distanceKm, 1)} unit="KM" lime compact={compact} />
          <Figure label="TIEMPO" value={formatDuration(props.durationSeconds)} compact={compact} />
        </View>
      </View>
      <View style={styles.footer}>
        <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={styles.footerText}>
          MOTO ACTIVA / {props.motorcycle ? props.motorcycle.model.toUpperCase() : 'NINGUNA'}
        </Text>
        <View
          accessible
          accessibilityLabel={props.hasGps ? 'GPS con señal' : 'Sin señal de GPS'}
          style={styles.gps}
        >
          <View style={[styles.dot, { backgroundColor: props.hasGps ? colors.data : colors.textMuted }]} />
          <Text maxFontSizeMultiplier={1.2} style={[styles.footerText, props.hasGps && styles.gpsOn]}>
            {props.hasGps ? 'GPS' : 'SIN GPS'}
          </Text>
        </View>
      </View>
    </HudPanel>
  );
}

/** One figure of the panel: the distance in lime (data), the time in white. */
function Figure({ label, value, unit, lime = false, compact }: { label: string; value: string; unit?: string; lime?: boolean; compact: boolean }) {
  const fontSize = compact ? 34 : 44;
  return (
    <View accessible accessibilityLabel={`${label.toLowerCase()}: ${value}${unit ? ` ${unit.toLowerCase()}` : ''}`}>
      <Text maxFontSizeMultiplier={1.2} style={styles.figureLabel}>{label}</Text>
      <View style={styles.figureRow}>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.5}
          maxFontSizeMultiplier={1}
          style={[styles.figure, { fontSize, lineHeight: Math.round(fontSize * 1.08) }, lime && styles.lime]}
        >
          {value}
        </Text>
        {unit ? <Text maxFontSizeMultiplier={1.2} style={styles.unit}>{unit}</Text> : null}
      </View>
    </View>
  );
}

interface RideButtonsProps {
  status: RouteTrackerStatus;
  canStart: boolean;
  motorcycle: Motorcycle | null;
  /** The garage has no motorcycles: the second button opens Garaje. */
  garageEmpty: boolean;
  onChooseMotorcycle: () => void;
  onOpenGarage: () => void;
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onFinish: () => void;
  /** Button height: 56 pt, or less in driving mode (never under 44). */
  height?: number;
}

/**
 * Buttons under the telemetry: INICIAR with the motorcycle ("MT-07 ›") before
 * riding; PAUSAR (or SEGUIR) and FIN while riding. 56 pt tall for gloves.
 */
export function RideButtons(props: RideButtonsProps) {
  const height = props.height ?? ACTION_BUTTON_HEIGHT;
  if (props.status === 'idle') {
    const { motorcycle, garageEmpty } = props;
    return (
      <View style={styles.buttons}>
        <HudButton
          label="INICIAR"
          icon="play"
          accessibilityLabel="Iniciar ruta"
          disabled={!props.canStart}
          onPress={props.onStart}
          height={height}
          style={styles.mainButton}
        />
        <HudButton
          variant="secondary"
          label={motorcycle ? motorcycle.model.toUpperCase() : garageEmpty ? 'SIN MOTO' : 'ELEGIR MOTO'}
          trailingIcon="chevron-right"
          accessibilityLabel={motorcycle
            ? `Moto: ${motorcycle.brand} ${motorcycle.model}. Cambiar moto`
            : garageEmpty ? 'Sin moto. Añadir en Garaje' : 'Elegir moto'}
          onPress={garageEmpty ? props.onOpenGarage : props.onChooseMotorcycle}
          height={height}
          style={styles.sideButton}
        />
      </View>
    );
  }
  const recording = props.status === 'recording';
  return (
    <View style={styles.buttons}>
      <HudButton
        label={recording ? 'PAUSAR' : 'SEGUIR'}
        icon={recording ? 'pause' : 'play'}
        accessibilityLabel={recording ? 'Pausar ruta' : 'Reanudar ruta'}
        onPress={recording ? props.onPause : props.onResume}
        height={height}
        style={styles.mainButton}
      />
      <HudButton
        variant="secondary"
        label="FIN"
        icon="stop"
        accessibilityLabel="Finalizar ruta"
        onPress={props.onFinish}
        height={height}
        style={styles.sideButton}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { padding: PANEL_PADDING, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: BLOCK_GAP },
  divider: { alignSelf: 'stretch', width: 1, backgroundColor: colors.metal },
  data: { width: DATA_COLUMN_WIDTH, gap: 10 },
  figureLabel: { color: colors.textMuted, fontFamily: fonts.mono, fontSize: 11, letterSpacing: 0.8 },
  figureRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  figure: { flexShrink: 1, paddingRight: 4, color: colors.text, fontFamily: fonts.figures, fontVariant: ['tabular-nums'] },
  lime: { color: colors.data },
  unit: { color: colors.textMuted, fontFamily: fonts.mono, fontSize: 11 },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.metal,
    paddingTop: 10,
  },
  footerText: { flexShrink: 1, color: colors.textMuted, fontFamily: fonts.mono, fontSize: 11, letterSpacing: 0.8 },
  gps: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  gpsOn: { color: colors.data },
  buttons: { flexDirection: 'row', gap: BLOCK_GAP },
  mainButton: { flex: 1.6 },
  sideButton: { flex: 1 },
});

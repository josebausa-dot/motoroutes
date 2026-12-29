import { StyleSheet, View } from 'react-native';
import { Text } from '../../../components/Text';
import { HudIconButton } from '../../../components/hud/HudIconButton';
import { HudPanel } from '../../../components/hud/HudPanel';
import { colors, fonts } from '../../../shared/theme';
import { BLOCK_GAP, MAP_BUTTON_SIZE } from './trackerLayout';

export type RideStatusPill = 'recording' | 'paused' | 'ready';

const pillLabels: Record<RideStatusPill, { text: string; spoken: string }> = {
  recording: { text: 'GRABANDO', spoken: 'Grabando salida' },
  paused: { text: 'PAUSADO', spoken: 'Salida en pausa' },
  ready: { text: 'LISTO', spoken: 'Listo para salir' },
};

const dotColors: Record<RideStatusPill, string> = {
  recording: colors.recording,
  paused: colors.textMuted,
  ready: colors.success,
};

interface TrackerTopBarProps {
  /** Status label on the left; null hides it (e.g. no GPS yet: the banner below explains why). */
  pill: RideStatusPill | null;
  /** Sharing with a group ride: the label says "SALIDA EN GRUPO · 4 MOTOS" instead. */
  groupRiders?: number | null;
  hasLocation: boolean;
  onOpenControls: () => void;
  onCenterMap: () => void;
  onReportHazard: () => void;
}

/**
 * Top of the map in Salida (Figma "Salida · Grabando"): the status label
 * ("● GRABANDO") on the left and, on the right, square HUD buttons: controls,
 * centre and report a hazard, far from the ride buttons at the bottom.
 */
export function TrackerTopBar(props: TrackerTopBarProps) {
  const { pill } = props;
  return (
    <View pointerEvents="box-none" style={styles.bar}>
      <View pointerEvents="none" style={styles.labelSlot}>
        {props.groupRiders != null ? (
          <StatusLabel
            dot={colors.success}
            text={`SALIDA EN GRUPO${props.groupRiders > 0 ? ` · ${props.groupRiders} MOTOS` : ''}`}
            spoken={`Salida en grupo${props.groupRiders > 0 ? ` con ${props.groupRiders} motos` : ''}. Compartiendo tu ubicación con el grupo`}
          />
        ) : pill ? (
          <StatusLabel dot={dotColors[pill]} text={pillLabels[pill].text} spoken={pillLabels[pill].spoken} />
        ) : null}
      </View>
      <View pointerEvents="box-none" style={styles.buttons}>
        <HudIconButton icon="tune-variant" label="Abrir controles de salida" size={MAP_BUTTON_SIZE} onPress={props.onOpenControls} />
        <HudIconButton
          icon="crosshairs-gps"
          label="Centrar mapa en mi ubicación"
          size={MAP_BUTTON_SIZE}
          disabled={!props.hasLocation}
          onPress={props.onCenterMap}
        />
        <HudIconButton icon="alert" color={colors.hazard} label="Reportar peligro" size={MAP_BUTTON_SIZE} onPress={props.onReportHazard} />
      </View>
    </View>
  );
}

/** "● GRABANDO" in a small HUD panel (mono capitals). */
function StatusLabel({ dot, text, spoken }: { dot: string; text: string; spoken: string }) {
  return (
    <View accessible accessibilityLabel={spoken} accessibilityLiveRegion="polite">
      <HudPanel corners={['tr']} cut={8} fill={colors.surfaceOverlay} style={styles.label}>
        <View style={[styles.dot, { backgroundColor: dot }]} />
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={1.3} style={styles.labelText}>
          {text}
        </Text>
      </HudPanel>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: BLOCK_GAP },
  labelSlot: { flexShrink: 1, minHeight: MAP_BUTTON_SIZE, justifyContent: 'center' },
  label: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  labelText: { flexShrink: 1, color: colors.text, fontFamily: fonts.mono, fontSize: 12, letterSpacing: 0.8 },
  buttons: { gap: 8 },
});

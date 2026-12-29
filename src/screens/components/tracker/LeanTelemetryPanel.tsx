import { StyleSheet, View } from 'react-native';
import { Text } from '../../../components/Text';
import { HudLabel } from '../../../components/hud/HudLabel';
import { HudPanel } from '../../../components/hud/HudPanel';
import type { LeanSnapshot } from '../../../services/leanSensor';
import { formatDecimal, formatDuration } from '../../../shared/lib/format';
import { colors, fonts } from '../../../shared/theme';
import { BLOCK_GAP, PANEL_PADDING } from './trackerLayout';

export const LEAN_DISCLAIMER = 'Estimación del móvil en el soporte; no es un dato de seguridad.';

interface LeanTelemetryPanelProps {
  lean: LeanSnapshot;
  speedKmh: number | null;
  distanceKm: number;
  durationSeconds: number;
  /** Low screens: smaller figures. */
  compact?: boolean;
}

/** "38° izquierda" for VoiceOver; "IZQ." / "DER." under the figure. */
function sideOf(leanDeg: number): { short: string; long: string } {
  return leanDeg < 0 ? { short: 'IZQ.', long: 'a la izquierda' } : { short: 'DER.', long: 'a la derecha' };
}

/** What the sensor is doing; on low screens nothing while it just measures (room for the map). */
function leanCaption(lean: LeanSnapshot, compact: boolean): string {
  switch (lean.status) {
    case 'calibrating':
      return 'Calibrando: deja la moto recta y parada unos segundos.';
    case 'unavailable':
      return 'Este móvil no tiene sensor de movimiento: no se mide la inclinación.';
    default:
      return compact ? '' : 'Calibración automática con la moto recta.';
  }
}

/**
 * Salida while recording with the lean measured (Figma "Salida · Inclinación en
 * directo"): the speed and the current lean, the maximum to each side and the
 * distance, and the notice that it is an estimate.
 */
export function LeanTelemetryPanel({ lean, speedKmh, distanceKm, durationSeconds, compact = false }: LeanTelemetryPanelProps) {
  const bigSize = compact ? 50 : 64;
  const speed = speedKmh === null ? '—' : `${Math.round(speedKmh)}`;
  const current = lean.status === 'measuring' && lean.leanDeg !== null && Math.round(Math.abs(lean.leanDeg)) > 0
    ? lean.leanDeg
    : null;
  const leanLabel = lean.status === 'calibrating'
    ? 'CALIBRANDO'
    : lean.status === 'unavailable' ? 'SIN SENSOR' : current === null ? 'INCLINACIÓN' : `INCLINACIÓN / ${sideOf(current).short}`;
  const leanValue = lean.status === 'measuring' ? (current === null ? '0°' : `${Math.round(Math.abs(current))}°`) : '—';
  const leanSpoken = current === null
    ? lean.status === 'measuring' ? 'Inclinación: 0 grados' : `Inclinación: ${leanLabel.toLowerCase()}`
    : `Inclinación: ${Math.round(Math.abs(current))} grados ${sideOf(current).long}`;

  return (
    <View style={styles.block}>
      <HudPanel testID="lean-panel" style={styles.panel}>
        <HudLabel text={`EN DIRECTO / ${formatDuration(durationSeconds)}`} />
        <View style={styles.row}>
          <View accessible accessibilityLabel={`Velocidad: ${speed === '—' ? 'sin dato' : `${speed} kilómetros por hora`}`} style={styles.half}>
            <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1} style={[styles.big, styles.speed, { fontSize: bigSize, lineHeight: Math.round(bigSize * 1.05) }]}>
              {speed}
            </Text>
            <Text maxFontSizeMultiplier={1.2} style={styles.caption}>KM/H</Text>
          </View>
          <View style={styles.divider} />
          <View accessible accessibilityLabel={leanSpoken} style={styles.half}>
            <Text testID="lean-current" numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1} style={[styles.big, styles.lime, { fontSize: bigSize, lineHeight: Math.round(bigSize * 1.05) }]}>
              {leanValue}
            </Text>
            <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={styles.leanLabel}>{leanLabel}</Text>
          </View>
        </View>
      </HudPanel>
      <View style={styles.tiles}>
        <Tile label="MÁX. IZQUIERDA" value={`${Math.round(lean.maxLeftDeg)}°`} spoken={`Máxima a la izquierda: ${Math.round(lean.maxLeftDeg)} grados`} compact={compact} />
        <Tile label="MÁX. DERECHA" value={`${Math.round(lean.maxRightDeg)}°`} spoken={`Máxima a la derecha: ${Math.round(lean.maxRightDeg)} grados`} compact={compact} />
        <Tile label="DIST. / KM" value={formatDecimal(distanceKm, 1)} spoken={`Distancia: ${formatDecimal(distanceKm, 1)} kilómetros`} compact={compact} />
      </View>
      <Text maxFontSizeMultiplier={1.3} style={styles.notice}>
        {[leanCaption(lean, compact), LEAN_DISCLAIMER].filter(Boolean).join(' ')}
      </Text>
    </View>
  );
}

function Tile({ label, value, spoken, compact }: { label: string; value: string; spoken: string; compact: boolean }) {
  const size = compact ? 28 : 36;
  return (
    <HudPanel style={styles.tile}>
      <View accessible accessibilityLabel={spoken}>
        <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2} style={styles.tileLabel}>{label}</Text>
        <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1} style={[styles.tileValue, { fontSize: size, lineHeight: Math.round(size * 1.1) }]}>
          {value}
        </Text>
      </View>
    </HudPanel>
  );
}

const styles = StyleSheet.create({
  block: { gap: 8 },
  panel: { padding: PANEL_PADDING, gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: BLOCK_GAP },
  half: { flex: 1 },
  divider: { alignSelf: 'stretch', width: 1, backgroundColor: colors.metal },
  big: { fontFamily: fonts.figures, fontVariant: ['tabular-nums'], paddingRight: 4 },
  // The big speed of Salida is pure white, for the sun.
  speed: { color: colors.textBright },
  lime: { color: colors.data },
  caption: { color: colors.textMuted, fontFamily: fonts.mono, fontSize: 11, letterSpacing: 0.8 },
  leanLabel: { color: colors.text, fontFamily: fonts.mono, fontSize: 11, letterSpacing: 0.8 },
  tiles: { flexDirection: 'row', gap: 8 },
  tile: { flex: 1, paddingHorizontal: 10, paddingVertical: 8 },
  tileLabel: { color: colors.textMuted, fontFamily: fonts.mono, fontSize: 10, letterSpacing: 0.6 },
  tileValue: { color: colors.data, fontFamily: fonts.figures, fontVariant: ['tabular-nums'] },
  notice: { color: colors.textMuted, fontSize: 12, lineHeight: 16 },
});

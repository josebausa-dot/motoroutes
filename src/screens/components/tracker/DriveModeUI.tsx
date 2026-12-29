import { StyleSheet, View } from 'react-native';
import { Text } from '../../../components/Text';
import { HudPanel } from '../../../components/hud/HudPanel';
import type { LeanSnapshot } from '../../../services/leanSensor';
import { formatDecimal, formatDuration } from '../../../shared/lib/format';
import { colors, fonts } from '../../../shared/theme';
import { LEAN_DISCLAIMER } from './LeanTelemetryPanel';
import { DRIVE_STATUS_HEIGHT, DRIVE_TELEMETRY_HEIGHT, SCREEN_MARGIN } from './trackerLayout';

interface DriveStatusLineProps {
  durationSeconds: number;
  /** Sharing with a group ride: "EN GRUPO · 4 MOTOS". */
  groupRiders: number | null;
}

/** Driving mode: one thin line in place of the header, "● GRABANDO · 00:42:10". */
export function DriveStatusLine({ durationSeconds, groupRiders }: DriveStatusLineProps) {
  const time = formatDuration(durationSeconds);
  const group = groupRiders === null
    ? null
    : groupRiders > 0 ? `EN GRUPO · ${groupRiders === 1 ? '1 MOTO' : `${groupRiders} MOTOS`}` : 'EN GRUPO';
  const text = [group ?? 'GRABANDO', time].join(' · ');
  const spoken = group
    ? `Salida en grupo${groupRiders ? ` con ${groupRiders === 1 ? '1 moto' : `${groupRiders} motos`}` : ''}, grabando. Tiempo ${time}`
    : `Grabando salida. Tiempo ${time}`;
  return (
    <View testID="drive-status-line" accessible accessibilityRole="header" accessibilityLabel={spoken} style={styles.status}>
      <View style={[styles.dot, { backgroundColor: group ? colors.success : colors.recording }]} />
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1} style={styles.statusText}>
        {text}
      </Text>
    </View>
  );
}

interface DriveTelemetryProps {
  speedKmh: number | null;
  distanceKm: number;
  /** null: lean measuring is off, the speed takes its place. */
  lean: LeanSnapshot | null;
}

/** "IZQ." / "DER." next to the figure; the long form for VoiceOver. */
function sideOf(leanDeg: number): { short: string; long: string } {
  return leanDeg < 0 ? { short: 'IZQ.', long: 'a la izquierda' } : { short: 'DER.', long: 'a la derecha' };
}

/**
 * Driving mode telemetry, at a fixed height: the speed (white) and the lean
 * (lime) in big figures, a row with the distance and the maximum to each side,
 * and the notice that the lean is an estimate.
 */
export function DriveTelemetryPanel({ speedKmh, distanceKm, lean }: DriveTelemetryProps) {
  const speed = speedKmh === null ? '—' : `${Math.round(speedKmh)}`;
  const distance = formatDecimal(distanceKm, 1);
  return (
    <HudPanel testID="drive-telemetry" style={styles.panel}>
      <View style={styles.bigRow}>
        <View accessible accessibilityLabel={`Velocidad: ${speed === '—' ? 'sin dato' : `${speed} kilómetros por hora`}`} style={styles.bigCell}>
          <Text testID="drive-speed" numberOfLines={1} maxFontSizeMultiplier={1} style={[styles.big, styles.speed]}>{speed}</Text>
          <Text maxFontSizeMultiplier={1} style={styles.unit}>KM/H</Text>
        </View>
        {lean ? (
          <>
            <View style={styles.divider} />
            <LeanFigure lean={lean} />
          </>
        ) : null}
      </View>
      <View style={styles.smallRow}>
        <Small label="DIST." value={`${distance} KM`} spoken={`Distancia: ${distance} kilómetros`} />
        {lean ? (
          <>
            <Small label="MÁX. IZQ." value={`${Math.round(lean.maxLeftDeg)}°`} spoken={`Máxima a la izquierda: ${Math.round(lean.maxLeftDeg)} grados`} />
            <Small label="MÁX. DER." value={`${Math.round(lean.maxRightDeg)}°`} spoken={`Máxima a la derecha: ${Math.round(lean.maxRightDeg)} grados`} />
          </>
        ) : null}
      </View>
      {lean ? (
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1} style={styles.notice}>
          {LEAN_DISCLAIMER}
        </Text>
      ) : null}
    </HudPanel>
  );
}

function LeanFigure({ lean }: { lean: LeanSnapshot }) {
  const current = lean.status === 'measuring' && lean.leanDeg !== null && Math.round(Math.abs(lean.leanDeg)) > 0
    ? lean.leanDeg
    : null;
  const value = lean.status === 'measuring' ? (current === null ? '0°' : `${Math.round(Math.abs(current))}°`) : '—';
  const label = lean.status === 'calibrating'
    ? 'CALIBRANDO'
    : lean.status === 'unavailable' ? 'SIN SENSOR' : current === null ? 'INCL.' : sideOf(current).short;
  const spoken = lean.status === 'calibrating'
    ? 'Inclinación: calibrando. Deja la moto recta y parada unos segundos'
    : lean.status === 'unavailable'
      ? 'Inclinación: este móvil no tiene sensor de movimiento'
      : current === null ? 'Inclinación: 0 grados' : `Inclinación: ${Math.round(Math.abs(current))} grados ${sideOf(current).long}`;
  return (
    <View accessible accessibilityLabel={spoken} style={styles.bigCell}>
      <Text testID="lean-current" numberOfLines={1} maxFontSizeMultiplier={1} style={[styles.big, styles.lime]}>{value}</Text>
      <Text numberOfLines={1} maxFontSizeMultiplier={1} style={styles.leanLabel}>{label}</Text>
    </View>
  );
}

function Small({ label, value, spoken }: { label: string; value: string; spoken: string }) {
  return (
    <View accessible accessibilityLabel={spoken} style={styles.smallCell}>
      <Text numberOfLines={1} maxFontSizeMultiplier={1} style={styles.smallLabel}>{label}</Text>
      <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1} style={styles.smallValue}>{value}</Text>
    </View>
  );
}

const BIG_SIZE = 44;

const styles = StyleSheet.create({
  status: {
    height: DRIVE_STATUS_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 4,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  statusText: { flexShrink: 1, color: colors.text, fontFamily: fonts.mono, fontSize: 12, letterSpacing: 0.8 },
  // A fixed height: the map gets everything else (see driveMapHeight).
  panel: { height: DRIVE_TELEMETRY_HEIGHT, paddingHorizontal: SCREEN_MARGIN - 4, paddingVertical: 6, gap: 4, justifyContent: 'center' },
  bigRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  bigCell: { flex: 1, flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  divider: { alignSelf: 'stretch', width: 1, backgroundColor: colors.metal },
  big: {
    flexShrink: 1,
    fontFamily: fonts.figures,
    fontSize: BIG_SIZE,
    lineHeight: BIG_SIZE + 2,
    fontVariant: ['tabular-nums'],
    paddingRight: 2,
  },
  // The big speed of Salida is pure white, for the sun.
  speed: { color: colors.textBright },
  lime: { color: colors.data },
  unit: { color: colors.textMuted, fontFamily: fonts.mono, fontSize: 11, letterSpacing: 0.8 },
  leanLabel: { flexShrink: 1, color: colors.text, fontFamily: fonts.mono, fontSize: 11, letterSpacing: 0.8 },
  smallRow: {
    flexDirection: 'row',
    gap: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.metal,
    paddingTop: 4,
  },
  smallCell: { flex: 1, flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  smallLabel: { color: colors.textMuted, fontFamily: fonts.mono, fontSize: 10, letterSpacing: 0.6 },
  smallValue: { flexShrink: 1, color: colors.data, fontFamily: fonts.figures, fontSize: 20, lineHeight: 22, fontVariant: ['tabular-nums'] },
  notice: { color: colors.textMuted, fontSize: 11, lineHeight: 14 },
});

import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../../components/Text';
import { HudPanel } from '../../../components/hud/HudPanel';
import { MotoLogo } from '../../../components/MotoLogo';
import type { Motorcycle } from '../../../types/motorcycle';
import { formatKilometres } from '../../../shared/lib/format';
import { colors, fonts, MIN_TOUCH_SIZE } from '../../../shared/theme';

interface MotorcycleCardProps {
  motorcycle: Motorcycle;
  /** Its place in the garage, for the label ("01 / YAMAHA · 2021"). */
  index: number;
  /** The motorcycle in use: lime outline, EN USO, the big odometer in lime and its two links. */
  inUse: boolean;
  /** The most urgent maintenance notice, in orange in the card ("Aceite y filtro: faltan 480 km"). */
  notice?: string | null;
  /** Opens its maintenance and refuels; the links of the one in use open one tab or the other. */
  onOpen: (tab?: 'maintenance' | 'fuel') => void;
}

/**
 * One garage motorcycle (Figma "Garaje · Inventario"): the one in use big, with
 * its odometer, plate and the links to Mantenimiento and Repostajes; the rest
 * compact, with the odometer on the right.
 */
export function MotorcycleCard({ motorcycle, index, inUse, notice = null, onOpen }: MotorcycleCardProps) {
  const name = `${motorcycle.brand} ${motorcycle.model}`;
  const eyebrow = `${String(index + 1).padStart(2, '0')} / ${motorcycle.brand.toUpperCase()} · ${motorcycle.year}`;
  const km = formatKilometres(motorcycle.odometerKm);
  return (
    <HudPanel
      testID={inUse ? 'motorcycle-card-in-use' : 'motorcycle-card'}
      borderColor={inUse ? colors.dataBorder : colors.border}
      style={styles.card}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${name}${notice ? `. ${notice}` : ''}`}
        accessibilityHint={`${inUse ? 'Es la moto en uso. ' : ''}Abre su mantenimiento y repostajes`}
        onPress={() => onOpen()}
        style={({ pressed }) => [styles.main, pressed && styles.pressed]}
      >
        <View style={styles.eyebrowRow}>
          <Text numberOfLines={1} style={styles.eyebrow}>{eyebrow}</Text>
          {inUse ? <InUseTag /> : null}
        </View>
        {inUse ? (
          <>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} maxFontSizeMultiplier={1} style={styles.modelBig}>
              {motorcycle.model}
            </Text>
            <View style={styles.odometerRow}>
              <View style={styles.odometer}>
                <Text style={styles.label}>ODÓMETRO</Text>
                <View style={styles.kmRow}>
                  <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} maxFontSizeMultiplier={1} style={[styles.kmBig, styles.kmInUse]}>
                    {km}
                  </Text>
                  <Text style={styles.kmUnit}>KM</Text>
                </View>
              </View>
              <MotoLogo width={120} color={colors.metal} />
            </View>
          </>
        ) : (
          <View style={styles.compactRow}>
            <View style={styles.nameBlock}>
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1} style={styles.model}>
                {motorcycle.model}
              </Text>
              {motorcycle.plate ? <Plate plate={motorcycle.plate} /> : null}
            </View>
            <View style={styles.kmRow}>
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1} style={[styles.km, styles.kmInUse]}>{km}</Text>
              <Text style={styles.kmUnit}>KM</Text>
            </View>
          </View>
        )}
        {notice ? (
          <View style={styles.notice}>
            <MaterialCommunityIcons name="wrench" size={16} color={colors.primary} />
            <Text numberOfLines={1} style={styles.noticeText}>{notice}</Text>
          </View>
        ) : null}
      </Pressable>
      {inUse ? (
        <>
          <View style={styles.rule} />
          <View style={styles.plateRow}>
            {motorcycle.plate ? <Plate plate={motorcycle.plate} /> : <Text style={styles.label}>SIN MATRÍCULA</Text>}
            <Text style={styles.label}>MÁQUINA ACTIVA</Text>
          </View>
          <View style={styles.rule} />
          <View style={styles.links}>
            <CardLink label="Mantenimiento" onPress={() => onOpen('maintenance')} />
            <CardLink label="Repostajes" onPress={() => onOpen('fuel')} />
          </View>
        </>
      ) : null}
    </HudPanel>
  );
}

function CardLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.link, pressed && styles.pressed]}
    >
      <Text style={styles.linkText}>{label}</Text>
      <MaterialCommunityIcons name="chevron-right" size={20} color={colors.primary} />
    </Pressable>
  );
}

/** "● EN USO" in lime, also used in the motorcycle form. */
export function InUseTag() {
  return (
    <View testID="in-use-tag" style={styles.tag}>
      <View style={styles.dot} />
      <Text style={styles.tagText}>EN USO</Text>
    </View>
  );
}

/** The plate in mono, in pure white (read in the sun). */
function Plate({ plate }: { plate: string }) {
  return (
    <Text accessibilityLabel={`Matrícula ${plate}`} numberOfLines={1} style={styles.plate}>{plate}</Text>
  );
}

const styles = StyleSheet.create({
  card: { paddingHorizontal: 14, paddingVertical: 12 },
  main: { gap: 8 },
  pressed: { opacity: 0.75 },
  eyebrowRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  eyebrow: { flexShrink: 1, color: colors.textMuted, fontFamily: fonts.mono, fontSize: 11, letterSpacing: 0.8 },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.data },
  tagText: { color: colors.data, fontFamily: fonts.mono, fontSize: 11, letterSpacing: 0.8 },
  // Italic letters lean right: a little room so the last one is not clipped.
  modelBig: { paddingRight: 6, color: colors.title, fontFamily: fonts.display, fontSize: 56, lineHeight: 62 },
  model: { paddingRight: 6, color: colors.title, fontFamily: fonts.display, fontSize: 30, lineHeight: 36 },
  odometerRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8 },
  odometer: { flexShrink: 1, gap: 2 },
  label: { color: colors.textMuted, fontFamily: fonts.mono, fontSize: 11, letterSpacing: 0.8 },
  kmRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  kmBig: { flexShrink: 1, paddingRight: 4, color: colors.text, fontFamily: fonts.figures, fontSize: 52 },
  km: { paddingRight: 4, color: colors.text, fontFamily: fonts.figures, fontSize: 34 },
  kmInUse: { color: colors.data },
  kmUnit: { color: colors.textMuted, fontFamily: fonts.mono, fontSize: 12 },
  compactRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  nameBlock: { flex: 1, minWidth: 0, gap: 2 },
  plate: { color: colors.textBright, fontFamily: fonts.mono, fontSize: 13, letterSpacing: 1 },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: colors.metal, marginVertical: 10 },
  plateRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  links: { flexDirection: 'row', gap: 16 },
  link: { flex: 1, minHeight: MIN_TOUCH_SIZE, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  linkText: { color: colors.text, fontSize: 16, fontWeight: '600' },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  noticeText: { flex: 1, color: colors.primaryText, fontSize: 13, fontWeight: '700' },
});

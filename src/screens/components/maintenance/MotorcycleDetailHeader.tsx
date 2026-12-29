import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../../components/Text';
import { HudHeader } from '../../../components/hud/HudHeader';
import { HudIconButton } from '../../../components/hud/HudIconButton';
import { HudPanel } from '../../../components/hud/HudPanel';
import { formatKilometres } from '../../../shared/lib/format';
import { colors, fonts, MIN_TOUCH_SIZE } from '../../../shared/theme';
import type { Motorcycle } from '../../../types/motorcycle';

export type DetailTab = 'maintenance' | 'fuel';

interface HeaderProps {
  motorcycle: Motorcycle;
  tab: DetailTab;
  compact?: boolean;
  onBack: () => void;
  onEdit: () => void;
}

/**
 * Figma "Mantenimiento MT-07": the model as the module title with "‹" to the
 * garage; under it brand · year, the odometer in lime and the pencil to edit.
 */
export function MotorcycleDetailHeader({ motorcycle, tab, compact = false, onBack, onEdit }: HeaderProps) {
  const name = `${motorcycle.brand} ${motorcycle.model}`;
  return (
    <View style={styles.header}>
      <HudHeader
        title={motorcycle.model}
        code="05"
        section={tab === 'maintenance' ? 'GARAJE / MANTENIMIENTO' : 'GARAJE / REPOSTAJES'}
        compact={compact}
        onBack={onBack}
        backLabel="Volver al Garaje"
      />
      <View style={styles.row}>
        <Text numberOfLines={1} style={styles.brand}>{motorcycle.brand.toUpperCase()} · {motorcycle.year}</Text>
        <View accessible accessibilityLabel={`Odómetro: ${formatKilometres(motorcycle.odometerKm)} km`} style={styles.odometer}>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1} style={styles.km}>
            {formatKilometres(motorcycle.odometerKm)}
          </Text>
          <Text style={styles.unit}>KM</Text>
        </View>
        <HudIconButton icon="pencil-outline" label={`Editar ${name}`} size={44} onPress={onEdit} />
      </View>
    </View>
  );
}

const TAB_LABELS: Record<DetailTab, string> = { maintenance: 'Mantenimiento', fuel: 'Repostajes' };

/** Mantenimiento | Repostajes: two HUD blocks, the selected one filled in orange (Figma). */
export function DetailTabs({ tab, onChange }: { tab: DetailTab; onChange: (tab: DetailTab) => void }) {
  return (
    <View accessibilityRole="tablist" style={styles.tabs}>
      {(['maintenance', 'fuel'] as const).map((item) => {
        const selected = item === tab;
        return (
          <Pressable
            key={item}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(item)}
            style={({ pressed }) => [styles.tab, pressed && styles.pressed]}
          >
            <HudPanel
              corners={['br']}
              cut={10}
              fill={selected ? colors.primary : colors.panel}
              borderColor={selected ? colors.primary : colors.border}
              style={styles.tabShape}
            >
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[styles.tabText, selected && styles.tabTextSelected]}>
                {TAB_LABELS[item]}
              </Text>
            </HudPanel>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  brand: { flex: 1, color: colors.textMuted, fontFamily: fonts.mono, fontSize: 12, letterSpacing: 0.8 },
  odometer: { flexDirection: 'row', alignItems: 'baseline', gap: 4, maxWidth: '50%' },
  km: { flexShrink: 1, paddingRight: 2, color: colors.data, fontFamily: fonts.figures, fontSize: 30 },
  unit: { color: colors.textMuted, fontFamily: fonts.mono, fontSize: 12 },
  tabs: { flexDirection: 'row', gap: 12 },
  tab: { flex: 1 },
  tabShape: { minHeight: MIN_TOUCH_SIZE + 4, justifyContent: 'center', paddingHorizontal: 14 },
  tabText: { color: colors.text, fontSize: 16, fontWeight: '600' },
  tabTextSelected: { color: colors.onPrimary, fontWeight: '700' },
  pressed: { opacity: 0.75 },
});

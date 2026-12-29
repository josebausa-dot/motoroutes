import { useEffect, useRef, type ComponentRef } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { inputMaxFontScale, Text } from '../../../components/Text';
import type { PointField } from './plannerShared';
import { logPlanner } from './useRouteLineFolding';
import { colors, fonts, fontWeights } from '../../../shared/theme';

interface PlannerFieldsProps {
  originText: string;
  destinationText: string;
  selecting: PointField;
  searchingField: PointField | null;
  canUseGps: boolean;
  onFocus: (field: PointField) => void;
  onChangeText: (field: PointField, text: string) => void;
  onSubmit: (field: PointField) => void;
  onUseGps: () => void;
  /** Compact layout: the label sits left of the text, so each field is a single 44 pt line. */
  compact?: boolean;
}

const fields: { field: PointField; label: string; accessibilityLabel: string; placeholder: string; searching: string }[] = [
  { field: 'origin', label: 'ORIGEN', accessibilityLabel: 'Origen', placeholder: 'Dirección o lat, lon', searching: 'Buscando origen' },
  { field: 'destination', label: 'DESTINO', accessibilityLabel: 'Destino', placeholder: 'Dirección, mapa o lat, lon', searching: 'Buscando destino' },
];

/**
 * Origen and Destino (Figma "Planificar · Origen y destino"): two HUD rows with
 * a mono label, for an address, coordinates or a tap on the map. Origen has the
 * GPS button; Destino, search. The one being chosen on the map has an orange label.
 */
export function PlannerFields(props: PlannerFieldsProps) {
  useEffect(() => {
    logPlanner('montados los dos campos (Origen y Destino)');
    return () => logPlanner('desmontados los dos campos');
  }, []);
  const inputs = {
    origin: useRef<ComponentRef<typeof TextInput>>(null),
    destination: useRef<ComponentRef<typeof TextInput>>(null),
  };

  const renderAction = (field: PointField, searching: string) => {
    if (props.searchingField === field) {
      return <ActivityIndicator accessibilityLabel={searching} size="small" color={colors.primary} style={styles.action} />;
    }
    return field === 'origin' ? (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Usar mi ubicación actual"
        disabled={!props.canUseGps}
        onPress={props.onUseGps}
        style={({ pressed }) => [styles.action, (!props.canUseGps || pressed) && styles.dimmed]}
      >
        <Ionicons name="locate" size={22} color={colors.primary} />
      </Pressable>
    ) : (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Buscar destino"
        onPress={() => props.onSubmit('destination')}
        style={({ pressed }) => [styles.action, pressed && styles.dimmed]}
      >
        <Ionicons name="search" size={22} color={colors.textMuted} />
      </Pressable>
    );
  };

  return (
    <View style={styles.card}>
      {fields.map(({ field, label, accessibilityLabel, placeholder, searching }, index) => {
        const selected = props.selecting === field;
        return (
          <View key={field} style={[styles.row, index === 0 && styles.rowDivider]}>
            {/* The whole text column opens the keyboard, not only the line of text inside it. */}
            <Pressable
              accessible={false}
              onPress={() => inputs[field].current?.focus()}
              style={[styles.text, props.compact && styles.textInline]}
            >
              <Text numberOfLines={1} style={[styles.label, props.compact && styles.labelInline, selected && styles.labelSelected]}>
                {label}
              </Text>
              <TextInput
                maxFontSizeMultiplier={inputMaxFontScale()}
                ref={inputs[field]}
                accessibilityLabel={accessibilityLabel}
                selectTextOnFocus
                value={field === 'origin' ? props.originText : props.destinationText}
                onFocus={() => props.onFocus(field)}
                onChangeText={(text) => props.onChangeText(field, text)}
                onSubmitEditing={() => props.onSubmit(field)}
                placeholder={placeholder}
                placeholderTextColor={colors.textSubtle}
                returnKeyType="search"
                style={[styles.input, props.compact && styles.inputCompact]}
              />
            </Pressable>
            {renderAction(field, searching)}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingRight: 0 },
  rowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.metal },
  text: { flex: 1, minWidth: 0, paddingVertical: 6 },
  textInline: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 0, minHeight: 44 },
  label: { color: colors.textMuted, fontFamily: fonts.mono, fontSize: 11, letterSpacing: 0.8 },
  // The field being chosen on the map has its label in orange.
  labelSelected: { color: colors.primaryText },
  labelInline: { width: 64 },
  /** Fills the rest of the column under the label, so any tap there lands on the input. */
  input: {
    flexGrow: 1,
    minHeight: 28,
    color: colors.text,
    fontSize: 17,
    fontWeight: fontWeights.bold,
    paddingHorizontal: 0,
    paddingVertical: 2,
    textAlignVertical: 'center',
  },
  inputCompact: { flex: 1, fontSize: 16 },
  action: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  dimmed: { opacity: 0.45 },
});

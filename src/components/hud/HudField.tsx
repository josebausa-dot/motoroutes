import { createContext, useContext, type ReactNode } from 'react';
import { StyleSheet, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';
import { inputMaxFontScale, Text } from '../Text';
import { colors, fonts } from '../../shared/theme';
import { HudPanel } from './HudPanel';

interface HudFieldBoxProps {
  /** Shown in mono capitals over the content. */
  label: string;
  /** Small lime text on the right of the label ("cerca de ti"). */
  note?: string | null;
  /** The label in lime: a notice that tells a state ("EN USO", "PRIVACIDAD"). */
  tone?: 'muted' | 'data';
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * A form box (Figma "Nueva quedada", "Editar moto", "Repostar"): a panel with the
 * top-right corner cut, the label in mono and the content under it.
 */
export function HudFieldBox({ label, note, tone = 'muted', children, style, testID }: HudFieldBoxProps) {
  return (
    <HudPanel testID={testID} corners={['tr']} cut={10} style={[styles.box, style]}>
      <View style={styles.labelRow}>
        <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={[styles.label, tone === 'data' && styles.dataLabel]}>{label}</Text>
        {note ? <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={styles.note}>{note}</Text> : null}
      </View>
      {children}
    </HudPanel>
  );
}

/** True for the fields inside a HudFieldRow. */
const InFieldRow = createContext(false);

/**
 * The width share of a field. Side by side (HudFieldRow), every field takes an
 * equal part. Stacked, a field takes its own height: with flex: 1 a field in a
 * card that does not scroll ("Guardar ruta") shrank to its padding, on iPhone
 * (build 7) and on Android, and the text drew outside it, under the buttons.
 */
function useFieldFlex() {
  return useContext(InFieldRow) ? styles.flexible : null;
}

interface HudFieldProps extends TextInputProps {
  label: string;
  note?: string | null;
  /** Width and flex of the box (the `style` prop goes to the input). */
  boxStyle?: StyleProp<ViewStyle>;
}

/** A text field in its box; VoiceOver reads the label unless another is given. */
export function HudField({ label, note, boxStyle, style, accessibilityLabel, ...input }: HudFieldProps) {
  const flex = useFieldFlex();
  return (
    <HudFieldBox label={label} note={note} style={[styles.fieldBox, flex, boxStyle]}>
      <TextInput
        maxFontSizeMultiplier={inputMaxFontScale()}
        accessibilityLabel={accessibilityLabel ?? label}
        placeholderTextColor={colors.textSubtle}
        selectionColor={colors.primary}
        style={[styles.input, style]}
        {...input}
      />
    </HudFieldBox>
  );
}

/** A read-only value laid out like a field (the € per litre, calculated). */
export function HudFieldValue({ label, value }: { label: string; value: string }) {
  const flex = useFieldFlex();
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} style={flex}>
      <HudFieldBox label={label} style={[styles.fieldBox, flex]}>
        <Text style={[styles.input, styles.value]}>{value}</Text>
      </HudFieldBox>
    </View>
  );
}

/** Two boxes side by side. */
export function HudFieldRow({ children }: { children: ReactNode }) {
  return (
    <InFieldRow.Provider value>
      <View style={styles.row}>{children}</View>
    </InFieldRow.Provider>
  );
}

/** Smallest height of a field box: padding, the label and one line of the input. */
export const FIELD_MIN_HEIGHT = 73;

const styles = StyleSheet.create({
  box: { gap: 4, paddingHorizontal: 12, paddingTop: 10, paddingBottom: 4 },
  flexible: { flex: 1, minWidth: 0 },
  // Never a line: room for the label and one line of text (10 + 15 + 4 + 40 + 4),
  // whatever flex does.
  fieldBox: { minHeight: FIELD_MIN_HEIGHT },
  labelRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  label: { flexShrink: 1, color: colors.textMuted, fontFamily: fonts.mono, fontSize: 11, letterSpacing: 0.8, textTransform: 'uppercase' },
  dataLabel: { color: colors.data },
  note: { color: colors.data, fontFamily: fonts.mono, fontSize: 11 },
  input: { minHeight: 40, color: colors.text, fontSize: 18, fontWeight: '600', paddingVertical: 6 },
  value: { color: colors.textMuted, textAlignVertical: 'center', paddingVertical: 8 },
  row: { flexDirection: 'row', gap: 12 },
});

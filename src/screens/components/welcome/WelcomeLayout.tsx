import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../../components/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HudButton } from '../../../components/hud/HudButton';
import { HudHeader } from '../../../components/hud/HudHeader';
import { HudPanel } from '../../../components/hud/HudPanel';
import { colors, fonts } from '../../../shared/theme';
import { useCompactLayout } from '../../../hooks/useCompactLayout';

export const WELCOME_MARGIN = 16;

interface WelcomeLayoutProps {
  /** Module title ("MOTOROUTES", "UBICACIÓN"…) and the rest of its label ("BIENVENIDA"). */
  title: string;
  section: string;
  /** Progress bar; null when only one screen is shown (the safety notice after an update). */
  progress: { step: number; total: number } | null;
  children: ReactNode;
  footer: ReactNode;
}

/**
 * Common frame of every welcome screen (Figma "Bienvenida", "Permiso de
 * ubicación", "Seguridad", "Primera moto"): the module header, the progress in
 * segments, the content and the buttons at the bottom.
 */
export function WelcomeLayout({ title, section, progress, children, footer }: WelcomeLayoutProps) {
  const compact = useCompactLayout();
  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.header}>
        <HudHeader title={title} code="ON" section={section} compact={compact} />
        {progress ? (
          <View
            accessible
            accessibilityLabel={`Paso ${progress.step + 1} de ${progress.total}`}
            style={styles.progress}
          >
            {Array.from({ length: progress.total }, (_, index) => (
              <View key={index} testID="welcome-dot" style={[styles.segment, index <= progress.step && styles.segmentDone]} />
            ))}
          </View>
        ) : null}
      </View>
      <View style={styles.content}>{children}</View>
      <View style={styles.footer}>{footer}</View>
    </SafeAreaView>
  );
}

interface ButtonProps {
  label: string;
  onPress: () => void;
  busy?: boolean;
  accessibilityLabel?: string;
  trailingIcon?: 'arrow-top-right';
}

/** The orange HUD button across the whole width. */
export function WelcomePrimaryButton({ label, onPress, busy = false, accessibilityLabel, trailingIcon }: ButtonProps) {
  return <HudButton label={label} accessibilityLabel={accessibilityLabel} busy={busy} trailingIcon={trailingIcon} onPress={onPress} />;
}

/** The secondary HUD button under the main one ("Ahora no", "Lo haré más tarde"). */
export function WelcomeTextButton({ label, onPress, busy = false }: ButtonProps) {
  return <HudButton label={label} variant="secondary" disabled={busy} height={48} onPress={onPress} />;
}

/** "01  Graba con el móvil…": a number in lime and the text (Figma). */
export function WelcomeRow({ index, title, detail, boxed = false }: { index: number; title: string; detail?: string; boxed?: boolean }) {
  const number = String(index + 1).padStart(2, '0');
  const texts = (
    <View style={styles.rowTexts}>
      <Text style={styles.rowTitle}>{title}</Text>
      {detail ? <Text style={styles.rowDetail}>{detail}</Text> : null}
    </View>
  );
  if (!boxed) {
    return (
      <View style={styles.line}>
        <Text accessibilityElementsHidden importantForAccessibility="no" style={styles.lineNumber}>{number}</Text>
        {texts}
      </View>
    );
  }
  return (
    <HudPanel corners={['tr', 'bl']} cut={12} style={styles.boxed}>
      <Text accessibilityElementsHidden importantForAccessibility="no" style={styles.boxNumber}>{number}</Text>
      {texts}
    </HudPanel>
  );
}

export const welcomeText = StyleSheet.create({
  // Italic letters lean right: a little room so the last one is not clipped.
  title: { paddingRight: 6, color: colors.title, fontFamily: fonts.figures, fontSize: 34, lineHeight: 40 },
  body: { color: colors.textMuted, fontSize: 16, lineHeight: 22 },
});

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { gap: 10, paddingHorizontal: WELCOME_MARGIN, paddingTop: 8 },
  progress: { flexDirection: 'row', gap: 6 },
  segment: { flex: 1, height: 3, backgroundColor: colors.metal },
  segmentDone: { backgroundColor: colors.primary },
  content: { flex: 1, paddingHorizontal: WELCOME_MARGIN, paddingTop: 12 },
  footer: { gap: 10, paddingHorizontal: WELCOME_MARGIN, paddingTop: 12, paddingBottom: 16 },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    minHeight: 44,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.metal,
  },
  lineNumber: { width: 22, color: colors.data, fontFamily: fonts.mono, fontSize: 11 },
  boxed: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 14, paddingVertical: 12 },
  boxNumber: { width: 36, paddingRight: 2, color: colors.data, fontFamily: fonts.figures, fontSize: 28 },
  rowTexts: { flex: 1, minWidth: 0, gap: 2 },
  rowTitle: { color: colors.text, fontSize: 16, fontWeight: '600' },
  rowDetail: { color: colors.textMuted, fontSize: 13 },
});

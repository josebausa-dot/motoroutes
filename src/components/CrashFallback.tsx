import { StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { HudButton, HudLabel } from './hud';
import { colors, fonts, fontSizes, spacing } from '../shared/theme';

/**
 * Shown by Sentry's ErrorBoundary when a screen crashes, instead of a blank app.
 * The ride being recorded is already safe in SQLite (P1.2), so retrying loses nothing.
 */
export default function CrashFallback({ resetError }: { resetError: () => void }) {
  return (
    <View style={styles.screen}>
      <HudLabel code="!!" text="SISTEMA / ERROR" />
      <Text accessibilityRole="header" numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.7} style={styles.title}>Algo ha fallado</Text>
      <Text style={styles.body}>
        La app ha tenido un error inesperado. Tus salidas guardadas y la que estés grabando
        siguen en el móvil. Pulsa reintentar para volver a la app.
      </Text>
      <HudButton label="REINTENTAR" icon="refresh" onPress={resetError} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    justifyContent: 'center',
    gap: spacing.lg,
    padding: spacing.xxl,
    backgroundColor: colors.background,
  },
  title: { color: colors.title, fontFamily: fonts.display, fontSize: 36, textTransform: 'uppercase' },
  body: { color: colors.textMuted, fontSize: fontSizes.md, lineHeight: 22 },
});

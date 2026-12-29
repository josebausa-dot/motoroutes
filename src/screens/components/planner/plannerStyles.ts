import { StyleSheet } from 'react-native';
import { colors, fonts } from '../../../shared/theme';

/** Styles shared by the Planificar screen and its dialogs. */
export const plannerStyles = StyleSheet.create({
  actions: { flexDirection: 'row', gap: 8 },
  actionButton: { flex: 1 },
  statusText: { color: colors.textMuted, fontSize: 14 },
  errorRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  errorText: { flex: 1, color: colors.dangerText, fontSize: 13 },
  retry: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
  retryText: { color: colors.primary, fontFamily: fonts.mono, fontSize: 12, letterSpacing: 0.8, textTransform: 'uppercase' },
  notice: { color: colors.warningText, fontSize: 11 },
  modalBackdrop: { flex: 1, backgroundColor: colors.backdrop, justifyContent: 'center', padding: 20 },
  modalDescription: { color: colors.textMuted, fontSize: 13, lineHeight: 19 },
});

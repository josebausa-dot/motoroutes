import { StyleSheet } from 'react-native';
import { colors } from '../../../shared/theme';

/** Styles shared by the Salida screen and its dialogs. */
export const trackerStyles = StyleSheet.create({
  disabledButton: {
    opacity: 0.45,
  },
  pressedButton: {
    opacity: 0.75,
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'center',
    backgroundColor: colors.backdrop,
    paddingHorizontal: 18,
  },
  modalSafeArea: {
    maxHeight: '92%',
    justifyContent: 'center',
  },
  errorBanner: {
    borderWidth: 1,
    borderColor: colors.warningBorder,
    backgroundColor: colors.warningSurface,
    paddingHorizontal: 14,
    paddingVertical: 11,
    color: colors.warningText,
    fontSize: 15,
    lineHeight: 20,
  },
});

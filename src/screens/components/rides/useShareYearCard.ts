import * as Sharing from 'expo-sharing';
import { type ComponentRef, useCallback, useRef, useState } from 'react';
import { PixelRatio, type View } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import { canSaveToGallery, saveImageToGallery } from '../../../services/gallery/saveToGallery';

/** The shared image: 4:5, as an Instagram post, and fine on WhatsApp. */
export const SHARE_IMAGE = { width: 1080, height: 1350 } as const;

/**
 * The card drawn for the image, in pt: exactly 1080 px wide on this screen, so
 * the capture is not stretched from a smaller card (blurry on an iPhone SE).
 */
export function shareCardWidth(pixelRatio: number = PixelRatio.get()): number {
  return SHARE_IMAGE.width / pixelRatio;
}

/** What the image is for: the share sheet, or the gallery (Android 11 and later). */
type ImageAction = 'share' | 'save';

type ImageState =
  | { phase: 'idle'; saved: boolean }
  | { phase: 'preparing'; action: ImageAction }
  | { phase: 'error'; action: ImageAction };

const ERRORS: Record<ImageAction, string> = {
  share: 'No se pudo preparar la imagen. Inténtalo de nuevo.',
  save: 'No se pudo guardar la imagen. Inténtalo de nuevo.',
};

/**
 * COMPARTIR IMAGEN and GUARDAR EN GALERÍA: the screen draws a second card,
 * hidden, at the image size; once laid out it is captured as a PNG and either
 * the system share sheet opens (WhatsApp, Instagram, Fotos…) or, on Android, it
 * goes to the gallery. Nothing goes anywhere else.
 */
export function useShareYearCard(year: number) {
  const cardRef = useRef<ComponentRef<typeof View>>(null);
  const [state, setState] = useState<ImageState>({ phase: 'idle', saved: false });
  // A second layout of the same copy must not capture twice.
  const capturing = useRef(false);

  const share = useCallback(() => setState({ phase: 'preparing', action: 'share' }), []);
  const save = useCallback(() => setState({ phase: 'preparing', action: 'save' }), []);
  const action = state.phase === 'idle' ? null : state.action;

  /** Called by the hidden copy once it is laid out. */
  const onCardReady = useCallback(async () => {
    if (capturing.current || action === null) return;
    capturing.current = true;
    try {
      if (!cardRef.current) throw new Error('no_card');
      if (action === 'share' && !(await Sharing.isAvailableAsync())) throw new Error('unavailable');
      const uri = await captureRef(cardRef, {
        format: 'png',
        quality: 1,
        result: 'tmpfile',
        width: SHARE_IMAGE.width,
        height: SHARE_IMAGE.height,
        fileName: `motoroutes-resumen-${year}`,
      });
      if (action === 'save') {
        await saveImageToGallery(uri);
        setState({ phase: 'idle', saved: true });
      } else {
        setState({ phase: 'idle', saved: false });
        await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: `Resumen ${year}` });
      }
    } catch {
      setState({ phase: 'error', action });
    } finally {
      capturing.current = false;
    }
  }, [action, year]);

  return {
    cardRef,
    /** The hidden copy is only drawn while the image is being prepared. */
    preparing: state.phase === 'preparing',
    /** Which button is busy. */
    action: state.phase === 'preparing' ? state.action : null,
    error: state.phase === 'error' ? ERRORS[state.action] : null,
    notice: state.phase === 'idle' && state.saved ? 'Imagen guardada en la galería.' : null,
    share,
    /** Only on Android 11 and later; null elsewhere, so the button is not shown. */
    save: canSaveToGallery() ? save : null,
    onCardReady,
  };
}

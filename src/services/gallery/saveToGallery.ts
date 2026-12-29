/**
 * GUARDAR EN GALERÍA, iPhone version: nothing here. On the iPhone the share
 * sheet already offers «Guardar imagen», and expo-media-library is not even
 * linked on iOS (package.json → expo.autolinking.ios.exclude), so this file
 * must never import it. The Android version is saveToGallery.android.ts.
 */

export function canSaveToGallery(): boolean {
  return false;
}

export async function saveImageToGallery(_fileUri: string): Promise<void> {
  throw new Error('gallery_unavailable');
}

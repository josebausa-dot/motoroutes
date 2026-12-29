import { Asset } from 'expo-media-library';
import { Platform } from 'react-native';

/**
 * GUARDAR EN GALERÍA, Android version. From Android 11 (API 30) an app may add
 * its own images to the gallery (MediaStore) without any permission, and that
 * is what `Asset.create` does there. On Android 7 to 10 it needs
 * WRITE_EXTERNAL_STORAGE, which the app never asks for (it is in
 * blockedPermissions, with every photo permission): there the button is not
 * shown and COMPARTIR IMAGEN remains.
 */
const FIRST_API_WITHOUT_PERMISSION = 30;

export function canSaveToGallery(): boolean {
  return typeof Platform.Version === 'number' && Platform.Version >= FIRST_API_WITHOUT_PERMISSION;
}

/** Adds a PNG (a file:/// URI with its extension) to the gallery, in Pictures. */
export async function saveImageToGallery(fileUri: string): Promise<void> {
  if (!canSaveToGallery()) throw new Error('gallery_unavailable');
  await Asset.create(fileUri);
}

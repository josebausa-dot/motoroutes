/**
 * Google sign-in, iPhone version: the iPhone signs in with Apple, so there is
 * nothing here and the Google library is never loaded (it is not even linked on
 * iOS, see react-native.config.js). The Android version is googleSignIn.android.ts.
 */

/** What Google returns: the token for Supabase and the name, if Google gives one. */
export interface GoogleIdentity {
  idToken: string;
  name: string | null;
}

export function isGoogleSignInConfigured(): boolean {
  return false;
}

/** Signs in with Google with this nonce's SHA-256; null if the rider cancelled. */
export async function requestGoogleIdentity(_hashedNonce: string): Promise<GoogleIdentity | null> {
  throw new Error('Google sign-in is Android only.');
}

export async function signOutOfGoogle(): Promise<void> {
  // Nothing on iPhone.
}

/** Removes MotoRoutes' access to this Google account (by its email or Google id). */
export async function revokeGoogleAccess(_emailOrId: string): Promise<void> {
  // Nothing on iPhone.
}

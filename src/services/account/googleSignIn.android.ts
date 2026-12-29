import {
  GoogleOneTapSignIn,
  isCancelledResponse,
  isErrorWithCode,
  isNoSavedCredentialFoundResponse,
  isSuccessResponse,
  statusCodes,
  type OneTapResponse,
} from 'react-native-nitro-google-signin';
import type { GoogleIdentity } from './googleSignIn';

export type { GoogleIdentity } from './googleSignIn';

/** The Web OAuth client ID (public, not a secret): Google issues the token for it and Supabase checks it. */
const WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim() ?? '';

export function isGoogleSignInConfigured(): boolean {
  return WEB_CLIENT_ID.length > 0;
}

/**
 * Sign in with Google through Android's Credential Manager. Google puts this
 * SHA-256 nonce in the token; Supabase gets the raw one and checks it. First the
 * accounts already used here, then any account on the phone, then Google's own
 * sign-in. Returns null if the rider cancelled.
 */
export async function requestGoogleIdentity(hashedNonce: string): Promise<GoogleIdentity | null> {
  GoogleOneTapSignIn.configure({ webClientId: WEB_CLIENT_ID, nonce: hashedNonce });
  try {
    await GoogleOneTapSignIn.checkPlayServices();
    let response: OneTapResponse = await GoogleOneTapSignIn.signIn();
    if (isNoSavedCredentialFoundResponse(response)) response = await GoogleOneTapSignIn.createAccount();
    if (isNoSavedCredentialFoundResponse(response)) response = await GoogleOneTapSignIn.presentExplicitSignIn();
    if (isCancelledResponse(response) || !isSuccessResponse(response)) return null;
    return { idToken: response.data.idToken, name: response.data.user.name };
  } catch (error) {
    if (isErrorWithCode(error) && error.code === statusCodes.SIGN_IN_CANCELLED) return null;
    throw error;
  }
}

/** Forgets the Google account chosen here, so the next sign-in asks again. */
export async function signOutOfGoogle(): Promise<void> {
  await GoogleOneTapSignIn.signOut();
}

/** When the account is deleted: removes MotoRoutes' access to this Google account (by its email or Google id). */
export async function revokeGoogleAccess(emailOrId: string): Promise<void> {
  await GoogleOneTapSignIn.revokeAccess(emailOrId);
}

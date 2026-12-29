import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';
import { getSupabase } from '../supabase/supabaseClient';
import { isGoogleSignInConfigured, requestGoogleIdentity, revokeGoogleAccess, signOutOfGoogle } from './googleSignIn';

/** What other riders will see in a group ride: the name, and its initial on the avatar. */
export interface Profile {
  id: string;
  displayName: string;
}

export const DISPLAY_NAME_MAX = 40;
/** When Apple does not give a name (it only does the first time, and the rider may hide it). */
export const DEFAULT_DISPLAY_NAME = 'Motero';

export class AccountError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'AccountError';
  }
}

const NOT_CONFIGURED = 'Las cuentas no están disponibles en esta versión.';
const NETWORK = 'No se pudo conectar. Comprueba tu conexión y vuelve a intentarlo.';

function client() {
  const supabase = getSupabase();
  if (!supabase) throw new AccountError(NOT_CONFIGURED);
  return supabase;
}

/** The name as it will be stored: spaces tidied, 1 to 40 characters, no control characters; null if not valid. */
export function cleanDisplayName(text: string): string | null {
  const tidy = text.replace(/[\u0000-\u001F\u007F]/g, '').replace(/\s+/g, ' ').trim();
  const length = Array.from(tidy).length;
  return length >= 1 && length <= DISPLAY_NAME_MAX ? tidy : null;
}

/** "J" for "José": the first letter in capitals, for the avatar. */
export function avatarInitial(name: string): string {
  const first = Array.from(name.trim())[0];
  return first ? first.toLocaleUpperCase('es') : '?';
}

function isProfileRow(value: unknown): value is { id: string; display_name: string } {
  if (typeof value !== 'object' || value === null) return false;
  const row = value as Record<string, unknown>;
  return typeof row.id === 'string' && row.id.length > 0 && typeof row.display_name === 'string';
}

function toProfile(row: unknown): Profile {
  if (!isProfileRow(row)) throw new AccountError('El perfil recibido no es válido.');
  return { id: row.id, displayName: cleanDisplayName(row.display_name) ?? DEFAULT_DISPLAY_NAME };
}

function isCanceled(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'ERR_REQUEST_CANCELED';
}

/** Sign in with Apple is offered only where iOS supports it. */
export function isAppleSignInAvailable(): Promise<boolean> {
  return getSupabase() ? AppleAuthentication.isAvailableAsync() : Promise.resolve(false);
}

/** Whether this phone can sign in: with Apple on iPhone, with Google on Android. */
export function isSignInAvailable(): Promise<boolean> {
  if (Platform.OS === 'android') return Promise.resolve(!!getSupabase() && isGoogleSignInConfigured());
  return isAppleSignInAvailable();
}

/** A random nonce for Supabase and its SHA-256 for Apple or Google, so the token cannot be replayed. */
async function makeNonce(): Promise<{ raw: string; hashed: string }> {
  const raw = Array.from(Crypto.getRandomBytes(32), (byte) => byte.toString(16).padStart(2, '0')).join('');
  return { raw, hashed: await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, raw) };
}

/** The signed-in user's id, or null. Read from the Keychain, no network. */
export async function currentUserId(): Promise<string | null> {
  const supabase = getSupabase();
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.user.id ?? null;
}

/**
 * Sign in with Apple, then with that token in Supabase. A random nonce goes to
 * Supabase and its SHA-256 to Apple, so the token cannot be replayed. Only the
 * name is asked for, not the email. Returns null if the rider cancelled.
 */
export async function signInWithApple(): Promise<Profile | null> {
  const supabase = client();
  const { raw: rawNonce, hashed: hashedNonce } = await makeNonce();
  let credential: AppleAuthentication.AppleAuthenticationCredential;
  try {
    credential = await AppleAuthentication.signInAsync({
      requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME],
      nonce: hashedNonce,
    });
  } catch (error) {
    if (isCanceled(error)) return null;
    throw new AccountError('No se pudo iniciar sesión con Apple.', { cause: error });
  }
  if (!credential.identityToken) throw new AccountError('Apple no devolvió la identificación. Vuelve a intentarlo.');

  const { data, error } = await supabase.auth.signInWithIdToken({ provider: 'apple', token: credential.identityToken, nonce: rawNonce });
  if (error || !data.user) throw new AccountError(NETWORK, { cause: error });

  // Apple sends the name only the first time: keep it as the default name.
  const appleName = [credential.fullName?.givenName, credential.fullName?.familyName].filter(Boolean).join(' ');
  return ensureProfile(data.user.id, cleanDisplayName(appleName));
}

/**
 * Android: sign in with Google, then with that token in Supabase (the same
 * nonce scheme as Apple). Google gives the name; the email stays in Supabase's
 * sign-in record and is not shown to other riders. Returns null if cancelled.
 */
export async function signInWithGoogle(): Promise<Profile | null> {
  const supabase = client();
  const { raw: rawNonce, hashed: hashedNonce } = await makeNonce();
  let identity: Awaited<ReturnType<typeof requestGoogleIdentity>>;
  try {
    identity = await requestGoogleIdentity(hashedNonce);
  } catch (error) {
    throw new AccountError('No se pudo iniciar sesión con Google.', { cause: error });
  }
  if (!identity) return null;

  const { data, error } = await supabase.auth.signInWithIdToken({ provider: 'google', token: identity.idToken, nonce: rawNonce });
  if (error || !data.user) throw new AccountError(NETWORK, { cause: error });
  return ensureProfile(data.user.id, cleanDisplayName(identity.name ?? ''));
}

/** The profile, created with Apple's or Google's name (or "Motero") if this is the first sign-in. */
async function ensureProfile(userId: string, appleName: string | null): Promise<Profile> {
  const existing = await getProfile(userId);
  if (existing) return existing;
  const { data, error } = await client()
    .from('profiles')
    .insert({ id: userId, display_name: appleName ?? DEFAULT_DISPLAY_NAME })
    .select('id, display_name')
    .single();
  if (error) throw new AccountError(NETWORK, { cause: error });
  return toProfile(data);
}

export async function getProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await client().from('profiles').select('id, display_name').eq('id', userId).maybeSingle();
  if (error) throw new AccountError(NETWORK, { cause: error });
  return data === null ? null : toProfile(data);
}

export async function updateDisplayName(userId: string, text: string): Promise<Profile> {
  const name = cleanDisplayName(text);
  if (!name) throw new AccountError(`El nombre debe tener entre 1 y ${DISPLAY_NAME_MAX} caracteres.`);
  const { data, error } = await client()
    .from('profiles')
    .update({ display_name: name })
    .eq('id', userId)
    .select('id, display_name')
    .single();
  if (error) throw new AccountError(NETWORK, { cause: error });
  return toProfile(data);
}

/** Signs out on this phone only; works without network. On Android, Google forgets the chosen account too. */
export async function signOut(): Promise<void> {
  await client().auth.signOut({ scope: 'local' });
  if (Platform.OS === 'android') await signOutOfGoogle().catch(() => undefined);
}

/**
 * Deletes the account and its data from the server. Apple asks for its
 * access to be revoked too: the rider confirms with Apple once more (that
 * gives a one-time code), and the delete-account function revokes it with
 * the app's Apple key, which never leaves the server, then deletes the user.
 * Returns false if the rider cancelled the Apple sheet.
 */
export async function deleteAccount(): Promise<boolean> {
  if (Platform.OS === 'android') return deleteGoogleAccount();
  const supabase = client();
  let credential: AppleAuthentication.AppleAuthenticationCredential;
  try {
    credential = await AppleAuthentication.signInAsync({ requestedScopes: [] });
  } catch (error) {
    if (isCanceled(error)) return false;
    throw new AccountError('No se pudo confirmar con Apple.', { cause: error });
  }
  if (!credential.authorizationCode) throw new AccountError('Apple no devolvió la confirmación. Vuelve a intentarlo.');

  const { error } = await supabase.functions.invoke('delete-account', { body: { authorizationCode: credential.authorizationCode } });
  if (error) throw new AccountError('No se pudo borrar la cuenta. Comprueba tu conexión y vuelve a intentarlo.', { cause: error });
  await supabase.auth.signOut({ scope: 'local' });
  return true;
}

/** The Google account behind the session (email, or Google's id), to revoke its access. */
function googleAccountHint(user: { email?: string; identities?: { provider: string; identity_data?: Record<string, unknown> }[] }): string | null {
  const identity = user.identities?.find((item) => item.provider === 'google');
  const sub = identity?.identity_data?.sub;
  const email = identity?.identity_data?.email ?? user.email;
  if (typeof email === 'string' && email.length > 0) return email;
  return typeof sub === 'string' && sub.length > 0 ? sub : null;
}

/**
 * Android (Google account): no second confirmation with Google; the
 * delete-account function deletes the user (it asks for Apple's code only if
 * the account also has Apple). Then MotoRoutes' access to the Google account
 * is revoked here, best effort: the account is already gone if that fails.
 */
async function deleteGoogleAccount(): Promise<boolean> {
  const supabase = client();
  const { data } = await supabase.auth.getSession();
  const hint = data.session ? googleAccountHint(data.session.user) : null;
  const { error } = await supabase.functions.invoke('delete-account', { body: {} });
  if (error) throw new AccountError('No se pudo borrar la cuenta. Comprueba tu conexión y vuelve a intentarlo.', { cause: error });
  await supabase.auth.signOut({ scope: 'local' });
  if (hint) await revokeGoogleAccess(hint).catch(() => undefined);
  await signOutOfGoogle().catch(() => undefined);
  return true;
}

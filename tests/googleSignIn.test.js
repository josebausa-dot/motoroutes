import { Platform } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { clientMock, createFakeSupabase } from './helpers/accountMocks';
import * as googleSignIn from '../src/services/account/googleSignIn';
import * as AppleAuthentication from 'expo-apple-authentication';
import { deleteAccount, isSignInAvailable, signInWithGoogle, signOut } from '../src/services/account/accountService';
import { resetAccountForTests } from '../src/hooks/useAccount';
import GroupRidesScreen from '../src/screens/GroupRidesScreen';

jest.mock('@react-navigation/native', () => ({
  useFocusEffect: (effect) => require('react').useEffect(effect, [effect]),
}));
jest.mock('@react-native-async-storage/async-storage', () => require('./helpers/memoryStorage').asyncStorageMock);
jest.mock('expo-apple-authentication', () => require('./helpers/accountMocks').appleMock);
jest.mock('expo-crypto', () => require('./helpers/accountMocks').cryptoMock);
jest.mock('../src/services/supabase/supabaseClient', () => require('./helpers/accountMocks').clientMock);
// The Android module (googleSignIn.android.ts) talks to Google's library; here, a stand-in.
jest.mock('../src/services/account/googleSignIn', () => ({
  isGoogleSignInConfigured: jest.fn(() => true),
  requestGoogleIdentity: jest.fn(),
  signOutOfGoogle: jest.fn(async () => undefined),
  revokeGoogleAccess: jest.fn(async () => undefined),
}));

let supabase;
const navigation = { navigate: jest.fn(), setParams: jest.fn() };

beforeEach(() => {
  jest.clearAllMocks();
  jest.replaceProperty(Platform, 'OS', 'android');
  resetAccountForTests();
  supabase = createFakeSupabase();
  clientMock.getSupabase.mockReturnValue(supabase);
  googleSignIn.isGoogleSignInConfigured.mockReturnValue(true);
});

afterEach(() => jest.restoreAllMocks());

describe('Google on Android', () => {
  test('Google gets the SHA-256 of the nonce and Supabase the nonce itself; the profile takes Google\'s name', async () => {
    googleSignIn.requestGoogleIdentity.mockResolvedValue({ idToken: 'google-id-token', name: 'Ana López' });
    const profile = await signInWithGoogle();

    const rawNonce = 'ab'.repeat(32);
    expect(googleSignIn.requestGoogleIdentity).toHaveBeenCalledWith(`sha256(${rawNonce})`);
    expect(supabase.auth.signInWithIdToken).toHaveBeenCalledWith({ provider: 'google', token: 'google-id-token', nonce: rawNonce });
    expect(profile).toEqual({ id: 'user-1', displayName: 'Ana López' });
  });

  test('without a name from Google the rider is "Motero"; cancelling signs in nothing', async () => {
    googleSignIn.requestGoogleIdentity.mockResolvedValueOnce({ idToken: 'google-id-token', name: null });
    expect(await signInWithGoogle()).toEqual({ id: 'user-1', displayName: 'Motero' });

    supabase.auth.signInWithIdToken.mockClear();
    googleSignIn.requestGoogleIdentity.mockResolvedValueOnce(null);
    expect(await signInWithGoogle()).toBeNull();
    expect(supabase.auth.signInWithIdToken).not.toHaveBeenCalled();
  });

  test('a Google failure becomes a message in Spanish', async () => {
    googleSignIn.requestGoogleIdentity.mockRejectedValue(new Error('DEVELOPER_ERROR'));
    await expect(signInWithGoogle()).rejects.toThrow('No se pudo iniciar sesión con Google.');
  });

  test('available only with Supabase and the Web client ID; signing out forgets the Google account too', async () => {
    expect(await isSignInAvailable()).toBe(true);
    googleSignIn.isGoogleSignInConfigured.mockReturnValue(false);
    expect(await isSignInAvailable()).toBe(false);

    await signOut();
    expect(supabase.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
    expect(googleSignIn.signOutOfGoogle).toHaveBeenCalled();
  });

  test('Quedadas: CONTINUAR CON GOOGLE signs in and opens the group rides, as on iPhone', async () => {
    googleSignIn.requestGoogleIdentity.mockResolvedValue({ idToken: 'google-id-token', name: 'Ana López' });
    await render(<GroupRidesScreen navigation={navigation} route={{ params: undefined }} />);

    expect(screen.getByText(/identificador de Google/)).toBeTruthy();
    expect(screen.queryByText('Iniciar sesión con Apple')).toBeNull();
    await fireEvent.press(await screen.findByRole('button', { name: /CONTINUAR CON GOOGLE/ }));
    // Signed in: the avatar opens the account, and the list (create, join) is there.
    expect(await screen.findByLabelText('Tu cuenta: Ana López')).toBeTruthy();
    expect(screen.queryByText('Pronto en Android')).toBeNull();
    expect(screen.queryByRole('button', { name: /CONTINUAR CON GOOGLE/ })).toBeNull();
  });

  test('without the Web client ID, Quedadas says Google sign-in is not available', async () => {
    googleSignIn.isGoogleSignInConfigured.mockReturnValue(false);
    await render(<GroupRidesScreen navigation={navigation} route={{ params: undefined }} />);
    expect(await screen.findByText('Quedadas no disponibles')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /CONTINUAR CON GOOGLE/ })).toBeNull();
  });

  test('deleting the account: no Apple, the server deletes it, then Google access is revoked', async () => {
    supabase.setSession('user-1');
    const { data } = await supabase.auth.getSession();
    data.session.user.email = 'ana@example.com';
    data.session.user.identities = [{ provider: 'google', identity_data: { sub: 'google-sub', email: 'ana@example.com' } }];

    expect(await deleteAccount()).toBe(true);
    expect(AppleAuthentication.signInAsync).not.toHaveBeenCalled();
    expect(supabase.functions.invoke).toHaveBeenCalledWith('delete-account', { body: {} });
    expect(supabase.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
    expect(googleSignIn.revokeGoogleAccess).toHaveBeenCalledWith('ana@example.com');
  });

  test('deleting: if the server fails nothing is revoked; if Google fails the account is still gone', async () => {
    supabase.setSession('user-1');
    supabase.functions.invoke.mockResolvedValueOnce({ data: null, error: { message: 'offline' } });
    await expect(deleteAccount()).rejects.toThrow('No se pudo borrar la cuenta');
    expect(googleSignIn.revokeGoogleAccess).not.toHaveBeenCalled();

    const { data } = await supabase.auth.getSession();
    data.session.user.identities = [{ provider: 'google', identity_data: { sub: 'google-sub' } }];
    googleSignIn.revokeGoogleAccess.mockRejectedValueOnce(new Error('REVOKE_ACCESS_FAILED'));
    expect(await deleteAccount()).toBe(true);
    expect(googleSignIn.revokeGoogleAccess).toHaveBeenCalledWith('google-sub');
  });
});

describe('iPhone', () => {
  test('still Apple: Google is never asked', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    expect(await isSignInAvailable()).toBe(true);
    await signOut();
    expect(googleSignIn.signOutOfGoogle).not.toHaveBeenCalled();
  });

  test('deleting still asks Apple for its code and sends it to the server', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    supabase.setSession('user-1');
    AppleAuthentication.signInAsync.mockResolvedValue({ authorizationCode: 'apple-authorization-code' });
    expect(await deleteAccount()).toBe(true);
    expect(supabase.functions.invoke).toHaveBeenCalledWith('delete-account', { body: { authorizationCode: 'apple-authorization-code' } });
    expect(googleSignIn.revokeGoogleAccess).not.toHaveBeenCalled();
  });
});

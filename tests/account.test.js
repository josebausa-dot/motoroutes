import { Alert } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as AppleAuthentication from 'expo-apple-authentication';
import { clientMock, createFakeSupabase } from './helpers/accountMocks';
import {
  avatarInitial,
  cleanDisplayName,
  deleteAccount,
  signInWithApple,
  updateDisplayName,
} from '../src/services/account/accountService';
import { resetAccountForTests } from '../src/hooks/useAccount';
import GroupRidesScreen from '../src/screens/GroupRidesScreen';
import AccountScreen from '../src/screens/AccountScreen';

jest.mock('@react-navigation/native', () => ({
  useFocusEffect: (effect) => require('react').useEffect(effect, [effect]),
}));
jest.mock('@react-native-async-storage/async-storage', () => require('./helpers/memoryStorage').asyncStorageMock);
jest.mock('expo-apple-authentication', () => require('./helpers/accountMocks').appleMock);
jest.mock('expo-crypto', () => require('./helpers/accountMocks').cryptoMock);
jest.mock('../src/services/supabase/supabaseClient', () => require('./helpers/accountMocks').clientMock);

let supabase;

beforeEach(() => {
  jest.clearAllMocks();
  resetAccountForTests();
  supabase = createFakeSupabase();
  clientMock.getSupabase.mockReturnValue(supabase);
  AppleAuthentication.isAvailableAsync.mockResolvedValue(true);
});

const appleCredential = (extra = {}) => ({
  user: 'apple-user',
  identityToken: 'apple-id-token',
  authorizationCode: 'apple-authorization-code',
  fullName: null,
  ...extra,
});

describe('display name', () => {
  test('tidies spaces and control characters, 1 to 40 characters', () => {
    expect(cleanDisplayName('  José   Bausa \n')).toBe('José Bausa');
    expect(cleanDisplayName('Ana\u0007')).toBe('Ana');
    expect(cleanDisplayName('   ')).toBeNull();
    expect(cleanDisplayName('a'.repeat(40))).toBe('a'.repeat(40));
    expect(cleanDisplayName('a'.repeat(41))).toBeNull();
  });

  test('the avatar shows the first letter in capitals', () => {
    expect(avatarInitial('josé')).toBe('J');
    expect(avatarInitial(' álvaro')).toBe('Á');
    expect(avatarInitial('')).toBe('?');
  });
});

describe('Sign in with Apple', () => {
  test('Apple gets the SHA-256 of the nonce and Supabase the nonce itself; only the name is asked for', async () => {
    AppleAuthentication.signInAsync.mockResolvedValue(appleCredential({ fullName: { givenName: 'José', familyName: 'Bausa' } }));
    const profile = await signInWithApple();

    const rawNonce = 'ab'.repeat(32);
    expect(AppleAuthentication.signInAsync).toHaveBeenCalledWith({
      requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME],
      nonce: `sha256(${rawNonce})`,
    });
    expect(supabase.auth.signInWithIdToken).toHaveBeenCalledWith({ provider: 'apple', token: 'apple-id-token', nonce: rawNonce });
    expect(profile).toEqual({ id: 'user-1', displayName: 'José Bausa' });
    expect(supabase.profiles.get('user-1')).toEqual({ id: 'user-1', display_name: 'José Bausa' });
  });

  test('without a name from Apple the profile is "Motero"; an existing profile is kept', async () => {
    AppleAuthentication.signInAsync.mockResolvedValue(appleCredential());
    expect(await signInWithApple()).toEqual({ id: 'user-1', displayName: 'Motero' });

    supabase.profiles.set('user-1', { id: 'user-1', display_name: 'Pepe' });
    AppleAuthentication.signInAsync.mockResolvedValue(appleCredential({ fullName: { givenName: 'José' } }));
    expect(await signInWithApple()).toEqual({ id: 'user-1', displayName: 'Pepe' });
  });

  test('cancelling the Apple sheet signs in nowhere', async () => {
    AppleAuthentication.signInAsync.mockRejectedValue(Object.assign(new Error('canceled'), { code: 'ERR_REQUEST_CANCELED' }));
    expect(await signInWithApple()).toBeNull();
    expect(supabase.auth.signInWithIdToken).not.toHaveBeenCalled();
  });

  test('renaming saves the tidied name and refuses an empty one', async () => {
    supabase.profiles.set('user-1', { id: 'user-1', display_name: 'Motero' });
    expect(await updateDisplayName('user-1', '  Ana  ')).toEqual({ id: 'user-1', displayName: 'Ana' });
    await expect(updateDisplayName('user-1', '  ')).rejects.toThrow('entre 1 y 40');
  });
});

describe('deleting the account', () => {
  test('confirms with Apple, sends the one-time code to delete-account and signs out here', async () => {
    supabase.setSession('user-1');
    AppleAuthentication.signInAsync.mockResolvedValue(appleCredential());
    expect(await deleteAccount()).toBe(true);
    expect(AppleAuthentication.signInAsync).toHaveBeenCalledWith({ requestedScopes: [] });
    expect(supabase.functions.invoke).toHaveBeenCalledWith('delete-account', { body: { authorizationCode: 'apple-authorization-code' } });
    expect(supabase.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
  });

  test('cancelled with Apple: nothing is deleted; a server error keeps the session', async () => {
    AppleAuthentication.signInAsync.mockRejectedValueOnce(Object.assign(new Error('canceled'), { code: 'ERR_REQUEST_CANCELED' }));
    expect(await deleteAccount()).toBe(false);
    expect(supabase.functions.invoke).not.toHaveBeenCalled();

    AppleAuthentication.signInAsync.mockResolvedValue(appleCredential());
    supabase.functions.invoke.mockResolvedValueOnce({ data: null, error: new Error('500') });
    await expect(deleteAccount()).rejects.toThrow('No se pudo borrar la cuenta');
    expect(supabase.auth.signOut).not.toHaveBeenCalled();
  });
});

describe('Quedadas screen', () => {
  const navigation = { navigate: jest.fn(), goBack: jest.fn() };

  test('signed out: explains why, signs in with Apple and shows the avatar', async () => {
    AppleAuthentication.signInAsync.mockResolvedValue(appleCredential({ fullName: { givenName: 'José' } }));
    await render(<GroupRidesScreen navigation={navigation} />);
    expect(await screen.findByText('Sal en grupo')).toBeOnTheScreen();

    await fireEvent.press(screen.getByText('Iniciar sesión con Apple'));
    expect(await screen.findByText('No tienes quedadas próximas')).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText('Tu cuenta: José'));
    expect(navigation.navigate).toHaveBeenCalledWith('Account');
  });

  test('without Supabase configured, Quedadas says it is not available', async () => {
    clientMock.getSupabase.mockReturnValue(null);
    await render(<GroupRidesScreen navigation={navigation} />);
    expect(await screen.findByText('Quedadas no disponibles')).toBeOnTheScreen();
  });

  test('Android without Google configured: not available, and never the Apple button', async () => {
    const { Platform } = require('react-native');
    jest.replaceProperty(Platform, 'OS', 'android');
    try {
      supabase.setSession('user-1');
      supabase.profiles.set('user-1', { id: 'user-1', display_name: 'Ana' });
      await render(<GroupRidesScreen navigation={navigation} />);
      expect(await screen.findByText('Quedadas no disponibles')).toBeOnTheScreen();
      expect(screen.getByText(/iniciar sesión con Google/)).toBeOnTheScreen();
      expect(screen.queryByText('Iniciar sesión con Apple')).not.toBeOnTheScreen();
    } finally {
      jest.restoreAllMocks();
    }
  });

  test('a saved session opens straight on the signed-in screen', async () => {
    supabase.setSession('user-1');
    supabase.profiles.set('user-1', { id: 'user-1', display_name: 'Ana' });
    await render(<GroupRidesScreen navigation={navigation} />);
    expect(await screen.findByLabelText('Tu cuenta: Ana')).toBeOnTheScreen();
  });
});

describe('Account screen', () => {
  const navigation = { navigate: jest.fn(), goBack: jest.fn() };

  async function renderSignedIn() {
    supabase.setSession('user-1');
    supabase.profiles.set('user-1', { id: 'user-1', display_name: 'Ana' });
    // The Quedadas screen loads the account; then the account screen opens over it.
    await render(<GroupRidesScreen navigation={navigation} />);
    await screen.findByLabelText('Tu cuenta: Ana');
    await render(<AccountScreen navigation={navigation} />);
  }

  test('renames: the button waits for a valid, different name', async () => {
    await renderSignedIn();
    const input = screen.getByLabelText('Nombre visible');
    expect(input.props.value).toBe('Ana');
    expect(screen.getByText('GUARDAR NOMBRE')).toBeDisabled();

    await fireEvent.changeText(input, '   ');
    expect(screen.getByText('Escribe entre 1 y 40 caracteres.')).toBeOnTheScreen();
    expect(screen.getByText('GUARDAR NOMBRE')).toBeDisabled();

    await fireEvent.changeText(input, 'Ana Ruiz');
    await fireEvent.press(screen.getByText('GUARDAR NOMBRE'));
    expect(await screen.findByText('Nombre guardado.')).toBeOnTheScreen();
    expect(supabase.profiles.get('user-1').display_name).toBe('Ana Ruiz');
  });

  test('Borrar cuenta asks first; confirming deletes it on the server and goes back', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    AppleAuthentication.signInAsync.mockResolvedValue(appleCredential());
    await renderSignedIn();

    await fireEvent.press(screen.getByText('Borrar cuenta'));
    expect(alert).toHaveBeenCalledWith('¿Borrar tu cuenta?', expect.stringContaining('no se tocan'), expect.any(Array));
    expect(supabase.functions.invoke).not.toHaveBeenCalled();

    const buttons = alert.mock.calls[0][2];
    await act(async () => {
      buttons.find((button) => button.text === 'Borrar cuenta').onPress();
    });
    await screen.findByText('No has iniciado sesión.');
    expect(supabase.functions.invoke).toHaveBeenCalledWith('delete-account', { body: { authorizationCode: 'apple-authorization-code' } });
    expect(navigation.goBack).toHaveBeenCalled();
    alert.mockRestore();
  });
});

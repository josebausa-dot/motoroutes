// The Android module against a stand-in of react-native-nitro-google-signin.
const responses = { success: (name) => ({ type: 'success', data: { idToken: 'google-id-token', user: { name } } }) };

jest.mock('react-native-nitro-google-signin', () => ({
  GoogleOneTapSignIn: {
    configure: jest.fn(),
    checkPlayServices: jest.fn(async () => undefined),
    signIn: jest.fn(),
    createAccount: jest.fn(),
    presentExplicitSignIn: jest.fn(),
    signOut: jest.fn(async () => undefined),
  },
  isSuccessResponse: (response) => response.type === 'success',
  isCancelledResponse: (response) => response.type === 'cancelled',
  isNoSavedCredentialFoundResponse: (response) => response.type === 'noSavedCredentialFound',
  isErrorWithCode: (error) => typeof error === 'object' && error !== null && 'code' in error,
  statusCodes: { SIGN_IN_CANCELLED: 'SIGN_IN_CANCELLED' },
}));

const { GoogleOneTapSignIn } = require('react-native-nitro-google-signin');

let google;
beforeEach(() => {
  jest.clearAllMocks();
  jest.resetModules();
  process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = 'web-client.apps.googleusercontent.com';
  google = require('../src/services/account/googleSignIn.android');
});

afterAll(() => {
  delete process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
});

test('configured with the Web client ID and the hashed nonce; saved account first', async () => {
  const library = require('react-native-nitro-google-signin').GoogleOneTapSignIn;
  library.signIn.mockResolvedValue(responses.success('Ana'));
  expect(google.isGoogleSignInConfigured()).toBe(true);
  expect(await google.requestGoogleIdentity('hashed')).toEqual({ idToken: 'google-id-token', name: 'Ana' });
  expect(library.configure).toHaveBeenCalledWith({ webClientId: 'web-client.apps.googleusercontent.com', nonce: 'hashed' });
  expect(library.createAccount).not.toHaveBeenCalled();
});

test('no saved account: the account picker, then Google\'s own sign-in', async () => {
  const library = require('react-native-nitro-google-signin').GoogleOneTapSignIn;
  library.signIn.mockResolvedValue({ type: 'noSavedCredentialFound' });
  library.createAccount.mockResolvedValue({ type: 'noSavedCredentialFound' });
  library.presentExplicitSignIn.mockResolvedValue(responses.success(null));
  expect(await google.requestGoogleIdentity('hashed')).toEqual({ idToken: 'google-id-token', name: null });
});

test('cancelling, in either form, is null; other errors go up', async () => {
  const library = require('react-native-nitro-google-signin').GoogleOneTapSignIn;
  library.signIn.mockResolvedValueOnce({ type: 'cancelled' });
  expect(await google.requestGoogleIdentity('hashed')).toBeNull();
  library.signIn.mockRejectedValueOnce({ code: 'SIGN_IN_CANCELLED' });
  expect(await google.requestGoogleIdentity('hashed')).toBeNull();
  library.signIn.mockRejectedValueOnce({ code: 'DEVELOPER_ERROR' });
  await expect(google.requestGoogleIdentity('hashed')).rejects.toEqual({ code: 'DEVELOPER_ERROR' });
});

test('without the Web client ID it is not offered', () => {
  jest.resetModules();
  delete process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
  expect(require('../src/services/account/googleSignIn.android').isGoogleSignInConfigured()).toBe(false);
  expect(GoogleOneTapSignIn).toBeDefined();
});

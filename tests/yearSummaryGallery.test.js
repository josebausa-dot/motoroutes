import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Platform } from 'react-native';
import YearSummaryScreen from '../src/screens/YearSummaryScreen';

// GUARDAR EN GALERÍA: the Android module (saveToGallery.android.ts) in place of
// the iPhone one, against a stand-in of expo-media-library.
jest.mock('../src/services/rideStorage', () => ({ getRideSummaries: jest.fn() }));
jest.mock('../src/services/maintenanceStorage', () => ({ getAllFuelLogs: jest.fn(async () => []) }));
jest.mock('../src/services/motorcycleStorage', () => ({ getSavedMotorcycles: jest.fn(async () => []) }));
jest.mock('expo-media-library', () => ({ Asset: { create: jest.fn(async () => ({ id: 'content://media/1' })) } }));
jest.mock('../src/services/gallery/saveToGallery', () => jest.requireActual('../src/services/gallery/saveToGallery.android'));

const rideStorage = jest.requireMock('../src/services/rideStorage');
const { Asset } = jest.requireMock('expo-media-library');
const { captureRef } = jest.requireMock('react-native-view-shot');
const Sharing = jest.requireMock('expo-sharing');
const navigation = { goBack: jest.fn(), navigate: jest.fn() };
const ride = { id: 'a', name: 'Sierra', date: new Date(2026, 4, 1, 10).toISOString(), distanceKm: 210, durationSeconds: 7200, maxSpeedKmh: null, motorcycleId: null, maxLeanDeg: null };

async function openSummary() {
  await render(<YearSummaryScreen navigation={navigation} route={{ key: 'y', name: 'YearSummary' }} />);
  await waitFor(() => expect(screen.getByText('COMPARTIR IMAGEN')).toBeOnTheScreen());
}
async function layoutCopy() {
  const copy = screen.getByTestId('year-summary-share-copy', { includeHiddenElements: true });
  await act(async () => copy.props.onLayout());
}

afterEach(() => jest.restoreAllMocks());

beforeEach(() => {
  jest.clearAllMocks();
  rideStorage.getRideSummaries.mockResolvedValue([ride]);
  jest.replaceProperty(Platform, 'OS', 'android');
  jest.spyOn(Platform, 'Version', 'get').mockReturnValue(34);
});

test('Android 11 or later: the PNG goes to the gallery, without asking for any permission', async () => {
  await openSummary();
  await fireEvent.press(screen.getByText('GUARDAR EN GALERÍA'));
  await layoutCopy();
  expect(captureRef.mock.calls[0][1]).toMatchObject({ format: 'png', width: 1080, height: 1350 });
  expect(Asset.create).toHaveBeenCalledWith('file:///tmp/motoroutes-resumen.png');
  expect(Sharing.shareAsync).not.toHaveBeenCalled();
  expect(screen.getByText('Imagen guardada en la galería.')).toBeOnTheScreen();
  // The stand-in has no permission functions: calling one would have failed.
  expect(Object.keys(jest.requireMock('expo-media-library'))).toEqual(['Asset']);
});

test('if the gallery refuses it, it says so', async () => {
  Asset.create.mockRejectedValueOnce(new Error('full'));
  await openSummary();
  await fireEvent.press(screen.getByText('GUARDAR EN GALERÍA'));
  await layoutCopy();
  expect(screen.getByText('No se pudo guardar la imagen. Inténtalo de nuevo.')).toBeOnTheScreen();
  expect(screen.queryByText('Imagen guardada en la galería.')).not.toBeOnTheScreen();
});

test.each([24, 28, 29])('Android API %i (7 to 10): no gallery button, sharing stays', async (version) => {
  jest.spyOn(Platform, 'Version', 'get').mockReturnValue(version);
  await openSummary();
  expect(screen.queryByText('GUARDAR EN GALERÍA')).not.toBeOnTheScreen();
  const { saveImageToGallery } = jest.requireActual('../src/services/gallery/saveToGallery.android');
  await expect(saveImageToGallery('file:///x.png')).rejects.toThrow('gallery_unavailable');
  expect(Asset.create).not.toHaveBeenCalled();
});

test('app.json: never a photo permission (iPhone keys off, every Android one blocked)', () => {
  const { expo } = require('../app.json');
  const plugin = expo.plugins.find((entry) => Array.isArray(entry) && entry[0] === 'expo-media-library');
  expect(plugin[1]).toEqual({ photosPermission: false, savePhotosPermission: false, granularPermissions: [] });
  expect(expo.android.blockedPermissions).toEqual(expect.arrayContaining([
    'android.permission.READ_EXTERNAL_STORAGE',
    'android.permission.WRITE_EXTERNAL_STORAGE',
    'android.permission.READ_MEDIA_VISUAL_USER_SELECTED',
    'android.permission.READ_MEDIA_IMAGES',
    'android.permission.READ_MEDIA_VIDEO',
    'android.permission.READ_MEDIA_AUDIO',
  ]));
  expect(expo.ios.infoPlist?.NSPhotoLibraryUsageDescription).toBeUndefined();
  expect(require('../package.json').expo.autolinking.ios.exclude).toContain('expo-media-library');
});

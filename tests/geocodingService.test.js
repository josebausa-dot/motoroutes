import { describeAddress, GeocodingError, searchPlaces } from '../src/services/geocodingService';

jest.mock('expo-location', () => ({
  geocodeAsync: (...args) => globalThis.__geocodingTestLocation.geocodeAsync(...args),
  reverseGeocodeAsync: (...args) => globalThis.__geocodingTestLocation.reverseGeocodeAsync(...args),
}));

const geocoder = { results: [], fail: null, addresses: new Map(), reverseFails: false, calls: [] };
globalThis.__geocodingTestLocation = {
  async geocodeAsync(address) {
    geocoder.calls.push(['geocode', address]);
    if (geocoder.fail) throw geocoder.fail;
    return geocoder.results;
  },
  async reverseGeocodeAsync({ latitude, longitude }) {
    geocoder.calls.push(['reverse', latitude, longitude]);
    if (geocoder.reverseFails) throw new Error('rate limit');
    return geocoder.addresses.get(`${latitude},${longitude}`) ?? [];
  },
};

const address = (fields) => ({
  city: null, district: null, streetNumber: null, street: null, region: null, subregion: null,
  country: null, postalCode: null, name: null, isoCountryCode: null, timezone: null, formattedAddress: null,
  ...fields,
});

beforeEach(() => {
  Object.assign(geocoder, { results: [], fail: null, addresses: new Map(), reverseFails: false, calls: [] });
});

test('an empty text is not sent anywhere', async () => {
  expect(await searchPlaces('   ')).toEqual([]);
  expect(geocoder.calls.length).toBe(0);
});

test('one result keeps the searched text as its name, without a second request', async () => {
  geocoder.results = [{ latitude: 43.5322, longitude: -5.6611, accuracy: 50 }];
  expect(await searchPlaces('  Gijón ')).toEqual([
    { coordinate: { latitude: 43.5322, longitude: -5.6611 }, label: 'Gijón' },
  ]);
  expect(geocoder.calls).toEqual([['geocode', 'Gijón']]);
});

test('several results get readable names to choose from; invalid and repeated ones are dropped', async () => {
  geocoder.results = [
    { latitude: 43.5322, longitude: -5.6611 },
    { latitude: 43.5322, longitude: -5.6611 },
    { latitude: null, longitude: 2 },
    { latitude: 120, longitude: 2 },
    { latitude: 37.1, longitude: -98.2 },
  ];
  geocoder.addresses.set('43.5322,-5.6611', [address({ city: 'Gijón', region: 'Asturias', country: 'España' })]);
  geocoder.addresses.set('37.1,-98.2', [address({ city: 'Gijon', region: 'Kansas', country: 'Estados Unidos' })]);
  const places = await searchPlaces('Gijon');
  expect(places.map((place) => place.label)).toEqual(['Gijón, Asturias, España', 'Gijon, Kansas, Estados Unidos']);
  expect(geocoder.calls.map(([kind]) => kind)).toEqual(['geocode', 'reverse', 'reverse']);
});

test('no more than 5 options; a failed name falls back to the coordinates', async () => {
  geocoder.results = Array.from({ length: 8 }, (_, i) => ({ latitude: 40 + i, longitude: -3 }));
  geocoder.reverseFails = true;
  const places = await searchPlaces('Calle Mayor');
  expect(places.length).toBe(5);
  expect(places[0].label).toBe('40.00000, -3.00000');
});

test('nothing found is an empty list; a failed search is a GeocodingError with a clear message', async () => {
  expect(await searchPlaces('Xyzzy')).toEqual([]);
  geocoder.fail = new Error('Geocoding rate limit exceeded - too many requests');
  const failure = searchPlaces('Gijón');
  await expect(failure).rejects.toBeInstanceOf(GeocodingError);
  await expect(failure).rejects.toThrow(/Comprueba la conexión/);
});

test('address names skip empty and repeated parts', () => {
  expect(describeAddress(address({ name: 'Calle Mayor 1', street: 'Calle Mayor', streetNumber: '1', city: 'Madrid', country: 'España' }))).toBe('Calle Mayor 1, Madrid, España');
  expect(describeAddress(address({ formattedAddress: 'Somewhere 1' }))).toBe('Somewhere 1');
  expect(describeAddress(address({}))).toBe(null);
  expect(describeAddress('not an address')).toBe(null);
});

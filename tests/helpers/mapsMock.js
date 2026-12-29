/**
 * react-native-maps for tests: plain views that keep their props, so tests can
 * press the map, read marker coordinates or check a line's colour. Use it with:
 *   jest.mock('react-native-maps', () => require('./helpers/mapsMock'));
 */
const React = require('react');
const { View } = require('react-native');

/** The map's methods, shared so a test can check where the map was moved: jest.requireMock('react-native-maps').mapMethods. */
const mapMethods = { animateToRegion: jest.fn(), fitToCoordinates: jest.fn() };

/**
 * Like the real map, it says it is ready (onMapReady) once mounted. A test that
 * needs a map that is not ready yet sets mapReadiness.auto = false and calls
 * the map's onMapReady prop itself.
 */
const mapReadiness = { auto: true };

const MapView = React.forwardRef(function MapView(props, ref) {
  React.useImperativeHandle(ref, () => mapMethods);
  const { onMapReady } = props;
  React.useEffect(() => {
    if (mapReadiness.auto) onMapReady?.();
  }, [onMapReady]);
  return React.createElement(View, { ...props, testID: 'map' }, props.children);
});

function Marker(props) {
  return React.createElement(View, { ...props, testID: props.testID ?? `marker-${props.title}` }, props.children);
}

function Polyline(props) {
  return React.createElement(View, { ...props, testID: props.testID ?? 'polyline' });
}

module.exports = { __esModule: true, default: MapView, Marker, Polyline, mapMethods, mapReadiness, PROVIDER_GOOGLE: 'google' };

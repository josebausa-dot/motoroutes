// app.json holds the configuration; this file only adds what cannot live there.
// The Google Maps key for Android comes from the EAS variable
// GOOGLE_MAPS_ANDROID_API_KEY (never in the repository). Without an iOS key the
// react-native-maps plugin leaves iOS as it is: Apple Maps, nothing added.
module.exports = ({ config }) => ({
  ...config,
  plugins: [
    ...(config.plugins ?? []),
    ['react-native-maps', { androidGoogleMapsApiKey: process.env.GOOGLE_MAPS_ANDROID_API_KEY ?? '' }],
  ],
});

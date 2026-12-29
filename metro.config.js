// Metro with Sentry's serializer (P2.6): gives each bundle and its source map a
// Debug ID, so crash reports point to the original TypeScript lines.
const { getSentryExpoConfig } = require('@sentry/react-native/metro');

const config = getSentryExpoConfig(__dirname);

module.exports = config;

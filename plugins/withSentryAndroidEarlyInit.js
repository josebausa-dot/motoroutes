// Android only: starts Sentry's native SDK when the app process starts, before
// any JavaScript, so a crash at launch is reported too. @sentry/react-native
// turns this auto-init off and starts the SDK from JavaScript (src/services/sentry.ts),
// which is too late for a crash during startup. Sentry.init in JavaScript then
// starts it again with the full options (privacy filters included).
// iOS is not touched. Not added to development builds (Sentry is for release builds).
// The DSN is the same public one as in src/services/sentry.ts (not a secret).
const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins');

const SENTRY_DSN =
  'https://00000000000000000000000000000000@o0.ingest.de.sentry.io/0';

const META_DATA = {
  'io.sentry.auto-init': 'true',
  'io.sentry.dsn': SENTRY_DSN,
  // No personal data, no screenshots, no performance tracing: as in sentry.ts.
  'io.sentry.send-default-pii': 'false',
  'io.sentry.attach-screenshot': 'false',
  'io.sentry.attach-view-hierarchy': 'false',
  'io.sentry.traces.sample-rate': '0',
};

module.exports = function withSentryAndroidEarlyInit(config) {
  if (process.env.EAS_BUILD_PROFILE === 'development') return config;
  return withAndroidManifest(config, (modConfig) => {
    const manifest = modConfig.modResults;
    manifest.manifest.$['xmlns:tools'] = 'http://schemas.android.com/tools';
    const application = AndroidConfig.Manifest.getMainApplicationOrThrow(manifest);
    application['meta-data'] = (application['meta-data'] ?? []).filter(
      (item) => !(item.$['android:name'] in META_DATA),
    );
    for (const [name, value] of Object.entries(META_DATA)) {
      application['meta-data'].push({
        // The library sets auto-init to false; ours must win the manifest merge.
        $: { 'android:name': name, 'android:value': value, 'tools:replace': 'android:value' },
      });
    }
    return modConfig;
  });
};

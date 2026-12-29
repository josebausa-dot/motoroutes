// expo-task-manager always adds "fetch" to UIBackgroundModes, but MotoRoutes
// only uses background location. Declaring an unused background mode can get
// the app rejected (App Store rule 2.5.4), so this plugin removes "fetch".
// Keep it FIRST in app.json: Info.plist mods run in reverse order, so it runs
// after the plugins that add the mode.
const { withInfoPlist } = require('expo/config-plugins');

module.exports = function withoutBackgroundFetch(config) {
  return withInfoPlist(config, (modConfig) => {
    const modes = modConfig.modResults.UIBackgroundModes;
    if (Array.isArray(modes)) {
      modConfig.modResults.UIBackgroundModes = modes.filter((mode) => mode !== 'fetch');
    }
    return modConfig;
  });
};

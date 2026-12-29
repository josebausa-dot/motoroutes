// The expo-location plugin always writes its English default for the
// full-accuracy prompt. This plugin replaces it with the Spanish text.
// It must be listed BEFORE "expo-location" in app.json: Info.plist mods run
// in reverse order, so listing it first makes it run last and win.
const { withInfoPlist } = require('expo/config-plugins');

const FULL_ACCURACY_TEXT =
  'MotoRoutes necesita tu ubicación precisa para grabar tus rutas con exactitud.';

module.exports = function withLocationFullAccuracyText(config) {
  return withInfoPlist(config, (modConfig) => {
    modConfig.modResults.NSLocationTemporaryUsageDescriptionDictionary = {
      ExpoLocationFullAccuracy: FULL_ACCURACY_TEXT,
    };
    return modConfig;
  });
};

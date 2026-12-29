// Android only: R8 keep rules for release builds (the Expo SDK 58 template turns
// R8 on with android.enableMinifyInReleaseBuilds, in full mode).
// react-native-maps brings WorkManager 2.9.1, which brings Room 2.5.0. Room
// creates WorkDatabase_Impl by reflection with its empty constructor, but
// Room 2.5's own rule keeps the class without it, and R8 full mode removes it:
// the app crashed at launch ("Cannot create an instance of class
// androidx.work.impl.WorkDatabase"). iOS is not touched.
const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('expo/config-plugins');

const MARKER = '# MotoRoutes: withAndroidKeepRules';
const RULES = `${MARKER}
# Room databases are created by reflection with their empty constructor (WorkManager's WorkDatabase_Impl).
-keep class * extends androidx.room.RoomDatabase { <init>(); }
`;

/** The proguard-rules.pro contents with our rules added once. */
function addKeepRules(contents) {
  if (contents.includes(MARKER)) return contents;
  return `${contents.trimEnd()}\n\n${RULES}`;
}

function withAndroidKeepRules(config) {
  return withDangerousMod(config, [
    'android',
    (modConfig) => {
      const file = path.join(modConfig.modRequest.platformProjectRoot, 'app', 'proguard-rules.pro');
      const contents = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
      fs.writeFileSync(file, addKeepRules(contents));
      return modConfig;
    },
  ]);
}

module.exports = withAndroidKeepRules;
module.exports.addKeepRules = addKeepRules;

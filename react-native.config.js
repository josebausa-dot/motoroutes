// Google sign-in is only for Android (the iPhone signs in with Apple): these
// native libraries are left out of the iOS build so the iPhone app does not change.
module.exports = {
  dependencies: {
    'react-native-nitro-google-signin': { platforms: { ios: null } },
    'react-native-nitro-modules': { platforms: { ios: null } },
  },
};

import { registerRootComponent } from 'expo';
// Starts crash reporting (Sentry, release builds only) before anything else runs.
import { Sentry } from './src/services/sentry';
// Defines the background GPS task at load time, before any component mounts.
import './src/services/backgroundLocation';
import { registerGroupPositionSender } from './src/services/groupRides/live/positionSender';

import App from './App';

// Group rides: the background GPS task also sends the position to the group while sharing.
registerGroupPositionSender();

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(Sentry.wrap(App));

// Runs after the test framework is ready (see "setupFilesAfterEnv" in package.json).

// Generous waits: on a busy machine (or CI) rendering a screen can take more than
// waitFor's default second, and a slow run must not look like a failure.
require('@testing-library/react-native').configure({ asyncUtilTimeout: 5000 });

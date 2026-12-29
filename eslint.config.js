// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

const jestGlobals = Object.fromEntries(
  ['jest', 'expect', 'test', 'it', 'describe', 'beforeEach', 'afterEach', 'beforeAll', 'afterAll']
    .map((name) => [name, 'readonly']),
);

module.exports = defineConfig([
  expoConfig,
  {
    // supabase/functions runs on Deno in Supabase, not in the app.
    ignores: ['dist/*', 'supabase/functions/**'],
  },
  {
    // Jest tests (P2.5): its globals are available without importing them.
    files: ['tests/**/*.test.js'],
    languageOptions: { globals: jestGlobals },
  },
]);

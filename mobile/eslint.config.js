// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  { ignores: ['dist/*', 'scripts/*'] },
  // the package's own type file splits these names over several files, which this rule cannot follow; tsc checks them
  { files: ['src/lib/alerts.ts'], rules: { 'import/namespace': 'off' } },
]);

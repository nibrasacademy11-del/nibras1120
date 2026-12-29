// Signs the Android release with the academy's own upload key, taken from the environment when the
// build runs (NIBRAS_KEYSTORE, NIBRAS_KEYSTORE_PASSWORD, NIBRAS_KEY_ALIAS). Without them the build is
// signed with the shared test key, which Google Play refuses. The key itself is never in the project.
const { withAppBuildGradle } = require('expo/config-plugins');

const CONFIG = `        release {
            storeFile file(System.getenv('NIBRAS_KEYSTORE') ?: 'debug.keystore')
            storePassword System.getenv('NIBRAS_KEYSTORE_PASSWORD') ?: 'android'
            keyAlias System.getenv('NIBRAS_KEY_ALIAS') ?: 'androiddebugkey'
            keyPassword System.getenv('NIBRAS_KEYSTORE_PASSWORD') ?: 'android'
        }
`;
module.exports = (config) => withAppBuildGradle(config, (c) => {
  let s = c.modResults.contents;
  if (!s.includes('NIBRAS_KEYSTORE')) {
    s = s.replace(/(signingConfigs \{\r?\n)/, `$1${CONFIG}`);
    s = s.replace(/(buildTypes \{[\s\S]*?release \{[\s\S]*?signingConfig signingConfigs\.)debug/, '$1release');
  }
  c.modResults.contents = s;
  return c;
});

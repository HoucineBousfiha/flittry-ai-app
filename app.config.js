const { withEntitlementsPlist } = require('expo/config-plugins');

/**
 * Sign in with Apple, only when `EXPO_PUBLIC_APPLE_SIGN_IN=true` (in `.env`). It needs the
 * capability on the App ID (Apple Developer → Identifiers → com.houcine-expo.flittry-ai-app →
 * Sign In with Apple), which needs a paid Apple Developer account. Without it, the build fails at
 * signing, so it stays off until then; the sign-in sheet hides the Apple button too.
 *
 * Three things add the entitlement: the Clerk plugin (its `appleSignIn` option, on by default),
 * and expo-apple-authentication's plugin, which Expo applies on its own because the package is
 * installed (even when it isn't listed in app.json). With the switch off, the Clerk option is
 * turned off and a last step removes the entitlement whatever added it.
 * Everything else is in app.json.
 */
const withoutAppleSignIn = (config) =>
  withEntitlementsPlist(config, (mod) => {
    delete mod.modResults['com.apple.developer.applesignin'];
    return mod;
  });

module.exports = ({ config }) => {
  const apple = process.env.EXPO_PUBLIC_APPLE_SIGN_IN === 'true';
  const plugins = (config.plugins ?? []).map((plugin) => (plugin === '@clerk/expo' ? ['@clerk/expo', { appleSignIn: apple }] : plugin));
  if (!apple) return withoutAppleSignIn({ ...config, plugins });
  return {
    ...config,
    ios: { ...config.ios, usesAppleSignIn: true },
    plugins: [...plugins, 'expo-apple-authentication'],
  };
};

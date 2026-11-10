/**
 * Sign in with Apple, only when `EXPO_PUBLIC_APPLE_SIGN_IN=true` (in `.env`). It needs the
 * capability on the App ID (Apple Developer → Identifiers → com.houcine-expo.flittry-ai-app →
 * Sign In with Apple), which needs a paid Apple Developer account. Without it, the build fails at
 * signing, so it stays off until then; the sign-in sheet hides the Apple button too.
 * Both the Clerk plugin (its `appleSignIn` option, on by default) and expo-apple-authentication
 * add the entitlement, so both follow the switch. Everything else is in app.json.
 */
module.exports = ({ config }) => {
  const apple = process.env.EXPO_PUBLIC_APPLE_SIGN_IN === 'true';
  const plugins = (config.plugins ?? []).map((plugin) => (plugin === '@clerk/expo' ? ['@clerk/expo', { appleSignIn: apple }] : plugin));
  if (!apple) return { ...config, plugins };
  return {
    ...config,
    ios: { ...config.ios, usesAppleSignIn: true },
    plugins: [...plugins, 'expo-apple-authentication'],
  };
};

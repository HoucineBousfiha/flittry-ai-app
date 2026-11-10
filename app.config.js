/**
 * Adds Sign in with Apple only when `EXPO_PUBLIC_APPLE_SIGN_IN=true` (in `.env`). It needs the
 * capability on the App ID (Apple Developer → Identifiers → com.houcine-expo.flittry-ai-app →
 * Sign In with Apple), which needs a paid Apple Developer account. Without it, the build fails at
 * signing, so it stays off until then; the sign-in sheet hides the Apple button too.
 * Everything else is in app.json.
 */
module.exports = ({ config }) => {
  if (process.env.EXPO_PUBLIC_APPLE_SIGN_IN !== 'true') return config;
  return {
    ...config,
    ios: { ...config.ios, usesAppleSignIn: true },
    plugins: [...(config.plugins ?? []), 'expo-apple-authentication'],
  };
};

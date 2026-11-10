import Constants from 'expo-constants';

/**
 * Environment for the app. Only `EXPO_PUBLIC_` values are available here, and each must be written
 * out in full (`process.env.EXPO_PUBLIC_X`) for Expo to fill it in. Server secrets: `src/server/env.ts`.
 */

/** The dev server, which also serves the API: localhost on the simulator, the Mac's LAN address on an iPhone. */
function devServerUrl() {
  const host = Constants.expoConfig?.hostUri;
  return __DEV__ && host ? `http://${host}` : undefined;
}

export const env = {
  /** Empty until a production host is chosen (M11): the app then works offline and syncs later. */
  apiUrl: (process.env.EXPO_PUBLIC_API_URL ?? devServerUrl() ?? '').replace(/\/$/, ''),
  imagekitUrl: (process.env.EXPO_PUBLIC_IMAGEKIT_URL_ENDPOINT ?? '').replace(/\/$/, ''),
  sentryDsn: process.env.EXPO_PUBLIC_SENTRY_DSN,
  /** Clerk (sign-in). Empty until set in `.env`: the app then works as a guest only. */
  clerkPublishableKey: process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY ?? '',
  /** Sign in with Apple: on only when the build has the capability (see app.config.js). */
  appleSignIn: process.env.EXPO_PUBLIC_APPLE_SIGN_IN === 'true',
  /** Legal pages, linked from the sign-in sheet (and the paywall later). Empty: shown as plain text. */
  termsUrl: process.env.EXPO_PUBLIC_TERMS_URL ?? '',
  privacyUrl: process.env.EXPO_PUBLIC_PRIVACY_URL ?? '',
};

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
  // On unless explicitly 'false': the App Store requires Sign in with Apple next to Google sign-in
  // (guideline 4.8), so a build that forgot the setting can't ship Google alone (security review).
  appleSignIn: process.env.EXPO_PUBLIC_APPLE_SIGN_IN !== 'false',
  /**
   * The Flittry website (`website/`), home of the legal and help pages the app links to
   * (`src/lib/links.ts`). Defaults to https://flittry.com (bought 2026-11-16, on Cloudflare).
   */
  websiteUrl: (process.env.EXPO_PUBLIC_WEBSITE_URL || 'https://flittry.com').replace(/\/$/, ''),
  /** Optional overrides for single pages; empty means the website's page in the app language. */
  termsUrl: process.env.EXPO_PUBLIC_TERMS_URL ?? '',
  privacyUrl: process.env.EXPO_PUBLIC_PRIVACY_URL ?? '',
  supportUrl: process.env.EXPO_PUBLIC_SUPPORT_URL ?? '',
  /** Flittry's App Store page, once it's live (Share, Rate). Empty until then: the website is shared. */
  appStoreUrl: (process.env.EXPO_PUBLIC_APP_STORE_URL ?? '').replace(/\/$/, ''),
  /** Flittry's social accounts (Settings → Follow Flittry). The row is hidden while none is set. */
  /**
   * RevenueCat (Flittry Plus). Development builds use the Test Store key (purchases are simulated);
   * a release build must never get it (RevenueCat crashes on purpose when it finds one), so it only
   * ever uses the App Store key. Empty: purchases are off and everyone is on the free plan.
   */
  revenueCatKey: (__DEV__ ? process.env.EXPO_PUBLIC_REVENUECAT_TEST_STORE_API_KEY || process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY : process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY) ?? '',
  /** PostHog (product analytics, EU): the project key (public, can only send events) and its host. Empty: no analytics. */
  posthogKey: process.env.EXPO_PUBLIC_POSTHOG_KEY ?? '',
  posthogHost: (process.env.EXPO_PUBLIC_POSTHOG_HOST || 'https://eu.i.posthog.com').replace(/\/$/, ''),
  /** Support address for "Contact us" (the website shows the same one). */
  supportEmail: process.env.EXPO_PUBLIC_SUPPORT_EMAIL || 'flittry.contact@gmail.com',
};

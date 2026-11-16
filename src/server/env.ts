import { z } from 'zod';

/** An empty line in `.env` counts as not set. */
const optional = z.preprocess((value) => (value === '' ? undefined : value), z.string().optional());

const schema = z.object({
  DATABASE_URL: optional,
  OPENAI_API_KEY: optional,
  CLERK_SECRET_KEY: optional,
  CLERK_WEBHOOK_SIGNING_SECRET: optional,
  /** Optional: only if "enhanced push security" is turned on in the Expo project. */
  EXPO_ACCESS_TOKEN: optional,
  SENTRY_DSN: optional,
  /** RevenueCat (Flittry Plus): a V2 secret key that can read customers, and the project id. */
  REVENUECAT_SECRET_API_KEY: optional,
  REVENUECAT_PROJECT_ID: optional,
  /** The Authorization header RevenueCat's webhook sends (Integrations → Webhooks). */
  REVENUECAT_WEBHOOK_AUTH: optional,
  /**
   * Which purchases count as Plus (security review, 2026-11-16). Off by default, so production only
   * trusts real App Store purchases. `REVENUECAT_ALLOW_SANDBOX=true`: sandbox purchases too (local
   * development and TestFlight; turn off at App Store launch). `REVENUECAT_ALLOW_TEST_STORE=true`:
   * RevenueCat's Test Store (free "purchases"; development only, never in production).
   */
  REVENUECAT_ALLOW_SANDBOX: optional,
  /**
   * Switches for builds already in people's hands (2026-11-16). `MIN_APP_VERSION` (e.g. 1.0.3): older
   * apps and keyboards are asked to update (426 `update_required`). `AI_PAUSED=true`: the AI features
   * answer 503 `ai_paused` and the app and keyboard say "back soon" (an OpenAI outage, abuse).
   */
  MIN_APP_VERSION: optional,
  AI_PAUSED: optional,
  REVENUECAT_ALLOW_TEST_STORE: optional,
  /** Subscription emails (Resend): a sending key, and the sender on the verified flittry.com domain. */
  RESEND_API_KEY: optional,
  EMAIL_FROM: z.preprocess((value) => value || undefined, z.string().default('Flittry <hello@flittry.com>')),
  /** Where replies to those emails go (support). */
  EMAIL_REPLY_TO: z.preprocess((value) => value || undefined, z.string().default('flittry.contact@gmail.com')),
  /**
   * App Attest (Apple): proves free AI requests come from the real Flittry app on a real iPhone.
   * `APP_ATTEST_SECRET` signs the one-time challenges (any long random string); `APP_ATTEST_REQUIRED=true`
   * refuses free replies from iPhones that haven't proved it (production only: the simulator can't);
   * `APP_ATTEST_ALLOW_DEV=true` accepts development builds' attestations (never in production).
   */
  APPLE_TEAM_ID: optional,
  APP_ATTEST_SECRET: optional,
  APP_ATTEST_REQUIRED: optional,
  APP_ATTEST_ALLOW_DEV: optional,
  SENTRY_ENVIRONMENT: z.preprocess((value) => value || undefined, z.string().default('development')),
});

let parsed: z.infer<typeof schema> | undefined;

/** Environment for API routes only (secrets). For the app, see `src/lib/env.ts`. */
export function serverEnv() {
  parsed ??= schema.parse(process.env);
  return parsed;
}

/** The value of a setting a feature can't work without. */
export function required(name: 'DATABASE_URL' | 'OPENAI_API_KEY' | 'CLERK_SECRET_KEY' | 'CLERK_WEBHOOK_SIGNING_SECRET'): string {
  const value = serverEnv()[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

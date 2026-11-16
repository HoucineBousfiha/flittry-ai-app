import { serverEnv } from './env';

/**
 * Whether this server is the live one (security review, 2026-11-16): `SENTRY_ENVIRONMENT=production`
 * (set on EAS Hosting, see docs/release-checklist.md) or a production Node build. Development-only
 * switches are ignored here, whatever the environment says, so a setting copied from `.env` by
 * mistake can't open a hole: Inngest without signatures, App Attest from development builds,
 * RevenueCat's free Test Store, the test notification route.
 */
export function isProduction() {
  return serverEnv().SENTRY_ENVIRONMENT === 'production' || process.env.NODE_ENV === 'production';
}

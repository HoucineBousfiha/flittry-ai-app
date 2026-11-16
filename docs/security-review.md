# Flittry security and App Store review (2026-11-16)

A review of the server (22 API routes, webhooks, background jobs), the app, the keyboard and the release setup, done before deploying. What was found, what was fixed in code, and what still needs a decision or a step from Houcine.

## Fixed in code

| # | Severity | Finding | Fix |
|---|---|---|---|
| 1 | **High** | Plus was granted from any active entitlement in RevenueCat, including **Test Store** purchases (free) and sandbox purchases. Anyone with a Test Store key (from a dev build) could "buy" Plus for free on their own account, and production would accept it. | `src/server/revenuecat.ts`: Plus only from a subscription whose store and environment are trusted (`trustedSubscription`). Sandbox needs `REVENUECAT_ALLOW_SANDBOX=true` (development, TestFlight); the Test Store needs `REVENUECAT_ALLOW_TEST_STORE=true` and is **never** accepted on the live server. Plus granted by hand in RevenueCat (promotional, no subscription) still works. |
| 2 | **High** (if misconfigured) | `INNGEST_DEV` turns off Inngest's signature check. Copied to production by mistake, anyone could run Flittry's background jobs (delete an account, change a plan…). | `/api/inngest` refuses to serve on the live server while `INNGEST_DEV` is set (503, and a fatal message in Sentry). |
| 3 | Medium | The guest limit (10 new guests a day per network) read the caller's address from `X-Forwarded-For`, which a script can fake, so it could make endless guests, each with 3 free replies. | `src/server/guestLimit.ts`: on the live server only Cloudflare's `CF-Connecting-IP` or the last `X-Forwarded-For` entry (added by the proxy) count. |
| 4 | Medium (if misconfigured) | `APP_ATTEST_ALLOW_DEV=true` on the live server would let development builds' attestations count as verified iPhones. | Ignored on the live server (`src/server/appAttest.ts`). |
| 5 | Low | No limit on request size: a huge body could tie up a server instance. | Bodies over 64 KB are refused (413) before parsing (`readBody`). |
| 6 | Low | `/api/push-test` (development button) relied on `NODE_ENV` alone. | Gone on the live server, by one shared check (`src/server/runtime.ts`: `SENTRY_ENVIRONMENT=production` or a production build). |
| 7 | App Store | No privacy manifest. Apple rejects uploads that use "required reason" APIs without declaring why (ITMS-91053); the app and the keyboard use `UserDefaults` (including the App Group). | App: `app.json` → `ios.privacyManifests`. Keyboard: `targets/keyboard/PrivacyInfo.xcprivacy`. Both: no tracking, `UserDefaults` with reasons CA92.1 and 1C8F.1. |
| 8 | App Store | Sign in with Apple was off unless `EXPO_PUBLIC_APPLE_SIGN_IN=true`; a build that forgot it would offer Google sign-in alone (guideline 4.8, rejection). | On unless explicitly `false` (`src/lib/env.ts`); the release checklist marks it required. |

Tests: `src/server/security.test.ts` (10 checks) keeps every server fix in place. 225 backend tests pass.

## Checked and fine

- **Tokens:** device tokens are 256-bit random values; only their SHA-256 hash is stored. Clerk sessions are verified with Clerk's key on every request that needs an account.
- **Ownership:** every route scopes data to the signed-in user (moods, notifications, push tokens, profile); a mood id belonging to someone else is refused (`mood_not_found`, and the delete is a no-op).
- **Sensitive actions:**
  - deleting a signed-in account needs that account's Clerk session, not just a device token;
  - changing the password needs a first-factor check in the last 10 minutes;
  - the new password never enters Inngest.
- **Webhooks:**
  - RevenueCat's secret is compared in constant time;
  - the webhook never grants Plus itself, it only queues a re-check with RevenueCat;
  - Clerk's webhook is verified with Svix.
- **App Attest:** challenges are signed (HMAC), tied to the device key, valid 10 minutes; Apple's certificate chain is checked against the bundle id and team.
- **AI cost:**
  - free users have 3 replies a day per account and per iPhone (the higher count wins);
  - Plus has a fair-use cap of 50 a day across replies, Translate and the tools;
  - the onboarding AI has 10 a day;
  - inputs have length limits (message 2000 characters).
- **Privacy in Sentry:**
  - no request bodies, cookies or query strings, and only `user-agent` and `content-type` headers;
  - AI spans keep no prompt or reply text (`genAI` inputs/outputs off, `recordInputs/recordOutputs: false`);
  - no IP addresses.
- **Secrets:**
  - only `.env.example` is in git;
  - no key shapes found in tracked files or the history;
  - every `EXPO_PUBLIC_*` value is a public key (Clerk publishable, RevenueCat public, Sentry DSN, PostHog).
- **Keyboard:**
  - the guest token lives in the shared Keychain;
  - the clipboard is only read when the user taps Paste (the 1-second check reads `changeCount` only, so no iOS paste banner);
  - no analytics;
  - crash notes contain no typed text;
  - typing works without Full Access;
  - there's a next-keyboard key and a number pad;
  - it never opens the app (4.4.1).
- **App Store rules already met:**
  - AI consent before anything is sent (5.1.1, 5.1.2);
  - account deletion in the app (5.1.1(v));
  - Restore purchases, and the paywall showing price, period, trial terms, Terms and Privacy links (3.1.2);
  - reporting AI content (1.2);
  - the 18+ gate for Sassy.

## Needs a decision or a step from Houcine

1. **Free replies can be raced (Medium, needs your OK).** A call is counted after it finishes (in the `replies-written` Inngest run). A script firing many requests at once on a new account gets them all through before the count lands, for example 30 replies instead of 3. The fix is to reserve the use **in the route**, an atomic database increment before calling the AI, given back if the AI fails. That is a database write in a route, which `AGENTS.md` allows only with your agreement (like the four existing exceptions).
2. **Rotate the Resend API key before launch.** It was pasted in a chat; create a new one in Resend and replace `RESEND_API_KEY`.
3. **Production settings** (see `docs/release-checklist.md`):
   - `SENTRY_ENVIRONMENT=production`;
   - `INNGEST_SIGNING_KEY` set and `INNGEST_DEV` absent;
   - `APP_ATTEST_REQUIRED=true`;
   - `REVENUECAT_ALLOW_TEST_STORE` absent;
   - `REVENUECAT_ALLOW_SANDBOX=true` during TestFlight, removed at App Store launch.
4. **Clerk production instance:** turn on bot protection on sign-up and require email verification (Clerk dashboard → Attack protection).
5. **Database:** give the production server a Neon role with access to Flittry's tables only (not the owner role), and turn on Neon's point-in-time restore.
6. **App Store Connect:**
   - age rating answers that match Sassy (mature, suggestive themes, 18+ gate in the app);
   - the App Privacy label (the pasted message as Other User Content, App Functionality, not linked, no tracking);
   - App Review notes on OpenAI and the consent screen.
7. **Known residual risks (accepted):**
   - **Several device keys from one iPhone:** a single real iPhone can attest several device keys. Each still gets only 3 free replies a day, and new guests are limited per network.
   - **Keyboard detection:** the app reads iOS's keyboard list (`AppleKeyboards`) to tell whether Flittry's keyboard is added. Apple has accepted this, and the app falls back to asking the keyboard itself.

# Flittry: App Store release (v1.0.0)

The live checklist for the first App Store release. Guide: `release-kit/MOBILE_APP_RELEASE_PLAYBOOK.md` (adapted to Flittry). `PLAN.md` Decisions win where they differ. Started 2026-11-16, branch `release/v1`.

| Item | Value |
|---|---|
| App name (store) | **Flittry: AI Keyboard & Replies** (30/30) |
| Subtitle (EN) | **Rizz, Flirt & Text Assistant** (28/30) |
| Name under the icon | Flittry (`app.json` → `name`) |
| Bundle IDs | App `com.houcine-expo.flittry-ai-app`; keyboard `com.houcine-expo.flittry-ai-app.keyboard` (own provisioning profile) |
| Apple Team ID | `PTSLRDC539` |
| App Group | `group.com.houcine-expo.flittry-ai-app` |
| URL scheme | `flittryaiapp` |
| App email | flittry.contact@gmail.com |
| Domain | flittry.com (Cloudflare; website live in EN/FR/AR; help page is `/support`) |
| Server URL | `https://flittry.expo.app` (EAS Hosting) |
| Languages | English, French, Arabic (full right to left) |
| Runs on iPad? | **No**: iPhone only (Houcine, 2026-11-16), no iPad screenshots |
| Subscriptions | Flittry Plus, entitlement `plus`, offering `default`: `flittry_plus_yearly` $19.99 with 7-day free trial (`$rc_annual`), `flittry_plus_weekly` $0.99 (`$rc_weekly`) |
| App Store Connect app | Apple ID `6835651909`, SKU `flittry-ios` |
| Version | 1.0.0; build numbers on EAS (`appVersionSource: remote`, `autoIncrement`) |

## Steps

- [x] **1. Audit** (2026-11-16): lint, typecheck, 235 tests pass. Gaps found are listed below.
- [x] **2. Apple account** (screenshots 2026-11-16): Paid Apps ✅ Active (to Oct 14, 2027), Free Apps ✅, bank CIH ✅, W-8BEN ✅, DSA ✅, Small Business Program ✅ (welcome email 2026-11-13, 15%). iCloud mail fixed before submission ✅ (Houcine, 2026-11-17). Note: the legal address has lowercase words (shown publicly in the EU); fixing it locks Business 24 h, so later
- [x] **3. App Store Connect**: app record ✅ (2026-11-16, Apple ID `6835651909`, SKU `flittry-ios`, bundle `com.houcine-expo.flittry-ai-app` registered by Xcode as "XC …"), `ascAppId` in `eas.json` ✅; subscription group "Flittry Plus" ✅ (ID 22587139, display name EN/FR/AR, "Use App Name"); `flittry_plus_yearly` ✅ (Apple ID 6835652732, $19.99, 174/175 countries, free 1-week intro offer, App Store only, multiseat not allowed, names EN/FR/AR) and `flittry_plus_weekly` ✅ (6835652563, $0.99, same setup, no offer) — review screenshot still to add (step 13); price lists to re-check unfolded in the purchase-test table; Pricing and Availability ✅ (base US, Free, 174 available / China mainland not, Apple Silicon Mac and Vision Pro off, Public)
- [x] **4. Database**: decision ✅ one Neon database for dev and prod (B); project `Flittry-ai-app` (frosty-bird-55417789), branch `production`, AWS US East 2 (Ohio), Free plan; history window ✅ 6 h (Free max); migrations ✅ (10 applied, 12 tables); limited role `flittry_server` ✅ (no superuser / createrole / createdb / neon_superuser; SELECT, INSERT, UPDATE, DELETE on the 12 tables; default privileges for future tables from `neondb_owner`), password rotated once after it showed in a screenshot, connection tested 2026-11-16; production `DATABASE_URL` (this role) in `.env.production.local`. Migrations keep running from the Mac with the owner role. **Open:** Launch plan for a 7-day window before or soon after launch (costs money, Houcine decides); limited server role, point-in-time restore, migrations checked with SQL
- [x] **5. Inngest** production keys ✅ (2026-11-16): `INNGEST_EVENT_KEY` and `INNGEST_SIGNING_KEY` (`signkey-prod-…`) from the commented lines in `.env` → `.env.production.local`; `INNGEST_SERVE_ORIGIN` after the deploy. Keys checked for real at the Inngest sync (step 10)
- [~] **6. Clerk** production instance: dev settings checked ✅ (email + code, no username, password 8+, Apple + Google); app renamed "Flitry AI" → "Flittry" ✅; production instance created ✅ (`pk_live_` decodes to `clerk.flittry.com`, keys in `.env.production.local`); DNS ✅ (clerk, accounts, clkmail, clk/clk2 DKIM, all DNS only); iOS app + redirect `flittryaiapp://sso-callback` ✅; Apple custom credentials ✅ (Services ID `com.houcine-expo.flittry-ai-app.signin`, Key ID `69ZA7W9BYM`, .p8 in Downloads: back it up outside the repo); Apple email sources ✅ (`bounces+119026490@clkmail.flittry.com`, `send.flittry.com`, `hello@flittry.com`). Google custom credentials ✅ (Google Cloud project "Flittry", Auth Platform External + In production, branding with flittry.com links and no logo, Web client "Flittry Clerk" with redirect `https://clerk.flittry.com/v1/oauth_callback`; Clerk Google: Enabled); Google secret rotation + bot protection: Houcine said done (2026-11-17, not checked by screenshot). Device Trust **off** ✅ (2026-11-17, for App Review; turn back on after approval if wanted)
- [~] **7. RevenueCat** production: App Store app "Flittry (App Store)" ✅ (IAP key `UDKF7MZMT4` and ASC API key `2K479CBYVS` Valid credentials, vendor 94991135; key files in `~/Documents/apps/flittry - keys/`); App Store Server Notifications set by RevenueCat in ASC ✅ (check Production + Sandbox V2 in the purchase-test table); products imported and attached to `plus` and to `default` `$rc_annual` / `$rc_weekly` ✅ ("Missing Metadata" until the review screenshot, step 13); `appl_…` key in `.env.production.local` ✅. Left: Small Business start date in RevenueCat (2026-11-13), webhook to the live server (step 10)
- [x] **8. Resend / DNS**: DKIM ✅, SPF on `send.flittry.com` ✅ (Resend CNAME), root SPF `v=spf1 include:send.flittry.com ~all` ✅ (added 2026-11-17, one record), DMARC `v=DMARC1; p=none;` ✅ (added 2026-11-17)
- [x] **9. Code and env** (2026-11-17, branch `release/v1`, not committed yet): server export fixed ✅ (iOS `Settings` and `Appearance.setColorScheme` were read during Expo's web render: `src/lib/settings.ts` + `settings.web.ts` stand-in); 23 routes → one catch-all `src/app/api/[...path]+api.ts` + `src/server/router.ts`, handlers in `src/server/routes/` ✅ (server bundle ~159 MB → ~15 MB; `router.test.ts`; 240 tests pass); `deploy:server` and `env:push` scripts ✅; `scripts/push-production-env.mjs` with refuse list and value checks, `--check` mode ✅; `.env.production.local` complete ✅ (placeholders until the deploy: `EXPO_PUBLIC_API_URL`, `INNGEST_SERVE_ORIGIN`, `CLERK_WEBHOOK_SIGNING_SECRET`; `SENTRY_AUTH_TOKEN` to create); App Attest doc bug fixed ✅. Houcine tested the dev server (app, AI reply, Inngest run) ✅; committed `e49ea35`; `eas init` ✅ (project @houcine-expo/flittry-ai-app, ID `65d1aa60-4c50-4715-a6ae-977432765cb8`; app.json keeps only `projectId` and `owner`, the plugins add the keyboard extension themselves)
- [x] **10. Deploy** (env: 29 variables uploaded to EAS production 2026-11-17; name `flittry`): first deploy ✅ `https://flittry.expo.app` (bundle ~15 MB, no startup error); checks ✅ config 200, protected routes 401, `/api/inngest` GET 401 unsigned, RevenueCat webhook 401 without the secret, Clerk webhook 400 without a signature, `/api/push-test` gone (404), unknown path 404, wrong method 405; Inngest registered (`PUT /api/inngest` → "Successfully registered", serve origin `https://flittry.expo.app`) ; Inngest Production ✅ (app `flittry`, `https://flittry.expo.app/api/inngest`, 24 functions, edge); RevenueCat webhook ✅ ("Flittry server", both environments, new secret; RevenueCat test event 200 at 01:16:41, checked in Expo Hosting requests); Clerk webhook ✅ (`user.created/updated/deleted`, secret in EAS, redeployed; signed harmless `session.created` → 200, bad signature → 400); Inngest re-synced after the redeploy. Sentry production test event ✅ (FLITTRY-AI-SERVER-8, environment production; resolve it); production alerts ✅ (email: "Flittry · App crashes (production)" 6358233, "Flittry · Server errors (production)" 6358234, "Flittry · Errors spike (production)" 6358235, >20 events/h). `SENTRY_AUTH_TOKEN` ✅ (org token, EAS secret); 31 variables in EAS production the server to EAS Hosting, then webhooks (RevenueCat, Clerk), Inngest sync, App Store Server Notifications, a Sentry test error
- [x] **11. Before the build** (2026-11-17): `expo-updates` ~58.0.22 installed, `runtimeVersion` appVersion, `updates.url` https://u.expo.dev/65d1aa60-…, channels development/preview/production ✅; `usesNonExemptEncryption: false` ✅; production `node: 24.21.0` ✅; expo-doctor 20/20 ✅, lint, typecheck, 240 tests, server export ✅; resolved production config checked (Sign in with Apple entitlement, App Attest production, App Group). ⚠️ The development build must be rebuilt (native change) before local testing again
- [x] **12. Production build + TestFlight**: build 1.0.0 (1) ✅ 2026-11-17 (EAS build `11e6d77d-e2e4-4742-88f9-7beef01beb3d`; distribution certificate shared with PETTO/Neem, provisioning profiles for the app and the keyboard, push key `NW4LKDTA2S` reused); submitted to App Store Connect ✅ (ASC API key `H82CPNM232`). Installed from TestFlight ✅; full test ✅ (Houcine, 2026-11-17: onboarding, EN/FR/AR, light/dark, keyboard with and without Full Access, free limit, sign-in, sandbox purchase, email, Restore, account deletion); no production errors in Sentry. Website with the 16+ terms deployed ✅ Note: the upload archive is 718 MB (design/marketing files): add an `.easignore` later
- [~] **13. App Store page** (App Information, age rating 16+, App Compliance (DSA trader; China security assessment and AIGC: No), App Privacy (12 types, linked, no tracking, published), version 1.0 texts EN/FR/AR, review information ✅ 2026-11-17; draft: `docs/app-store-listing.md`, EN/FR/AR texts checked by `node scripts/check-listing.mjs`, URLs, category, App Privacy answers, age rating answers, review notes; to paste in App Store Connect) (texts EN/FR/AR, URLs, App Privacy, age rating, screenshots, review notes, subscription screenshot), purchase test, Submit for Review (manual release)
- [ ] **14. After approval**: release, remove `REVENUECAT_ALLOW_SANDBOX`, `appStoreUrl` on the website, `EXPO_PUBLIC_APP_STORE_URL`, update `PLAN.md` and the playbook

## Gaps found in the audit (2026-11-16)

| Gap | Fix (step) |
|---|---|
| ~~Server export fails~~ | Fixed: the real cause was iOS-only `Settings` read at load (9) |
| ~~23 separate API routes (159 MB)~~ | Fixed: one catch-all route, ~15 MB (9) |
| ~~No `deploy:server` script~~ | Added (9) |
| ~~`EXPO_PUBLIC_API_URL` and `expo-router` `origin` not set~~ | Set to `https://flittry.expo.app` (10) |
| ~~No `.env.production.local`, no upload script~~ | Done (9) |
| ~~No `expo-updates`~~ | Installed and configured (11) |
| ~~`usesNonExemptEncryption` not set~~ | `false` (11) |
| ~~No EAS project id; no `ascAppId`; `node` not pinned~~ | Done (3, 9, 11) |
| ~~`EXPO_PUBLIC_APPLE_SIGN_IN` build-time~~ | `true` in EAS production; the upload script enforces it (9) |
| ~~`docs/release-checklist.md` said `EXPO_PUBLIC_APP_ATTEST=1`~~ fixed; the code needs `true` | Production: `EXPO_PUBLIC_APP_ATTEST=true`, `APP_ATTEST_ENVIRONMENT=production`, App Attest capability on the App ID (9) |
| ~~`SENTRY_AUTH_TOKEN` empty~~ | Org token created, EAS secret (10) |
| ~~No Sentry alert filtered on `environment = production` for Flittry~~ | 3 production alerts created (10) |

**Kept out of production** (unused in code): `FIREBASE_*`, `BILLING_PROVIDER`, `ENABLE_MOCK_PURCHASES`, `FACE_CROP`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY`, `EMAIL_TEST_RECIPIENT`, `EXPO_PUBLIC_PRIVACY_EMAIL`, `IMAGEKIT_PUBLIC_KEY`, `IMAGEKIT_PRIVATE_KEY` (local upload script only). **Development only** (refused by the upload script): `INNGEST_DEV`, `APP_ATTEST_ALLOW_DEV`, `REVENUECAT_ALLOW_TEST_STORE`, `EXPO_PUBLIC_REVENUECAT_TEST_STORE_API_KEY`.

## Decisions

| Date | Decision | Why |
|---|---|---|
| 2026-11-16 | iPhone only, no iPad | `PLAN.md` Decisions; no iPad screenshots needed |
| 2026-11-16 | Store name carries search words (name under the icon stays "Flittry") | Apple's search weighs the name and subtitle most |
| 2026-11-16 | Name "Flittry: AI Keyboard & Replies", subtitle "Rizz, Flirt & Text Assistant" (EN). FR/AR versions at step 13 | Search words people type (AI keyboard, rizz, flirt); no word repeated. Risk accepted: "rizz/flirt" draws review attention to Sassy |
| 2026-11-16 | China mainland left out of availability | AI apps there need an AIGC filing and a security assessment (App Compliance); can be added later |
| 2026-11-16 | Subscription texts: EN "Unlimited AI replies, Translate, Rewrite and your moods", FR "Réponses IA illimitées, Traduire et vos humeurs", AR "ردود ذكية بلا حدود، ترجمة، إعادة صياغة وأمزجتك"; names Yearly/Annuel/سنوي, Weekly/Hebdo/أسبوعي | Same words as the app; Apple counts accented letters double, so the FR text is shorter |
| 2026-11-16 | Family Sharing off, multiseat not allowed, App Store only | One person per account; Family Sharing can't be turned off later |
| 2026-11-16 | Database: **keep one Neon database** for dev and production (option B; the playbook recommends two) | Houcine's choice, as in `PLAN.md` Decisions. Accepted trade-off: test data sits next to real users, and a mistake from the Mac can reach real data. Mitigation: a limited role for the live server, point-in-time restore on, no destructive migrations without asking, test rows cleaned before launch |
| 2026-11-17 | One catch-all API route instead of 23 files | Each `+api.ts` file is bundled with its own copy of every library: 159 MB, far past EAS Hosting's startup limit (PETTO failed at 58 MB). Now ~15 MB. Same URLs |
| 2026-11-17 | Shared keys copied from `.env` to production (OpenAI, Resend, Sentry, ImageKit, PostHog, RevenueCat secret); new values for `REVENUECAT_WEBHOOK_AUTH` and `APP_ATTEST_SECRET` | Houcine's choice: same services, less setup; the webhook and attestation secrets differ per environment |
| 2026-11-17 | Age rating **16+**; terms and privacy minimum age raised from 13 to 16 (EN/FR/AR), Sassy stays 18+ | Apple's result for frequent suggestive themes (Sassy); the terms must not allow a younger age than the rating. If Apple calculates lower, override to 16+ |
| 2026-11-17 | **Automatic release** after approval (Houcine), not manual as the playbook suggests | Houcine's choice. Consequence: the app goes live as soon as Apple approves; the after-launch steps (step 14) start then, and `REVENUECAT_ALLOW_SANDBOX` must stay on until the approval is in |

# Flittry: release to the App Store (prompt for a new session)

Paste everything below the line into a new Claude Code session opened in this project.

---

Flittry is finished in development and I want to publish it on the App Store (iOS only for now).
You are my senior mobile release lead. Guide me through the release **one step at a time**, and
check every step with me before moving on.

## Read first, before you say anything

1. `release-kit/MOBILE_APP_RELEASE_PLAYBOOK.md`: the release guide. Follow its order and its rules
   (section 0), adapted to Flittry with the facts below.
2. `release-kit/PAYWALL_SUBSCRIPTIONS_PLAYBOOK.md`: only for the subscription and purchase steps.
3. `release-kit/README.md`, `release-kit/.env.template`, `release-kit/scripts/push-production-env.mjs`.
4. `AGENTS.md` (project rules), `PLAN.md` (what's built, and the Decisions section, which wins
   over the playbook where they differ), `docs/release-checklist.md`, `docs/security-review.md`.
5. `package.json`, `app.json`, `eas.json`, `targets/keyboard/expo-target.config.js`, `src/lib/env.ts`,
   `src/server/env.ts`.
6. `.env`: **names only**. Never print a value, not even partly beyond a prefix and length.

Then start with the playbook's **section 3 audit** and give me the status table
(✅ ready / ⚠️ to verify / ❌ to do) **before any instruction**. Check the real state yourself with
read-only commands (git, reading files, `dig`, `curl` on public URLs, `npx eas-cli@latest whoami`,
`npx eas-cli@latest env:list`). Don't trust this prompt blindly: facts may have changed since it
was written (2026-11-16).

## How to guide me (very important)

- **One step at a time.** Exact clicks and button names in **bold**, exact commands in code blocks.
- **Ask me for a screenshot at every step**, and read it carefully (zoom on small text). Point out
  anything wrong you see, even if I didn't ask: a red status, an old value, a typo, the wrong
  environment (Development vs Production) at the top of a dashboard.
- **If a step is already done** (many are, see below), don't make me redo it. Tell me it should
  already be in place, say exactly where to look, and ask for a **screenshot to verify** it. Only
  if the screenshot shows something missing or wrong, guide me through fixing it.
- After each step, tell me in **one sentence** what it was for.
- Keep the language simple: English isn't my first language. Short sentences, tables.
- Keep `docs/app-store-release.md` as the release checklist (the playbook's "Fill these in first"
  table at the top), tick steps as they finish, and add what was decided and why.

## Hard rules

- **Never print a secret** (keys, passwords, tokens, connection strings). To check an env file,
  show names and whether each is set / empty / `<placeholder>`. If I paste a secret, tell me.
- **Never run, start or build the app** yourself (no `expo start`, `expo run`, `eas build`,
  `xcodebuild`, `pod install`, simulators). I run builds; you give me the command.
- **Ask me before** anything that deploys, builds in the cloud, submits, publishes an update,
  uploads secrets, changes a production dashboard, reads the production database, or costs money.
- **Git:** work on a new branch (e.g. `release/v1`), commit only the files you changed, by path,
  never `git commit -a`. Other sessions may share this checkout. Commit or push only when I ask.
- Follow `AGENTS.md`: Inngest for backend writes (five agreed exceptions listed there), ImageKit for
  images, light/dark, EN/FR/AR. Run `npx expo lint` and `npx tsc --noEmit` (and `npm test`) before
  saying any code change is done. Use `npx expo install` for packages.
- Don't trust memory for fast-moving things (Expo SDK 58, EAS, App Store Connect, Clerk): read the
  current docs (`https://docs.expo.dev/versions/v58.0.0/`, `https://docs.expo.dev/llms.txt`).

## What Flittry is (fill the playbook's table from this, then verify)

| Item | Value |
|---|---|
| App | Flittry: an AI keyboard for iPhone (custom keyboard extension + the app), replies in five "moods" |
| Store name | Flittry (check the full store name and subtitle with me) |
| Bundle IDs | App `com.houcine-expo.flittry-ai-app`; keyboard extension `com.houcine-expo.flittry-ai-app.keyboard` (its own provisioning profile) |
| Apple Team ID | `PTSLRDC539` |
| App Group | `group.com.houcine-expo.flittry-ai-app` (app + keyboard; shared Keychain for the guest token) |
| URL scheme | `flittryaiapp` |
| Version | `1.0.0` (`app.json`), build numbers remote (`appVersionSource: remote`, `autoIncrement`) |
| Languages | English, French, Arabic (full right to left) |
| iPad | Not supported (`supportsTablet` not set): confirm with me, then no iPad screenshots |
| Domain | **flittry.com**, bought on Cloudflare, website already deployed there (Astro, `website/`, Cloudflare Workers via Wrangler; Privacy, Terms, Help, Contact, Follow pages live in EN/FR/AR) |
| Support email | flittry.contact@gmail.com |
| Subscriptions | Flittry Plus, entitlement `plus`, offering `default`: `flittry_plus_yearly` ($19.99, 7-day free trial, package `$rc_annual`) and `flittry_plus_weekly` ($0.99, package `$rc_weekly`) |
| Age | 18+ gate inside the app for the "Sassy" mood (suggestive, never explicit) |

## Tools already set up (verify with screenshots, don't redo)

| Tool | State today |
|---|---|
| **Apple Developer Program / App Store Connect** | My account exists and is set up (membership, agreements, bank, tax, DSA: verify, don't redo). **Don't start from creating the developer account.** Check with me whether the Flittry app record, the subscription group and the two products already exist in App Store Connect; if not, guide me to create them. |
| **Expo account** | Exists. `eas init` has **not** been run yet (no `extra.eas.projectId` in `app.json`). |
| **Cloudflare** | Owns flittry.com, hosts the website, "Always Use HTTPS" on. DNS is where Clerk, Resend and Apple records go. |
| **Resend** | flittry.com **verified** (region Ireland), sender `Flittry <hello@flittry.com>`, replies to support. Subscription emails already built. Keep the current key (my decision). Verify SPF has exactly one record, DKIM and DMARC with `dig`. |
| **Sentry** | Org `imhcndev`, projects `flittry-ai-app` (app + keyboard) and `flittry-ai-server`. `SENTRY_AUTH_TOKEN` is in `.env`. Check "Prevent Storing of IP Addresses" is on and production alerts exist. |
| **PostHog** | EU project "Flittry", strict allowlist of events, IP discarded. Key in `.env`. |
| **RevenueCat** | Project exists, offering/entitlement/products configured, Test Store used in development, webhook tested through ngrok. Production needs: the App Store app with valid IAP + ASC API keys, App Store Server Notifications (V2, production and sandbox), App Store products imported and attached, the `appl_…` public key, and the webhook pointed at the live server. |
| **Clerk** | Development instance in use (Apple, Google, email + password with code). The **production instance is not created yet**: guide me (playbook 4.5), including bot protection, email verification, native iOS app, Sign in with Apple custom credentials, Google OAuth, Device Trust off before review. |
| **Neon** | One database used so far. `PLAN.md` Decisions say "one `DATABASE_URL` for dev and prod", but the playbook recommends a separate production project. **Ask me which one**, recommend one, and explain the trade-off simply. Either way: a limited role for the server (not the owner), point-in-time restore on, migrations verified with SQL I run myself. |
| **Inngest** | Used with the local Dev Server (`INNGEST_DEV` in `.env`). Production keys (`INNGEST_EVENT_KEY`, `INNGEST_SIGNING_KEY`) are **not** in `.env` yet. The server refuses to serve `/api/inngest` in production while `INNGEST_DEV` is set. |
| **OpenAI** | Flittry's AI is **OpenAI**, not Claude (ignore the playbook's `CLAUDE_API_KEY`): `OPENAI_API_KEY` in `.env`, replies on priority processing. Remind me to set a monthly spend limit and to check the Zero Data Retention request. |
| **ImageKit** | All app images; keys in `.env`. Only `EXPO_PUBLIC_IMAGEKIT_URL_ENDPOINT` goes into the app. |
| **App Attest** | Built (`APPLE_TEAM_ID`, `APP_ATTEST_SECRET`). Production: `APP_ATTEST_REQUIRED=true`, `APP_ATTEST_ALLOW_DEV` absent. |

`.env` also has names that look unused or development-only (`FIREBASE_*`, `BILLING_PROVIDER`,
`ENABLE_MOCK_PURCHASES`, `FACE_CROP`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY`, `EMAIL_TEST_RECIPIENT`,
`EXPO_PUBLIC_REVENUECAT_TEST_STORE_API_KEY`, `REVENUECAT_ALLOW_TEST_STORE`, `INNGEST_DEV`,
`APP_ATTEST_ALLOW_DEV`): check in the code whether each is used, and keep dev-only ones out of
production.

## Gaps I already know about (confirm in the audit, then fix in the right step)

1. **EAS Hosting startup limit:** the server has **23 separate `src/app/api/**/*+api.ts` routes**.
   The playbook (4.9) saw "Script startup exceeded CPU time limit" with many routes. Run a test
   server export first; if it's too big, propose the single catch-all route + router table the
   playbook describes, with a test that every route is in the table. Ask before refactoring.
2. **No server deploy script:** add `deploy:server` as in the playbook (`EXPO_NO_DOTENV=1`,
   `--environment production`, `--no-source-maps`).
3. **The app doesn't know the live server yet:** set `EXPO_PUBLIC_API_URL` for production (the app
   reads it in `src/lib/env.ts`) and the `expo-router` `origin` in `app.json`.
4. **No `.env.production.local` yet:** create it from `release-kit/.env.template` adapted to
   Flittry's real names (`src/server/env.ts`, `src/lib/env.ts`, `docs/release-checklist.md`), copy
   `release-kit/scripts/push-production-env.mjs` into `scripts/` and add Flittry's dev-only names
   to its refuse list. I fill the values; you never see them.
5. **Production server settings** (from `docs/security-review.md`): `SENTRY_ENVIRONMENT=production`,
   Inngest keys set and `INNGEST_DEV` absent, `INNGEST_SERVE_ORIGIN`, `APP_ATTEST_REQUIRED=true`,
   `REVENUECAT_ALLOW_SANDBOX=true` during TestFlight and review (removed after launch),
   `REVENUECAT_ALLOW_TEST_STORE` and `APP_ATTEST_ALLOW_DEV` absent, `MIN_APP_VERSION` and
   `AI_PAUSED` empty.
6. **No `expo-updates`:** install and configure it before the first store build (playbook 4.11),
   and check the `app.json` diff.
7. **`ios.config.usesNonExemptEncryption: false`** is not set.
8. **`eas init`** not run; `eas.json` `submit.production` has no `ascAppId` yet; check the
   production profile's `node` version matches mine.
9. Check **native Sign in with Apple** is what the iOS app uses (`AuthSheet`), and that
   `EXPO_PUBLIC_APPLE_SIGN_IN` isn't `false`.

## Flittry-specific App Store points

- **Keyboard extension (guideline 4.4.1):** it works without Full Access, never opens the app, has a
  next-keyboard key; Full Access is only for the AI. Review notes must explain how to add the
  keyboard (Settings → General → Keyboard → Keyboards → Add → Flittry → Allow Full Access) and how to
  try a reply (copy a message, tap Paste in the keyboard, pick a mood).
- **No demo account needed:** Flittry starts as a guest; sign-in is optional. Say so in the notes,
  and that purchases work in sandbox.
- **AI and privacy:** AI consent screen before anything is sent (5.1.1, 5.1.2), OpenAI named,
  account deletion in Profile, report button on AI content (1.2). App Privacy label from the
  privacy policy and SDKs: the pasted message as Other User Content (App Functionality, not
  linked, no tracking), crash and performance data (Sentry), product interaction (PostHog), purchase
  history (RevenueCat), email and user ID for signed-in users; no tracking.
- **Age rating:** answer honestly for the 18+ "Sassy" mood (suggestive themes), and check it against
  the Terms' minimum age.
- **Screenshots:** done in EN/FR/AR at 1206 × 2622 in `marketing/app-store-screenshots` (the
  required "Dynamic Island, medium" size). Check the current accepted sizes with me.
- **Subscription review screenshot:** a plain capture of the real paywall (both plans, prices,
  trial, buy button, Terms / Privacy / Restore).
- **Pricing and Availability** must be set (Free, all countries; untick Apple Silicon Mac and Vision
  Pro), or the products don't load in TestFlight (playbook 4.6, 4.14).
- After launch: remove `REVENUECAT_ALLOW_SANDBOX`, put the App Store link in `website/src/lib/site.ts`
  (`appStoreUrl`), redeploy the website.

## Order (adapt the playbook to Flittry)

1. Audit + status table (section 3), then the release checklist file.
2. Verify the account-level Apple setup with screenshots (Business: agreements Active, bank, tax,
   DSA; Small Business Program).
3. App Store Connect: the app record, subscription group and products, Pricing and Availability,
   `ascAppId` (create what's missing, verify what exists).
4. Database decision, then production database, limited role, migrations, SQL check.
5. Inngest production keys.
6. Clerk production instance (full 4.5, Apple + Google custom credentials, DNS in Cloudflare).
7. RevenueCat production (App Store app, keys, server notifications, products, `appl_…` key).
8. Resend / DNS verification (already set up: verify only).
9. `eas init`, `.env.production.local`, the env upload script, the code gaps above (on the branch,
   tested, then committed when I say).
10. Deploy the server to EAS Hosting, then connect the webhooks (RevenueCat, Clerk), Inngest sync,
    the App Store Server Notifications, a Sentry test error.
11. Before the first build: lint, typecheck, tests, `expo-doctor`, `expo-updates`, encryption flag.
12. Production build and TestFlight (I run the commands), the full test on my iPhone (EN/FR/AR,
    light/dark, the keyboard with and without Full Access, onboarding, a sandbox purchase, Restore,
    emails, account deletion), reading Sentry when something fails.
13. The App Store page (texts in the three languages with a length check, URLs, App Privacy, age
    rating, screenshots, review notes, subscription screenshots), the purchase-test table (4.14),
    then Submit for Review with manual release.
14. After approval: release, then the after-launch items, and update `PLAN.md` (M11) and the
    playbook with anything new we learned.

Start now with the reading and the audit table. Don't give me any instruction before the table.

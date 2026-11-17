# Flittry release checklist

The steps from "the app is stable" to TestFlight and the App Store. Nothing here is done yet: each step is run by Houcine when the app is ready (PLAN.md → M11). The build profiles are in `eas.json`.

## 1. Link the app to EAS (once)

1. `npx eas-cli@latest login` (your Expo account).
2. `npx eas-cli@latest init`: creates the EAS project and adds its id to `app.json` (`extra.eas.projectId`). Commit that change.
3. Build numbers are kept on Expo's servers (`appVersionSource: "remote"`) and go up by one on every production build. The version people see stays `version` in `app.json` (1.0.0 for the first release).

## 2. Settings for the builds (EAS environment variables)

Your `.env` is not uploaded to the build servers, so everything the app reads at build time is set on EAS, per environment (development, preview, production):

```bash
npx eas-cli@latest env:set --name EXPO_PUBLIC_API_URL --value https://<your-eas-hosting-address> --environment production --visibility plaintext
```

- **Plain text** (the app's public settings, safe in the app): `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_WEBSITE_URL`, `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` (the live key, `pk_live_…`), `EXPO_PUBLIC_REVENUECAT_IOS_API_KEY` (the App Store key, not the Test Store one), `EXPO_PUBLIC_SENTRY_DSN`, `EXPO_PUBLIC_POSTHOG_KEY`, `EXPO_PUBLIC_POSTHOG_HOST`, `EXPO_PUBLIC_IMAGEKIT_URL_ENDPOINT`, `EXPO_PUBLIC_SUPPORT_EMAIL`, `EXPO_PUBLIC_PRIVACY_EMAIL`, `EXPO_PUBLIC_APP_ATTEST=true` (exactly `true`: `app.config.js` checks it; with `APP_ATTEST_ENVIRONMENT=production`), `EXPO_PUBLIC_APPLE_SIGN_IN=true` (required: the App Store wants Sign in with Apple next to Google; it's on unless set to `false`), and `EXPO_PUBLIC_APP_STORE_URL` once the App Store page exists.
- **Sensitive** (readable by the build, hidden in logs): `SENTRY_AUTH_TOKEN`, so release builds upload source maps and dSYMs and Sentry's crash reports stay readable. Never with the `EXPO_PUBLIC_` prefix.

  ```bash
  npx eas-cli@latest env:set --name SENTRY_AUTH_TOKEN --value <token> --environment production --visibility sensitive
  ```

- Check with `npx eas-cli@latest env:list --environment production`.
- Leave out in production: `EXPO_PUBLIC_REVENUECAT_TEST_STORE_API_KEY` (Test Store only).

## 3. Deploy the server (EAS Hosting)

Only once the app is stable (Decisions → Backend).

1. Server settings on EAS Hosting (the ones without `EXPO_PUBLIC_`): `DATABASE_URL`, `OPENAI_API_KEY`, `CLERK_SECRET_KEY`, `CLERK_WEBHOOK_SIGNING_SECRET`, `REVENUECAT_SECRET_API_KEY`, `REVENUECAT_PROJECT_ID`, `REVENUECAT_WEBHOOK_AUTH`, `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_REPLY_TO`, `IMAGEKIT_*`, `FIREBASE_*` (if used), `APPLE_*`, `APP_ATTEST_SECRET`, `SENTRY_DSN`, `SENTRY_ENVIRONMENT=production`, `INNGEST_EVENT_KEY`, `INNGEST_SIGNING_KEY`. Not in production: `INNGEST_DEV`, `ENABLE_MOCK_PURCHASES`, `APP_ATTEST_ALLOW_DEV`, `EMAIL_TEST_RECIPIENT`.
2. `APP_ATTEST_REQUIRED=true` (free replies only from the real app on a real iPhone).
   - Two switches you can change later without an app update: `MIN_APP_VERSION` (leave empty at launch; set it to ask older builds to update) and `AI_PAUSED=true` (pauses the AI features with a calm "back soon", e.g. during an OpenAI outage). The app reads them from `GET /api/config`.
3. Deploy, then point the outside services at the live address:
   - RevenueCat → Integrations → Webhooks: `https://<address>/api/webhooks/revenuecat` (same `Authorization` value).
   - Clerk → Webhooks: `https://<address>/api/webhooks/clerk`.
   - Inngest Cloud → Apps → sync `https://<address>/api/inngest`.
4. Production database: run the migrations (`npm run db:migrate` with the production `DATABASE_URL`).

## 4. App Store Connect

1. Create the app (bundle id `com.houcine-expo.flittry-ai-app`), the subscription group and the two products (`flittry_plus_yearly` with the 7-day trial, `flittry_plus_weekly`), and attach them in RevenueCat (offering `default`, entitlement `plus`).
2. App Review notes: Flittry uses OpenAI, what is sent, and where consent is asked; how to try the keyboard (Settings → Keyboards → Flittry → Allow Full Access).
3. App Privacy label: the pasted message as "Other User Content" for App Functionality, not linked, not used for tracking; crash data; product interaction (PostHog).
4. Screenshots (EN/FR/AR), description, keywords, support and privacy URLs (flittry.com).
5. Add the App Store app id to `eas.json` → `submit.production.ios.ascAppId`.

## 5. Build and send to TestFlight

```bash
npx eas-cli@latest build --platform ios --profile production
npx eas-cli@latest submit --platform ios --profile production
```

Then in TestFlight: the full check on a real iPhone (PLAN.md → M11 manual QA) in the three languages and both themes, including the keyboard with and without Full Access, a purchase with a sandbox account, Restore, and the reply time in Sentry.

## 6. After the App Store approves

- Website: paste the App Store link in `website/src/lib/site.ts` (`appStoreUrl`), then `npm run deploy` in `website/`. The nav button drops "Soon" and opens the App Store.
- App: `EXPO_PUBLIC_APP_STORE_URL` (Share and Rate in Settings).

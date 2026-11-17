This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Plan

`PLAN.md` is the project's living to-do list. Read it before starting any feature or change, and update it when the work is done: tick finished tasks, add new ones where they belong, mark blocked ones, and add a line to its change log. Its Decisions section overrides the product PDF where they differ.

## Implementation rules (every feature)

Every feature, screen or component must follow these before it counts as done:

1. **Images go through ImageKit.** Every image the app uses, shows or saves is uploaded to ImageKit and loaded from its URL (with ImageKit transforms for size and format), not shipped as a loose file in the JS bundle. Exceptions, because they must work offline or before the app runs:
   - the app icon and splash screen (from `design/Flittry Logo Kit` and `design/splash-screens`, set in `app.json`);
   - images inside the keyboard extension (mascots and their states): they are bundled in the keyboard because it has no network without Full Access and a tight memory limit.
   Keep the ImageKit private key on the server only; the app uses `EXPO_PUBLIC_IMAGEKIT_URL_ENDPOINT`.
2. **Light and dark mode.** Every UI works and looks right in both themes, using the design tokens from `design/Flittry Design System` (no hard-coded colors). Check both themes before marking a task done. This includes the keyboard extension.
3. **Three languages: English, French, Arabic.** All user-facing text (app, onboarding, paywall, keyboard panel, errors, notifications) is translated into EN/FR/AR. No hard-coded strings. Arabic uses full right-to-left layouts; leave room for longer French text.

## Every backend action runs through Inngest (fundamental)

Every action the backend performs (a change to the database, a notification, a call to an outside service, a scheduled or delayed job) runs as an **Inngest function**, so each one appears as a run in the Inngest dashboard (http://localhost:8288 in development). No exceptions without asking Houcine first.

- **API routes** (one handler file per path in `src/server/routes/`, listed in `src/server/router.ts` and served by the single catch-all `src/app/api/[...path]+api.ts`; never add another `+api.ts` file: each one is bundled with its own copy of every library and EAS Hosting can't start it) only authenticate, validate, check rules, then hand the action to Inngest with `queue(event)` from `src/server/inngest/queue.ts`, and answer `202 { queued: true }`. They never write to the database themselves.
- **Events** are declared in `src/server/inngest/events.ts` with a zod schema, named `flittry/<thing>.<past-tense verb>` (e.g. `flittry/profile.updated`). Events that change saved data carry `at` (ms, API server clock).
- **Functions** live in `src/server/inngest/functions.ts` and must be added to its `functions` list (served at `/api/inngest`). Do the work inside `step.run(...)`, so each step is a retry-safe checkpoint. Put the work itself in plain functions (`src/server/actions.ts`) so it can be tested.
- **Safe to retry and to run out of order:** a run may repeat or arrive late. Apply a change only if nothing newer is saved (compare `at` with `updated_at`), and never double-send.
- **Rules that can't pass on retry** (e.g. 18+) throw `NonRetriableError`. One user's changes run one at a time (`concurrency` keyed on `event.data.userId`).
- **Reads** (GET) change nothing and stay in the route. **Exceptions:** guest creation (`POST /api/guest`): the app needs its token at once, so the row is inserted in the route and the `guest-created` run records it. **Second exception, agreed with Houcine:** change password (`POST /api/account/password`): the route sets the password with Clerk at once (the password must never sit in an Inngest event, and Clerk's refusal must reach the screen), then the `password-changed` run signs out the other sessions. **Third exception, agreed with Houcine (2026-11-15):** onboarding AI text (`POST /api/onboarding/recap`, `/api/onboarding/glow-up`): the user is watching the screen, so the route calls the AI and returns the text (nothing is saved), and the `onboarding-ai-written` run records each one (never the text). **Fourth exception, agreed with Houcine (2026-11-15):** keyboard replies, Translate, Shorten and Expand, and the custom mood check (`POST /api/replies`, `POST /api/translate`, `POST /api/text-tools`, `POST /api/moods/check`, which saves nothing): same reason, the user is watching the keyboard, so the route calls the AI and returns the three replies (nothing is saved), and the `replies-written` / `translation-written` / `text-tool-used` runs record each one (never the text). **Fifth exception, agreed with Houcine (2026-11-16):** those same routes **reserve the use** (an atomic `+1` on the user's and the iPhone's daily count, `reserveUse` in `src/server/plan.ts`) before calling the AI, and give it back when nothing was written or the limit is passed. Counting afterwards in the run let a burst of requests all see "0 used" and pass the free limit; the runs now record the use without counting it.
- **If Inngest can't take an event**, the route answers 503 so the app retries; an action is never silently dropped.
- **Tests** use `src/server/testInngest.ts` (runs each action at once) and `src/server/testDb.ts`.
- **Local development:** `INNGEST_DEV=1` in `.env`, then `npm run inngest` (the Dev Server, which finds the app at `http://localhost:8081/api/inngest`). Production needs `INNGEST_EVENT_KEY` and `INNGEST_SIGNING_KEY` (never in `EXPO_PUBLIC_`).

## Rules

- **Never run the app yourself.** Don't start or build it: no `npx expo start`, `npx expo run:ios|android`, `eas build`, `xcodebuild`, `pod install` or launching it in a simulator. Houcine runs the app. When you need it running (to test, take screenshots or check a native change), ask him to start it and say what you need. Lint, typecheck and other checks that don't run the app are fine.
- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md

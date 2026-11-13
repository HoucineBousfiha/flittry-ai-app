# Flittry v1 — Plan

The living to-do list for Flittry v1. **Check it before starting any work, and update it when the work is done.**

- Product spec: `docs/Flittry AI — Product Recap.pdf`
- Design reference: `design/` (design system, logo kit, mascots, onboarding screens, Flittry cards in `design/cards-masctos`, paywall art in `design/paywell`)
- Where this plan and the PDF disagree, the **Decisions** section below wins.

**Every task must also follow the implementation rules in `AGENTS.md`:** images through ImageKit, light and dark mode, and EN/FR/AR text.

**How to update:** tick `[x]` when a task is done and verified (lint + typecheck pass, tested on device where it matters). Mark `[~]` for in progress and `[!]` for blocked, with the reason. Add new tasks where they belong, and log notable changes at the bottom.

---

## Decisions (from the spec interview, 2026-11-08)

| Topic | Decision |
|---|---|
| Platform | iPhone only. No Android, no iPad in v1. |
| Accounts | Silent guest account on first launch; Clerk sign-in (Apple, Google, email) is optional and comes later. |
| Keyboard | Full PDF scope, no cuts: EN/FR/AR layouts, autocorrect + predictions in all 3, custom emoji keyboard. |
| Arabic replies | Match the incoming dialect, **including Arabizi**, in v1. |
| Backend | Expo API Routes, run locally only for now. Hosting decided before the first external TestFlight. |
| Database | One Neon `DATABASE_URL` for dev and prod. Never run destructive migrations without asking. |
| AI cost | ≤ $0.50 per paying user per month. Subscriber fair-use: 150 generations/day. |
| Push | Expo Push Service + Inngest. No Firebase. |
| Monitoring | Sentry in app, backend and keyboard (keyboard trimmed to crash reports). |
| Testing | Automated tests for backend + keyboard logic; manual QA checklist for UI on a real iPhone. |
| Team | Solo + Claude, no deadline. Each milestone ends in a TestFlight-ready build. |
| Onboarding flow | 22 screens (age on its own screen after gender, 2026-11-12). Screen 15 dropped, the Flittry card merged into the persona screen (14), Flittry Squad removed. Ends: review → notifications → you're all set → trial reminder → paywall. |
| Flittry card | Four styles per mascot (soft, cosmic, sticker, bubbles). The persona screen is a swipeable 3D ring where the user can pick another mascot; Share opens a picker of the four styles. |
| App language | English, French, Arabic. Starts on the saved choice, else the iPhone's language, else English. The switcher is on screen 1 (Settings later). Moving to or from Arabic restarts the app. The app language is separate from the writing languages (up to 3, any of the 22 listed). |
| Build order | Keyboard (M2–M4), OpenAI replies (M5) and RevenueCat (M8) are on hold for now. |
| Backend actions | Every backend action runs as an Inngest function and shows as a run in the dashboard (rule in `AGENTS.md`). Routes validate and queue; functions do the work. |
| Navigation | No swipe back anywhere in the app: the back arrow is the only way back (`NO_SWIPE_BACK`, applied to every stack). |
| Custom moods | The creator's UI is built (static, 2026-11-11); saving, the AI preview, moderating the note and the subscriber lock come with M5/M8. A custom mood's face is one of the 5 mascots (Sassy only for 18+). |
| Paywall | Free vs Plus table instead of the perks list. Yearly button says "Start free trial"; Restore is a glass button top right; Terms of use and Privacy policy under the button. The X opens Home. |

## Open questions (decide before the task that needs them)

- [ ] OpenAI model for replies: check current models and prices against the $0.50 ceiling (later, not started yet)
- [x] Database migration tool: Drizzle ORM + drizzle-kit (`npm run db:generate`, `npm run db:migrate`)
- [x] How to add the keyboard target: `@bacons/apple-targets` (type `keyboard`), files in `targets/keyboard/`; no hand edits in `ios/`
- [ ] Production host for the API routes (before M11); serverless hosts need `Sentry.flush()` at the end of each request
- [x] Designs for onboarding screens 15–24 (provided by Houcine; 15 dropped)
- [ ] Mascot "selected" and "asleep" images per mood (Houcine will generate them later)
- [ ] "You're all set" says "Your 7-day free trial starts today", but the PDF says that screen must not claim the trial has started (it only starts on the paywall). Keep or go back to "Your 7 free days are ready"? (before M8)
- [x] Terms of use and Privacy policy URLs for the paywall links (the website's pages, in the app language)
- [ ] Paywall button: "Start free trial", while the two screens before it say "Try for $0.00". Keep both?
- [ ] Mood names in French (Tendre, Espiègle, Rebelle, Cool, Confiant) and Arabic (لطيف, مرح, جريء, هادئ, واثق): keep them, or use the English names as brand names? (`moods` in `src/i18n/fr.ts` and `ar.ts`)
- [ ] Native-speaker read of the French and Arabic text before TestFlight

---

## M0 — Foundations

- [x] Spec interview and decisions
- [x] Git-ignore `.env`; add `.env.example` (names only)
- [x] Clean starter template leftovers; `app.json` confirmed (name, bundle id, iOS only, icons). `web` stays in `platforms` because the API routes are built through it
- [x] Splash screen (light/dark), v3 "Slide the space bar" (`design/splash-screens/source`, three.js): solid native launch color, then a bundled video (`expo-video`). Two cuts: `welcome` lands on Get started (space bar → the button), `home` (returning users) is shorter and ends on its own logo moment (moods in a row, wordmark, space bar key), not tied to Home's layout
- [x] Port design tokens (`design/Flittry Design System/tokens/theme.ts`) into the app theme (`src/theme`)
- [~] Fonts: Fredoka (display) + Nunito (body) loaded in the root layout, Baloo Bhaijaan 2 + Tajawal instead when the app is in Arabic; rounded system font for body not decided
- [x] ImageKit setup: `scripts/upload-images.mjs` (mascots, onboarding backgrounds, wordmark) + `ik()` helper in `src/lib/imagekit.ts` (sizes, crops)
- [~] Base UI kit: onboarding kit done in `src/components/onboarding` (tokens, page layout, progress bar, buttons, rows, chips, glass cards, mascots); app-wide kit later
- [~] i18n setup (`src/i18n`): EN/FR/AR typed text, device language with fallback to EN, in-app switcher on screen 1, full RTL and Arabic fonts for Arabic. Needs a new dev build and a check on a real iPhone
- [x] Typed env config (`src/lib/env.ts` for the app, `src/server/env.ts` for secrets) and API base URL (dev server address on simulator and iPhone, `EXPO_PUBLIC_API_URL` in production)
- [x] Sentry in the app (`src/lib/sentry.ts`): errors, Expo Router tracing, feedback helper, strict privacy
- [x] Flittry-styled feedback (EN/FR/AR, light/dark): Settings → Help → Report a problem / Send feedback, in the shared report sheet, to Sentry User Feedback
- [~] Reports on everything Flittry writes (App Store 1.2 and generative-AI rules), all landing in Sentry → User Feedback (project flittry-ai-app), tagged `report_kind`, `report_reason`, `report_source` (app/keyboard), `screen`, `mood`, `app_language`, `demo_content`, `pictures`: report sheet (`ReportSheet`: reason → details, optional email (prefilled when signed in), up to 3 pictures from the photo library, sent as attachments); "⚑ Report" (`ReportLink`) on the Aha reply, the glow-up rewrite, "Here's what we heard" and the persona card; in the keyboard, a flag in the replies header and a long press on a reply open a reason grid, sent by `ReportSender.swift` straight to Sentry's intake with the public DSN the app shares (needs Full Access). Still to add with their features: Home's in-app replies (M5), custom mood previews (M6). Needs a new dev build (`expo-image-picker`). To be checked on a real iPhone, and the reports seen in Sentry
- [x] Lint + typecheck pass; `expo-doctor` clean; `npm test` for the backend

## M1 — Backend core

- [x] API routes structure (`src/app/api/*+api.ts`), shared error format `{ error: { code, message } }`, request validation (zod, `src/server/http.ts`)
- [x] Neon connection (serverless driver, `src/server/db.ts`) + Drizzle migrations (`drizzle/`), first migration applied
- [x] Schema (`src/server/schema.ts`): `users`, `onboarding_answers`, `custom_moods`, `daily_usage`, `subscriptions`, `push_tokens` (no message content, ever)
- [x] Guest identity: `POST /api/guest` creates the guest and returns a long-lived token (only its hash is stored, the app keeps it in the Keychain), verified on every request. Shared Keychain group for the keyboard comes with M2
- [x] Profile endpoints: `GET`/`PATCH /api/profile` (name, gender, 18+ flag, app language, writing languages, default mood, persona, texting style, spice level, time zone) and `PUT /api/onboarding`. Sassy and spice above teasing need 18+
- [x] Sentry on the backend (`src/server/sentry.ts`, `withSentry` route wrapper); no request bodies or message text
- [x] OpenAI client with Sentry AI monitoring, no prompt/reply text (`src/server/openai.ts`)
- [ ] Verify AI token/cost spans in Sentry once `OPENAI_API_KEY` is set
- [x] Tests: guest creation, token auth, profile validation, 18+ gate, onboarding save (in-memory Postgres, never the real database)

## M2 — Keyboard extension: core typing

- [~] Keyboard extension target (`targets/keyboard`, Swift + UIKit): builds with the app after `npx expo prebuild -p ios --clean`. `ios.appleTeamId` set (PTSLRDC539). To be checked on a real iPhone
- [~] App Group (shared settings) + shared Keychain (guest token): App Group `group.com.houcine-expo.flittry-ai-app` on the app and the keyboard; the guest token is saved in that group's Keychain (an older build's token is copied over); the keyboard reads both in `SharedStore.swift`. Needs `npx expo prebuild -p ios --clean`, a new dev build and a check on a real iPhone (iOS only lets the keyboard use them with Full Access)
- [~] Expo module bridge (`modules/flittry-bridge`, `src/lib/keyboard.ts`): the app writes the keyboard settings (app language, writing languages, default mood, 18+, spice, name, gender) at launch and on every change; `useKeyboardStatus()` tells if the keyboard is added (iOS's keyboard list) and if it opened with Full Access. The keyboard already uses the default mood and the app language for mood names. Used on screens 17 and 22 and in Settings (Keyboard section). Full Access can show as on for a while after it's turned off (the keyboard can't write without it). To be checked on a real iPhone
- [~] Layouts for every writing language Flittry offers except Chinese and Japanese (they need a pinyin/kana conversion engine: Apple's keyboard via the globe for now): QWERTY, AZERTY (FR), QWERTZ (DE), ES ñ, SV, TR, PL/VI long-press letters, Russian, Ukrainian, Arabic, Urdu (phonetic), Hindi (InScript), Thai (Kedmanee, 4 rows), Korean (Dubeolsik, syllables built as you type). A language key switches between the user's (up to 3) writing languages; the name shows on the space bar. To be checked on a real iPhone, and by native speakers for AR/UR/HI/TH/KO
- [~] Apple-like key sizes, key popups, long-press accents, word delete, shift / caps lock (double tap), numbers & symbols, delete repeat, adaptive return key label, auto-capitals, double-space period, tap the nearest key in gaps, multi-finger typing
- [~] Haptics and key click; light and dark mode from Flittry's colors (click and haptics need Full Access, an iOS rule)
- [~] Works fully without Full Access; `RequestsOpenAccess` is on so users can allow it (needed for haptics, key clicks and later the AI)
- [ ] Bundled mascot images (signature, selected, asleep) within memory limits
- [ ] Sentry (crash reports only) in the keyboard; measure memory
- [ ] Tests: layout logic, shift/caps state, RTL handling

## M3 — Keyboard: smart typing

- [ ] Auto-capitalization, double-space period
- [ ] On-device dictionaries for EN/FR/AR
- [ ] Autocorrect (dictionaries + `UITextChecker` + `UILexicon`)
- [ ] Word predictions bar in all 3 languages
- [ ] Memory budget check with all dictionaries loaded
- [ ] Tests: autocorrect and prediction cases per language

## M4 — Keyboard: emoji

- [~] Custom emoji keyboard (`EmojiPanel.swift`, `EmojiData.swift`): all emojis drawn by iOS's own Apple emoji font (no images), Apple's categories and order, Frequently Used, category bar, ABC and delete, long-press skin tones (remembered per emoji), search in English, French and Arabic (names + keywords, accents ignored) typed with Flittry's keys, with results above the search field. Emojis newer than the iPhone's iOS are hidden. Data from Unicode (`node scripts/make-emoji-data.mjs` → `targets/keyboard/Emoji.json`, Emoji 18.0). To be checked on a real iPhone, light/dark and Arabic
- [ ] Memory and scroll performance check
- [ ] Two-tone skin picker for couples and handshakes (mixed tones skipped for now)

## M5 — AI replies (panel + backend)

- [ ] Choose OpenAI model (see open questions); streaming with `store=false`
- [ ] Mood prompt system: 5 voices + emoji sets (1–2 emojis per reply), profile context, gender-aware grammar
- [ ] Language rules: reply in the incoming language within writing languages; dialects + Arabizi; fallback to first writing language
- [ ] Sassy: 18+ gate, spice level (teasing / bold / 🔥), suggestive never explicit, tones down outside flirty chats
- [ ] Moderation on input and output; a block suggests another mood
- [ ] Quotas: free 3/day (success only, user's local midnight), subscriber fair-use 150/day, enforced on backend
- [ ] Generate endpoint (a few options per call), regenerate
- [ ] Rewrite / shorten / expand / translate (paid only)
- [~] Panel UI (demo data): paste field in the strip above the keys (`PasteBar`); once a message is in, the violet ✨ button opens the replies in place of the keys (`RepliesPanel`): the mood's mascot "writing" over shimmering cards, then 3 replies in the space-bar mood, one after another; tap one to type it and go back to the keys; keyboard button to go back without picking. EN/FR/AR, light/dark. Still to do: real paste, the AI replies, edit / regenerate
- [ ] Optional clipboard auto-detect (offered once, explained once)
- [ ] Mood switching: hold space + slide (remote kill switch → slide across mood strip), Moods button, haptic, mascot reaction
- [ ] Subscribers: instant regenerate on switch; free: "Write in this mood" with remaining count
- [ ] Per-mood reply cache in memory only; cleared on new message
- [ ] Failures: ~10 s timeout, one auto retry, mascot error in app language, Retry button; failures don't count
- [ ] No Full Access → friendly card pointing to the app's setup guide
- [ ] Limit reached message (no button that opens the app, guideline 4.4.1); locked moods shown with a lock
- [ ] Tests: quota counting, fair-use, 18+ gate, language selection, moderation paths

## M6 — Main app

- [~] Home (`src/components/HomeScreen.tsx`, design `design/home-page-bg-imgs/UI-desing.png`): wordmark left, profile circle (opens Profile, shows the account photo once signed in), "Let's chat!", a sky background that follows the appearance (`bg-light-moodv3` / `bg-dark-moodv3`, ImageKit `/flittry/home/bg-<light|dark>-v3.png`, full screen with the scene centered; title and wordmark follow the theme), Liquid Glass "Share your thoughts…" field (UI only until M5), "Your moods" glass card (tap to change the default mood, Sassy locked under 18). Native tab bar kept. The keyboard status is in Settings. To be checked on a real iPhone in both themes and in Arabic
- [~] Settings tab (`SettingsScreen`, native Liquid Glass tab bar with Home): appearance (device / light / dark), app language, writing languages, default mood, 18+ toggle, spice level, name, gender, chats, hardest texts, tricky text, texting style. Saved on the device and sent to the backend. To be checked on a real iPhone. Analytics opt-out comes with M10
- [ ] Free moods: quiz default + 2 picked by the user; Sassy never free
- [~] Custom moods (subscribers): name, mascot, traits, length, emoji use, formality, instructions (moderated), preview, edit / duplicate / delete; locked (not deleted) when subscription ends. Creator UI done, static (`/mood/new`, `MoodCreator`, opened by the + after Home's moods): 1 name (ideas to tap), 2 face (5 mascots, Sassy locked under 18), 3 voice (up to 3 of 12 traits, length, emojis, tone), 4 optional note (150 characters, "checked before use"), 5 preview on a sample message (sample replies per mascot, with Report), saved screen offering sign-in to guests. Leaving with a name typed asks first. EN/FR/AR. Saved for the signed-in account (guests are asked to sign in first; the five Flittry moods stay open to everyone): `GET`/`POST`/`DELETE /api/moods` (account from the Clerk session; name 1–24, one of the 5 mascots with Sassy 18+ only, up to 3 of 12 traits, length / emoji use / formality, note ≤150, 20 per account) → `save-custom-mood` and `delete-custom-mood` Inngest functions in the account's queue; the app's id makes saves safe to repeat, `at` ignores late edits, a deleted mood stays as a marker (`deleted_at`, migration 0003 applied) so a late save can't bring it back; rows go with the account. The phone keeps a copy (`customMoods.ts`): loaded after sign-in and on Your moods, cleared on sign-out and deletion, changed at once and put back if the backend says no. 10 tests. "See all" on Home's moods card opens Your moods (`/moods`): the 5 Flittry moods (tap to make one the default, Sassy locked under 18) and the user's own (tap to edit, ••• or long press for Edit / Duplicate / Delete), with Create a mood. Still to do: AI preview, note moderation, show them in the keyboard and on Home's card, the Plus lock (M8) Faces: 96 custom-mood mascots (`design/mascots/perso-mascots`, cut by `scripts/cut-perso-mascots.py`, checked one by one on light and dark, on ImageKit at `/flittry/faces/<id>.png`), each given a mood (its collection and voice), a feeling and its measured color (`scripts/build-face-catalog.py` → `src/lib/moodFaces.data.ts`). The creator asks name → voice → note; on Meet your mood, `suggestFaces` (`src/lib/moodFaces.ts`) reads all of it (traits, length, emojis, tone, and words of the name in EN/FR/AR/Arabizi) to find the mood, then ranks its collection by matching feeling and by a color the user doesn't have yet; Change face opens a sheet with Another face and the 5 collections (Sassy 18+ only). The face is saved (`face` column, migration 0004 applied; the backend checks it exists and fits the mood). 9 engine tests. Still to do: the faces in the keyboard (bundled there, like the other mascots).
- [ ] Privacy screen ("Learn more" wording)
- [~] Standard Settings rows (UI done, static: each shows "Coming soon" from `src/lib/settingsActions.ts` until wired): Account card at the top (photo or mascot, name, email or "Sign in to save your Flittry"; opens Profile, works); Flittry Plus (plan + Upgrade, Restore purchases — required by Apple —, Manage subscription); Privacy & data (how Flittry uses your data, share usage data, Delete account → Profile, works); Help (Help center, Contact us, plus Report a problem and Send feedback, which work); About Flittry (Rate, Share, Follow, Terms of use, Privacy policy, Acknowledgements). Links that leave the app show ↗. Terms, Privacy policy, Help center and Contact us now open the website (`src/lib/links.ts`). To wire: Plus rows with RevenueCat (M8), data sharing with PostHog (M10), Rate with expo-store-review, Share with the App Store link, Contact us opens an email to flittry.contact@gmail.com (the website's Contact page if no mail app)
- [ ] Keyboard setup reminder for users who skipped it
- [~] First-time Home tips (`HomeTour`): the screen dims and a spotlight glides over the message field, the moods, +, See all and the profile, one short line each, Next / Skip (or tap anywhere), shown once (`tour.ts`), last one offers the demo; the "Save your Flittry" offer waits until they're done. EN/FR/AR. To be checked on a real iPhone
- [~] "See how Flittry works" demo (`/demo`, Settings → Help, and the end of the tips): a phone mockup where a finger taps through Settings → Keyboards → Flittry and Full Access, a chat, paste, a mood, ✨, the three replies and sending one, with a caption per scene, Replay and Done. Built from the app's own pieces (chat bubbles, mascots, sample message and replies). EN/FR/AR, light and dark. To be checked on a real iPhone

## M7a — Onboarding screens 1–14 (designs in `design/onboarding`)

Status: all 14 screens built as **static UI, EN/FR/AR, light + dark** (`src/app/onboarding/*`); Arabic RTL still to be checked on a real iPhone. Still to do per screen: real interactions (physics, keyboard demo, persona roll), saving answers.

- [ ] Check on a real iPhone, after a new dev build: switching language and restarting; in Arabic the demo keyboard, overthinking slider, mood bars, left-on-read animation and clipped titles; long French titles on narrow iPhones
- [ ] Missing art: heart-eyes Sweet (8, 12), sad/sweaty Chill (9); placeholders use the normal mascots + overlays

- [~] Flow container: shared `OnboardingPage` (progress bar, back, Skip, one footer). Every answer is saved as the user goes (`answers.ts`)
- [~] Save all onboarding answers on the device and send them to the backend when the user leaves the paywall (retried at the next launch if it fails). Built; to be checked on a real iPhone
- [~] Resume onboarding: closing the app mid-flow reopens the same screen with the picks restored, and the back arrow still follows the user's path. Built; to be checked on a real iPhone
- [~] Remember that onboarding is finished: leaving the paywall marks it done and later launches open Home; Home has a dev-only "Restart onboarding" link. Built; to be checked on a real iPhone
- [~] 1 Get started: language switcher works (`LanguagePicker`); floating mascots done; "Already have an account? Log in" signs in, restores the account's settings (`GET /api/account`) and opens Home, or carries on with onboarding when the account never finished it
- [~] 2 Writing languages: search, skip (defaults to the app language), max 3 with a friendly message on a 4th, device languages suggested first and pre-selected. To be checked on a real iPhone
- [~] 3 The Stare: built, answers saved. To be checked in the iPhone QA pass
- [~] 4 Meet the Moods: a short story to watch (`MoodScene`), one phone screen (chat + keyboard): Sam writes "hey… we need to talk." (a text everyone finds hard to answer) and a gray keyboard answers a flat "ok."; the keyboard shakes and becomes Flittry's, the five moods on its space bar; then one mood at a time is picked there (its name on the space bar only) and rewrites the answer, signed by its mascot, each time in a chat that looks like the apps people text in (green bubbles, gradient bubbles, lines with a colored bar; no app names or logos); the button opens at the end (tap the scene to go faster, or to replay); the line under the title narrates; VoiceOver reads the whole story; Reduce Motion: no typing or shaking. The shake playground is removed. To check on a device: sizes, timing
- [~] 5 The Aha (in-app keyboard demo, hold space + slide): built, answers saved. To be checked in the iPhone QA pass
- [~] 6 Your name: optional with Skip; without a name the card and Home say "you". To be checked on a real iPhone
- [~] 7 Gender: built, answers saved. To be checked in the iPhone QA pass
- [~] 7b Age (`age`): "Are you 18 or older?" on its own screen, a choice to make (Yes unlocks Sassy, which turns from gray to color; No keeps it locked), changeable in Settings. EN/FR/AR. To be checked on a real iPhone
- [~] 8 Who's in your chats?: built, answers saved. To be checked in the iPhone QA pass
- [~] 9 Tricky texts (drives screen 10 and the persona): built, answers saved. To be checked in the iPhone QA pass
- [~] 10 Dynamic screen (overthinking slider / Oops fast / Oops ghost / glow-up): built, answers saved. To be checked in the iPhone QA pass
- [~] 11 Hardest texts: built, answers saved. To be checked in the iPhone QA pass
- [~] 12 Texting style: built, answers saved. To be checked in the iPhone QA pass
- [~] 13 Here's what we heard: built, answers saved. To be checked in the iPhone QA pass
- [~] 14 Texting persona + your Flittry card (`persona`): a 3D ring of cards spins and lands on the matching mascot; swipe or tap to pick another; tap a card to spin it full size; Share opens a picker of the four card styles (`ShareCardSheet`). The persona and matching mascot now come from the tricky-text answer (Ghost = Sassy only if 18+, else Chill). Still to do: test the shared image on a build that includes `react-native-view-shot` + `expo-sharing`

## M7b — Onboarding screens 16–24 (designs in `design/onboarding`)

Status: built as **static UI, EN/FR/AR, light + dark** (`src/app/onboarding/*`), listed in flow order. Screen 15 ("Your turn, for real") was dropped by Houcine on 2026-11-08; the flow has 21 screens. Arabic RTL still to be checked on a real iPhone.

- [x] 16 Keyboard setup + "Why Full Access?" (`keyboard-setup`) — Open Settings works
- [~] 17 Keyboard check (`keyboard-check`) — unlocks on any typing; a line under the title says "You're typing with Flittry" (seen when the keyboard opens with Full Access), "Hold 🌐 and pick Flittry", or "not added yet" with a link to Settings. To be checked on a real iPhone
- [~] 18 Review moment (`review`): Rate us asks iOS for the App Store rating prompt (`expo-store-review`). It doesn't show in TestFlight, and iOS limits how often it appears
- [x] ~~19 Your Flittry card~~ — merged into screen 14 (card wheel lands on your card)
- [x] ~~20 Flittry Squad invite~~ — removed
- [~] 21 Allow notifications (`notifications`): Allow shows the iOS prompt, then moves on; Not now just moves on
- [~] 22 You're all set (`all-set`) — rebuilt with the crown and thumbs-up mascots. The keyboard row is checked once the Flittry keyboard is added, else gray ! and Finish later. To be checked on a real iPhone
- [x] 23 Trial reminder timeline (`trial`) — new text and 3D number marks
- [~] 24 Paywall (`paywall`) — new art, Free vs Plus table, plan cards; the X slides it down to Home. Purchase and Restore need RevenueCat (M8); Terms and Privacy open the website

## M8 — Monetization and accounts

- [ ] RevenueCat SDK: offerings, weekly + yearly (7-day trial), purchase, restore
- [ ] Paywall: replace the placeholder prices ($29.99, $1.99) with RevenueCat's localized prices; the per-month price and the saving are calculated from them
- [ ] RevenueCat webhooks → `subscriptions` in Neon; backend checks entitlement per request
- [ ] Free tier after paywall close or trial end
- [x] Clerk sign-in (`@clerk/expo` 4, custom sheet `AuthSheet`): Apple (native, behind `EXPO_PUBLIC_APPLE_SIGN_IN`), Google (browser SSO), email + password (new email: password twice, then a code to confirm the email; known email: password, with Forgot password → code → new password twice). Opened from the custom mood creator's saved screen (guests), from "Log in" on Get started (restores the account), and once after the paywall ("Save your Flittry", with Not now). Account details in Profile. Session kept in the Keychain. To be checked on a real iPhone
- [~] Guest → account merge (`linkDevice`, `link-account` Inngest function, `POST`/`DELETE /api/account/link`): a new account keeps the guest's answers; an account already used on another phone wins and this phone's token opens it (`device_tokens`); switching accounts gives the new one its own row; sign out unlinks the device and starts a fresh guest. Clerk webhook (`/api/webhooks/clerk`, signature checked, Svix id as event id) → `sync-clerk-user` / `delete-clerk-user` keep email, name and photo in Neon. Migration 0002 applied. 12 tests
- [~] Profile screen (`src/app/profile.tsx`, Home's profile circle, which shows the account photo): photo (or the user's mood mascot), name, email, sign-in method, member since; guests get a Sign in button. Account rows: email, sign-in method, Change password (email accounts), Sign out. EN/FR/AR, light/dark. To be checked on a real iPhone
- [~] Change password (`src/app/change-password.tsx`, email accounts): a code sent to the account's email first (Clerk session re-verification), then the new password twice, at least 8 characters, live rules, show/hide; other devices are signed out. Accounts without a password create one the same way. Needs Password turned on in Clerk (minimum 8)
- [~] Account deletion (Profile → Delete account, confirmed): `DELETE /api/account` (device token + the account's own Clerk session) → `delete-account` Inngest function deletes the Clerk account (Clerk revokes the Sign in with Apple token), then every row of the user; the phone forgets its token and answers and starts onboarding over. Guests can delete their data the same way. 4 tests. To be checked on a real iPhone
- [~] Tests: Clerk webhook, guest → account merge, account deletion, password change and account restore done (67 backend tests); entitlement checks come with RevenueCat

## M9 — Notifications and background jobs

- [~] Push: tokens saved per device (`PUT`/`DELETE /api/push-token`), kept in step at launch and on every return to the app; sender with batches, retries and dead-token cleanup (`src/server/push.ts`); dev-only `POST /api/push-test`. Needs `eas init` (project id) and push credentials before real pushes arrive
- [~] Notifications inbox: every notification sent is saved (`notifications` table, migration 0001, text in EN/FR/AR) by the `send-notification` function; `GET`/`PATCH`/`DELETE /api/notifications` (read one or all, delete one or all, through the `read-notifications` and `delete-notifications` functions; "all" only covers what existed at the tap). Notifications screen (`src/app/notifications.tsx`): list, tap to read and open its link, swipe to delete, Read all and Delete all (confirmed) at the bottom, empty and error states, pull to refresh; red dot on Home's bell while something is unread; a tapped push is marked read. 7 tests. Local notifications (trial reminder) aren't in the inbox yet. To be checked on a real iPhone
- [x] Inngest set up (`src/server/inngest`): onboarding save, profile updates, push token register/remove and notification sending run as functions; `npm run inngest` starts the local Dev Server. Production keys come with hosting (M11)
- [ ] Inngest: day-5 trial reminder (skipped if cancelled), in mascot voice and app language. A local version already exists (`startTrialReminder`); the server one comes with hosting
- [~] Local trial reminder: day 5 at 10:00 local time, rebuilt at each launch in the current language; starts once the purchase flow calls `startTrialReminder` (M8). Still to do: reminder date in Settings if notifications are declined

## M10 — Analytics and privacy

- [ ] PostHog with strict event allowlist, session replay off, no message text
- [ ] Events: onboarding views/completions, screen 9 answer, screen 10 version, keyboard setup/check results, trial started, plan chosen, paywall closed, daily reply count, mood picked, free limit reached, upgrades from limit
- [ ] Reply/mood events logged by backend only (keyboard sends no analytics)
- [ ] Analytics opt-out
- [ ] Privacy policy + App Store privacy label wording
- [ ] Terms of use (linked from the paywall, sign-in sheet and Settings)
- [ ] Apply for OpenAI Zero Data Retention

## M11 — Quality and release

- [ ] Manual QA checklist (onboarding, keyboard, panel, paywall) on a real iPhone, in all 3 languages and both themes
- [ ] Accessibility: Dynamic Type, VoiceOver labels, Reduce Motion
- [ ] Choose production host and deploy API routes
- [ ] EAS build profiles (development, preview, production)
- [ ] `SENTRY_AUTH_TOKEN` set as an EAS secret so release builds upload source maps + dSYMs
- [ ] App Store: 18+ rating, screenshots, description, review notes (4.4.1, Full Access)
- [ ] TestFlight release

## M12 — Website (`website/`)

A static site, separate from the app: Astro + React, the hero drawn with Three.js (React Three Fiber + drei). English only for now, light and dark. Run it with `cd website && npm install && npm run dev`; `npm run build` writes `website/dist`.

- [x] Landing page: 3D "Hold & Slide" hero (glass keyboard, five mood tiles, the reply changes with the mood; drag, hover, tap or the mood keys; HTML picture when WebGL is missing; calm with Reduce Motion), how it works, the five moods (try a text in each mood), your own moods, privacy, Free vs Plus, questions
- [x] About us, Contact us (opens the visitor's mail app; nothing is sent from the page), Help and support, 404
- [x] Privacy policy and Terms of use (drafts written from what the app does and plans to do)
- [x] Brand: tokens from `design/Flittry Design System`, Fredoka + Nunito, buttons as keys, images from ImageKit (favicons are local files)
- [x] Real contact email: flittry.contact@gmail.com (app `EXPO_PUBLIC_SUPPORT_EMAIL`, website `src/lib/site.ts`)
- [ ] Real site address (`SITE_URL`, `EXPO_PUBLIC_WEBSITE_URL`)
- [ ] App Store link (`appStoreUrl` in `site.ts`; until then the buttons say "See how Flittry works" and the hero says "Coming soon")
- [ ] Legal review of the Privacy policy and Terms before launch (minimum age, governing law, the list of services once M5, M8 and M10 are built)
- [x] Choose a host and deploy (Cloudflare); the app links its pages from the paywall, sign-in sheet and Settings
- [ ] Set `EXPO_PUBLIC_WEBSITE_URL` to the real domain once it exists (the app defaults to the workers.dev address)
- [x] French (`/fr`) and Arabic (`/ar`, right to left, Baloo Bhaijaan 2 + Tajawal) versions of every page, with a language switch in the menu; text in `website/src/i18n` (pages) and `website/src/i18n/legal` (privacy, terms, support); mood names and sample replies taken from the app
- [ ] Native-speaker read of the French and Arabic website text, and a legal read of the two translated legal pages
- [ ] Check on a real iPhone and in Safari (3D hero speed, drag to slide)

---

## Change log

- 2026-11-08 — Plan created after the spec interview. `.env` git-ignored, `.env.example` added.
- 2026-11-08 — Added implementation rules to `AGENTS.md`: ImageKit for images, light/dark mode, EN/FR/AR.
- 2026-11-08 — Installed Clerk skills for Claude Code (`.claude/skills/`, pinned in `skills-lock.json`): clerk, clerk-setup, clerk-expo, clerk-custom-ui, clerk-webhooks, clerk-backend-api, clerk-cli.
- 2026-11-08 — Sentry set up: projects `imhcndev/flittry-ai-app` and `imhcndev/flittry-ai-server`; errors, tracing (app → server linked), feedback helper, OpenAI cost monitoring, strict privacy.
- 2026-11-08 — Onboarding 1–14 static UI (EN, light/dark) with a shared onboarding design system, progress bar (n / 24), new writing-languages screen (search, MAIN language chip, max 3); native splash light/dark; images served from ImageKit.
- 2026-11-08 — Screen 3 (The Stare) is now an animated chat flashback (Reanimated); progress bar moved to the onboarding layout (fixed during transitions); shared wordmark + slogan header; added `react-native-svg` (needs a new dev build) for the hand-drawn circle.
- 2026-11-08 — App icon from the logo kit (light/dark/tinted); splash video plays after the native splash (`expo-video`, bundled, Reduce Motion skips it).
- 2026-11-08 — Screen 5 is interactive: finger hint, hold space to blur the keys, slide across a half circle of moods (selected in color, others gray), reply changes with the mood; same Sam chat as screen 3 (`ChatParts`). Added `expo-blur` (needs a new dev build).
- 2026-11-08 — Screen 10 branches on the tricky-text answer: "Overthink it for ages" opens the interactive slider (`overthinking.tsx`); the other answers still use the Oops screen until their designs arrive.
- 2026-11-08 — "Reply too fast" answer opens its own screen 10 (`reply-too-fast.tsx`): animated chat replay.
- 2026-11-08 — "Leave them on read" screen 10 is a time-lapse: the Read label runs from days through the months, and the chat card changes with the seasons.
- 2026-11-08 — "Glow-up" answer opens its own screen 10 (`glow-up.tsx`): tap a mood and the text is rewritten. All four tricky-text answers now branch to their own screen.
- 2026-11-08 — Screen 13 rebuilt: answers read one by one, then the matching mascot (`recapMood`) peeks over the recap card; peeking mascots + emoji icons cut by `scripts/cut-peek-mascots.py`. Uses sample answers until onboarding saves them.
- 2026-11-08 — Review pass: 18+ switch starts off and gender isn't pre-picked; every question screen locks Continue with a hint until answered; persona reel grays out the non-winners. Content width now uses the real screen width (fixes 1-column tiles on narrower iPhones).
- 2026-11-08 — Onboarding 16–24 built (static); screen 15 dropped; progress bar counts 23 screens and hides on the paywall.
- 2026-11-09 — Screen 19 replaced by a collectible "Your Flittry card" (trading-card design in the default mascot's colors, stats from the answers) with Share as image. Added `react-native-view-shot` and `expo-sharing`.
- 2026-11-09 — Flittry card redesigned (glass collectible: pastel mood top, mascot-name pill, 4 stat bars out of 100, texts/weak-spot box). Each mood gets its own look: tinted 3D marks (`scripts/tint-marks.py`, uploaded as `marks/<mark>-<mood>.png`), pill icon, tagline and a speech bubble line.
- 2026-11-09 — Screens 14 and 19 merged: the persona screen is now a spinning wheel of Flittry cards that lands on yours ("Meet your texting persona" → "Your Flittry card"), with Share + "Let's go, <mascot>". `ready` removed; the flow has 22 screens.
- 2026-11-09 — Onboarding answers store (`src/components/onboarding/answers.ts`, in memory): the name screen saves the name; the card, recap, squad and all-set read it. Other answers still fall back to the sample ones.
- 2026-11-09 — Persona screen: the 3D card ring stays after landing; swipe (or tap a side card) to pick another mascot. The front card is shared and saved as the default mood (`answers.mood`, read via `chosenMood`). Sassy is left off the ring for under-18s.
- 2026-11-09 — Persona ring reworked after the references (3D card carousel): smaller cards on a full-width ring, front card a bit bigger, side cards dimmed, backs show the wordmark. Swipe/tap run on the UI thread (react-native-gesture-handler; app root now wrapped in `GestureHandlerRootView`) with a spring snap; tap the front card for a full-size view. Cards are memoized and drawn without shadows on the ring for speed.
- 2026-11-09 — Persona ring fix: 15 cards (odd, so backs sit in the gaps) and backs drawn in a layer under the faces (iOS does not depth-sort 3D views).
- 2026-11-09 — Persona ring: each card has a back in its mascot color; backs show at half opacity behind a blur band, under the faces.
- 2026-11-09 — Persona ring: solid 3D look (only the front half shows, cards fade as they turn away; backs and blur removed). Fixed sliced cards (3D turn kept in its own layer per card) and the cut subtitle; card data memoized and front cards drawn on top, for smooth scrolling.
- 2026-11-09 — Persona ring: always snaps a card to the center when a touch ends (a tap or a cancelled swipe used to leave it stopped between cards).
- 2026-11-09 — Flittry cards rebuilt from `design/cards-masctos`: four styles per mascot (soft, cosmic, sticker, bubbles) with their own backgrounds (`scripts/cut-card-bgs.py`), faces and marks. Ring: bigger cards with gaps, follows the finger on the UI thread, sharp centered pick with light blur on the sides at rest. Tap a card: it spins round and shows full size. Share opens a picker of the four styles (`ShareCardSheet`).
- 2026-11-09 — Flittry card pill: each mascot has its own icon (Sweet heart, Playful sparkles, Sassy flame, Chill snowflake, Confident crown).
- 2026-11-09 — Flittry card: paw prints removed from the Sticker style.
- 2026-11-09 — Flittry Squad screen removed. New end of the flow: review → all set → notifications → trial → paywall (21 screens).
- 2026-11-09 — Notifications screen rebuilt to the new design: bell hero (`scripts/clean-hero.py`), accented title, trial pill, vertical list of what you get, Allow / Not now.
- 2026-11-09 — Notifications: calendar icon drawn to match the design, pinker trial pill.
- 2026-11-09 — Notifications: the trial reminder is now a row in the list instead of a separate pill.
- 2026-11-09 — You're all set rebuilt to the new design: mascot with crown and thumbs up (`design/mascots/all-set-screen`), Continue / Explore Flittry.
- 2026-11-09 — You're all set: slow drifting shapes and twinkling sparkles behind the screen, free-trial message kept.
- 2026-11-09 — You're all set: footer back to the trial one (No payment due now / Continue / yearly price); Explore Flittry removed.
- 2026-11-09 — You're all set: free-trial message reworded and moved above the checklist.
- 2026-11-09 — You're all set: button now says Try for $0.00.
- 2026-11-09 — You're all set: background shapes removed, sparkles kept.
- 2026-11-09 — Order changed: review → notifications → all set → trial → paywall.
- 2026-11-09 — Trial reminder: new text, and the timeline uses the 3D number marks 1, 5, 7 instead of icons.
- 2026-11-09 — Trial reminder: mascot removed.
- 2026-11-09 — Trial reminder: button now says Try for $0.00.
- 2026-11-09 — You're all set: checklist uses a 3D check mark (`scripts/make-check-mark.py`).
- 2026-11-09 — You're all set: Keyboard set up row shows a gray ! mark and Finish later.
- 2026-11-09 — Paywall rebuilt on the new art (`design/paywell/lastversion.png`); content in the empty lower part, same check marks as the previous screens; in dark mode the lower part fades to the page color.
- 2026-11-09 — Paywall: Privacy and Terms links on the same line as Restore purchases (targets still to add).
- 2026-11-09 — Paywall: bigger text in the plan cards, with the period under the amount.
- 2026-11-09 — Paywall plans: trial badge, per-month price and saving on Yearly, billing line on Weekly, disclosure under the button, Terms of use · Privacy policy · Restore.
- 2026-11-09 — Paywall: features list replaced by a Free vs Plus table (limits from the product recap).
- 2026-11-09 — Paywall: more space between items (art drawn slightly higher).
- 2026-11-09 — Paywall table: plain check marks in the Plus column.
- 2026-11-09 — Simple Home page added (`src/app/home.tsx`): the paywall's X opens it, the paywall slides down to reveal it.
- 2026-11-09 — Paywall: content block moved slightly lower.
- 2026-11-09 — Paywall: Restore moved to the top right as a glass button, matching Close.
- 2026-11-09 — Paywall X: the paywall slides down fast (240 ms) over Home, then the route changes.
- 2026-11-09 — Plan body brought in line with the build: decisions, open questions, flow order, screen statuses, Home and remaining tasks.
- 2026-11-09 — Onboarding translated into EN/FR/AR (`src/i18n`, one typed file per language) and the language switcher on screen 1 is live. The choice is saved on the device; moving to or from Arabic restarts the app (RTL + Arabic fonts Baloo Bhaijaan 2 and Tajawal). Writing-languages screen starts on the app language and its picks now show on You're all set. Added `expo-localization` (needs a new dev build).
- 2026-11-09 — Plan brought in line with the translation work: app language decision, Arabic fonts, screen 2 status, and the iPhone checks still to do.
- 2026-11-09 — Arabic text: "Oops" is now the Latin word Oups! instead of عفوًا.
- 2026-11-09 — Arabic: text fields (name, language search, keyboard check) now start on the right, with a gap before the send button.
- 2026-11-09 — Paywall in Arabic: prices no longer cut off at the top, and the trial badge sits higher, clear of the price.
- 2026-11-09 — M0 finished and M1 backend core built: typed env, Neon + Drizzle (first migration applied), guest accounts, profile and onboarding endpoints, 20 backend tests. Onboarding answers are saved on the device and sent to the backend; later launches open Home; recap and persona use real answers; screen 4 is a real shake playground (Reanimated sensor). Added `expo-secure-store` (needs a new dev build).
- 2026-11-09 — Swipe back turned off across the app, including the iOS 26 full-screen swipe; only the back arrow goes back.
- 2026-11-09 — Onboarding resumes where the user closed the app: same screen, picks restored as they change, back arrow still works after a resume.
- 2026-11-09 — Main app gets a native tab bar (Home, Settings). Settings screen built: appearance, languages, moods, 18+, spice and all the onboarding answers, saved on the device and synced to the backend.
- 2026-11-09 — Onboarding gaps: name is optional, writing languages are suggested from the device with a friendly limit message, Skip uses the app language, Rate us opens the App Store prompt. Added `expo-store-review` (needs a new dev build).
- 2026-11-09 — Rate us: the App Store prompt is requested at once, and the next screen waits 600 ms so it doesn't slow the prompt down.
- 2026-11-09 — Settings appearance: Light, Dark and Device are preview tiles showing a small version of the app; Device is split half light, half dark.
- 2026-11-09 — Settings: About you keeps only name and gender (chats, hardest texts and tricky text are onboarding-only); the appearance previews no longer show a mascot.
- 2026-11-09 — Settings: app version shown at the bottom.
- 2026-11-09 — Settings: the 18+ toggle moved to About you; the mood section is now "Default mood" with a note that moods can be switched anytime while typing; spice level explains how to unlock it.
- 2026-11-09 — Notifications: iOS prompt on Allow, switch in Settings (opens iOS Settings if blocked there), push tokens kept in step with the backend, Expo push sender with retries and cleanup, local trial reminder ready for M8. Added `expo-notifications` (needs a new dev build). 10 new tests.
- 2026-11-09 — Settings: Notifications is a row showing On/Off that opens Flittry's notification page in iOS Settings (asks first if the user was never asked); no in-app switch.
- 2026-11-09 — Inngest is now the backbone: every backend action runs as an Inngest function (rule added to `AGENTS.md`). Routes validate and queue events; runs apply changes only if nothing newer is saved. Added `inngest` (v4). 37 tests.
- 2026-11-09 — Flittry keyboard started (`targets/keyboard`, Swift + UIKit via `@bacons/apple-targets`): the design's layout and colors, typing with 123/#+= pages, shift and caps lock, delete repeat, popups, auto-capitals, double-space period, light/dark. AI, moods, emoji, FR/AR layouts still to come.
- 2026-11-09 — Keyboard: hold or slide the space bar to choose a mood, as on "Now you try" (keys blur, glass bar of mascots, selected in color, tick on each switch, name under the bar); last mood remembered. Mascots bundled (`scripts/make-keyboard-mascots.py`). Setup screen steps now follow Flittry's own Settings page (Settings → Flittry → Keyboards).
- 2026-11-09 — Keyboard: mascots now load (shipped as `Mascots.xcassets` in the target), mic key removed, Apple's key proportions (42 pt keys, 12 pt rows, shift/delete at the edges, 123 · emoji · space · return), lighter blur behind the mood bar, long-press accents, held delete moves to whole words. Full Access is now requested, so haptics and key clicks work once the user allows it.
- 2026-11-09 — Keyboard key popup reworked like iOS: a bigger, lighter bubble floating above the key (not covering it), and the pressed key turns lighter.
- 2026-11-09 — Keyboard: empty strip above the keys (48 pt, like Apple's suggestion bar), reserved for the AI and mood tools; the top row's letter bubbles now show fully above the key. Space-bar mood slider unchanged.
- 2026-11-09 — Keyboard: touches in the strip above the keys no longer type a letter.
- 2026-11-10 — App ↔ keyboard bridge: shared App Group and Keychain group, local Expo module `flittry-bridge` (settings for the keyboard, keyboard added / Full Access status), guest token moved to the shared Keychain, keyboard reads the default mood and app language and reports when it opens. Needs `npx expo prebuild -p ios --clean` and a new dev build.
- 2026-11-10 — Real keyboard status in the app: screen 17 says whether you're typing with Flittry, You're all set checks the keyboard row once it's added, Home shows the next keyboard step (add → Full Access → ready). EN/FR/AR.
- 2026-11-10 — Bridge module renamed `flittry-bridge` / `FlittryBridge`: its pod had the same name as the keyboard target (`FlittryKeyboard`), which broke the iOS build.
- 2026-11-10 — Keyboard: the mood in use shows as a faint mascot behind the space bar (20% light, 26% dark), changing live while sliding through the moods; VoiceOver reads the mood on the space bar. Tested on a real iPhone: app ↔ keyboard bridge works.
- 2026-11-10 — Emoji keyboard in the Flittry keyboard: 1,923 emojis (Unicode Emoji 18.0, filtered by iOS version), Apple-style categories, Frequently Used, skin tones, and emoji search in EN/FR/AR. iPhones with a Home button get both the globe and emoji keys.
- 2026-11-10 — Space-bar mascot: bigger (1.5× the key height) and moved to the right end of the space bar.
- 2026-11-10 — Emoji search now matches Apple's: pill search field at the top, a row of big results under it, then the keys; ✕ clears the text (shown once something is typed); the return key is a blue ✓ that goes back to the emojis; plain space bar while searching.
- 2026-11-10 — Home rebuilt to the new design: per-mascot background scenes (uploaded to ImageKit), wordmark + profile circle, Liquid Glass input (UI only), Your moods card that changes the default mood, compact keyboard reminder. In development, hold the profile circle to restart onboarding.
- 2026-11-10 — Home: content moved down to just above the tab bar (its height is already in the bottom safe area) and the scene raised 40 pt, so the mascot and its cloud show fully above the text field.
- 2026-11-10 — Home moods: same look as the Default mood picker in Settings (full mascots, no circles; a thin accent ring only on the selected one; lock on Sassy under 18).
- 2026-11-10 — Keyboard status moved from Home to Settings: a Keyboard section at the top (Flittry keyboard · Not added / Full Access off / Ready, opens iOS Settings) with the next step under it. EN/FR/AR.
- 2026-11-10 — Home: the Chill scene is raised 30 pt more than the others, so its cloud clears the text field.
- 2026-11-10 — Home: no more jump when switching to or from Chill. Each scene is its own layer with its own position; the new one fades in over the old one (350 ms), then the old one is removed.
- 2026-11-10 — Home: every scene raised 20 pt more (60 pt, Chill 90 pt).
- 2026-11-10 — Home: every scene raised 25 pt more (85 pt, Chill 115 pt).
- 2026-11-10 — Tabs: Home and Settings slide in sideways (240 ms, Home from the left, Settings from the right, mirrored in Arabic) instead of appearing instantly; native tab bar kept (`TabTransition`). Off with Reduce Motion. Home title 38 pt and subtitle 19 pt.
- 2026-11-10 — Tab slide fixed: only the content slides (`TabSlide`), the background (Home scene, Settings image) stays still, so no white flashes during the switch.
- 2026-11-10 — Home background: two images only, light and dark, following the appearance (sky with Flittry's chat bubble), instead of one per mascot. Per-mood scenes, layers and offsets removed; title, subtitle and wordmark follow the theme.
- 2026-11-10 — Home layout checked on the iPhone 18 Pro simulator in light and dark: the sky picture now fits the screen width (no side crop) and sits just under the subtitle, with the sky's edge colors above and below it (`homeSkyTop` / `homeSkyBottom` tokens) and soft fades; stronger placeholder in the text field; input and moods card raised 36 pt above the tab bar.
- 2026-11-10 — Home sky back to full screen (3% larger than the screen, cropped evenly), so no bands or dark fades; the edge-color fills and their theme tokens removed; title block tightened so the tiles start under the subtitle. Light mode uses the new `bg-light-moodv2.png` (uploaded as `bg-light-v2.png`). Checked on the simulator in light and dark.
- 2026-11-10 — Home sky: the scene (bubble, ring, four tiles) is now centered on screen. Each picture is sized so its scene fits the width with a 12 pt margin (never smaller than the screen) and shifted by its measured scene position (`SKY_SCENE`). The dark scene is wider, so its tiles reach the screen edges evenly. Checked on the simulator in light and dark.
- 2026-11-10 — Home sky drawn 8% smaller (still centered on its scene) in light and dark; the space above and below it uses the sky's edge colors (`homeSkyTop` / `homeSkyBottom` tokens) with fades to the same color at zero alpha, so no dark bands. Input and moods card raised 20 pt more (56 pt above the tab bar). Checked on the simulator in light and dark.
- 2026-11-10 — Home sky drawn smaller again: 84% of the full-screen size (`SKY_SCALE`), light and dark. Checked on the simulator.
- 2026-11-10 — Home uses the v3 skies (`bg-light-moodv3.png`, `bg-dark-moodv3.png`, uploaded as `bg-<light|dark>-v3.png`): full screen, never scaled down, shifted so the scene is centered. Edge fills, fades and the `homeSkyTop` / `homeSkyBottom` tokens removed. Checked on the simulator in light and dark.
- 2026-11-10 — Home: "Let's chat!" and its subtitle moved down 20 pt (28 pt under the header).
- 2026-11-10 — Home input in dark mode: placeholder, sparkles and arrow in white (were hard to read on the glass); light mode unchanged.
- 2026-11-10 — Home: sky picture drawn 30 pt lower (`SKY_DOWN`), the strip above filled with the sky's top color (`homeSkyTop`) and blended in; "Let's chat!" and its subtitle white in light mode too, with a soft dark shadow, for contrast on the blue sky.
- 2026-11-10 — Home title and subtitle in light mode: Flittry's lighter purple (`Brand.lilac`) instead of white, soft shadow kept; white in dark mode.
- 2026-11-10 — Home title and subtitle back to Flittry's ink in light mode (white in dark), now with a soft shadow: a light glow under the dark text, a dark one under the white.
- 2026-11-10 — Home title and subtitle shadow: soft black in both themes.
- 2026-11-10 — Home title and subtitle: shadow removed.
- 2026-11-10 — Home layout: the Flittry logo with its slogan (`BrandHeader`) centered at the top next to the profile circle (left wordmark removed); "Let's chat!" (34 pt) and its subtitle (18 pt) moved down to just above the text field.
- 2026-11-10 — Home: the Flittry logo and slogan (`BrandHeader`, hero size) moved to where "Let's chat!" used to be, under the header row; the header row keeps only the profile circle.
- 2026-11-10 — Home header: profile circle on the left, a glass notifications bell on the right (opens Settings until there's a notifications screen; EN/FR/AR label). Logo and slogan slightly smaller (220 pt, `BrandHeader` gained a `width` option).
- 2026-11-10 — Home logo and slogan smaller again: 190 pt.
- 2026-11-10 — Notifications inbox: `notifications` table (migration 0001 applied to Neon), saved by `send-notification`, read/delete through two new Inngest functions, `/api/notifications` route, Notifications screen (swipe to delete, Read all / Delete all at the bottom), red unread dot on Home's bell, tapped pushes marked read. API reads are never cached (`no-store`). 44 tests.
- 2026-11-10 — Home logo and slogan moved 12 pt lower.
- 2026-11-10 — Notifications: the back arrow goes to Home when there's no previous screen (opened by a link or a push), instead of a GO_BACK error.
- 2026-11-10 — Home wording follows the core feature (got a text → paste it → pick a mood → Flittry writes the reply), not a chat with an AI; input icon is a message bubble instead of sparkles. EN/FR/AR.
- 2026-11-10 — Arabic: Home title and subtitle get taller lines (letters were cut); “Flittry” is no longer glued to an Arabic letter (و، لـ، بـ), which flipped it to the wrong side.
- 2026-11-10 — Home background stays in the same place in every language (it was off-center in Arabic).
- 2026-11-10 — Keyboard mood bar: mascots bigger (56 pt ball, the selected one 1.12×); what runs past the bar is cut off.
- 2026-11-10 — Home: title, subtitle, message field and moods card moved 12 pt lower.
- 2026-11-10 — Home: main block moved another 12 pt lower.
- 2026-11-10 — Keyboard types in the user's writing languages (up to 3, from the app) with a language key to switch; 20 layouts, Korean syllable composition (tested), shift layers for Hindi/Thai/Korean, no shift for Arabic/Urdu, narrower keys for 11–12-column layouts, 5 rows for Thai. Chinese and Japanese not yet (need a conversion engine).
- 2026-11-10 — You're all set follows what the user really did: the keyboard row is checked only when the keyboard is added AND has Full Access (else "Keyboard not added yet" / "Full Access is off", tap to open Settings, updates on return); skipped languages show the app language; the title uses the name when given.
- 2026-11-10 — Keyboard's primary language set to `mul` (multiple languages) instead of `en-US`, so iOS Settings no longer labels Flittry as English only. To check on the iPhone what iOS shows for it.
- 2026-11-10 — Arabic keyboard matches Apple's: same letters in the same places (ة on row 2, ء ظ ط ذ د ز ر و ى on row 3), full-width keys, row 3 starting at the left edge, letters never shrunk (26 pt).
- 2026-11-10 — Keyboard: the strip above the keys holds the paste field (`PasteBar`): Liquid Glass pill with sparkles, "Paste your message…" and ✕ to clear, EN/FR/AR (right to left in Arabic), light/dark. Static for now: a tap fills in a demo message; reading the clipboard and the 3 mood replies come with M5. Hidden on the emoji keyboard.
- 2026-11-10 — Keyboard replies demo: paste a message, tap ✨, and the keys give way to the mood's mascot writing, then 3 replies in that mood (demo text in EN/FR/AR); tapping one types it and brings the keys back.
- 2026-11-10 — Accounts with Clerk: + after Home's moods opens a sign-in sheet (Apple, Google, email code; EN/FR/AR, light/dark). Backend: Clerk webhook → Inngest → Neon (create/update/delete), guest-to-account merge on sign-in for every case (new account, webhook-made account, account on another phone, switching accounts), sign-out unlink. Migration 0002 (account columns, `device_tokens`) applied to Neon. Added `@clerk/expo`, `@clerk/backend`, `expo-apple-authentication`, `expo-auth-session`, `expo-crypto` (needs a new dev build). 56 tests.
- 2026-11-10 — Sign in with Apple behind a switch (`EXPO_PUBLIC_APPLE_SIGN_IN=true`, read by `app.config.js` and the sign-in sheet): off by default so the app builds while the App ID lacks the capability; Google and email work meanwhile.
- 2026-11-10 — Profile screen (photo, name, email, sign-in method, member since), Change password for email accounts (email code re-verification, then new password twice, 8+ characters), and Delete account (Clerk account + all data through the `delete-account` Inngest function, then a fresh start). Home's profile circle opens Profile and shows the account photo. 60 tests.
- 2026-11-10 — One name in Flittry: the name the user gives (onboarding, Settings → Your name) is shown everywhere and used by the replies; the Apple/Google account name only fills it in at sign-in when the user never gave one. Settings' name field follows a name changed elsewhere.
- 2026-11-10 — Email accounts use a password: the sheet asks for the email, then the password (known email, with Forgot password → email code → new password twice) or a new password twice and a code to confirm the email (new account). A new device may get one extra email code (Clerk client trust). Password fields shared with Change password (`PasswordFields.tsx`).
- 2026-11-10 — Change password no longer asks for the current password: after the email code, `POST /api/account/password` checks the code was confirmed in the last 10 minutes (the session's `fva`) and sets the password with Clerk's server API; the `password-changed` Inngest run signs out the other devices. Agreed exception to the Inngest rule (recorded in AGENTS.md). 64 tests.
- 2026-11-10 — Accounts finished: "Log in" on Get started signs in and restores the account's settings and answers (`GET /api/account`, read by the Clerk session), then opens Home (or continues onboarding for an account that never finished it); "Save your Flittry" sign-in offer once on Home after the paywall, with Not now; the sign-in sheet's title follows why it opened. Custom moods moved to M5/M8. 67 tests.
- 2026-11-11 — Reports: a "⚑ Report" on every piece of text Flittry writes (onboarding Aha, glow-up, recap, persona; keyboard replies: header flag or long press), Settings → Help (Report a problem, Send feedback), one report sheet with reasons, details, optional email and up to 3 pictures, all sent to Sentry User Feedback with tags. The sign-in sheet's container became the shared `BottomSheet`. Added `expo-image-picker` (photos only, no camera or microphone; needs a new dev build).
- 2026-11-11 — Settings gets the rows users expect in a mobile app: Account card, Flittry Plus (Upgrade, Restore purchases, Manage subscription), Privacy & data (with Delete account), Help (Help center, Contact us, reports), About Flittry (Rate, Share, Follow, Terms, Privacy policy, Acknowledgements). Static for now ("Coming soon"), wired one by one later in `settingsActions.ts`. EN/FR/AR.
- 2026-11-11 — Create your own mood (static): the + after Home's moods opens a 5-step creator (name, mascot, voice, note, preview) and a saved screen, from the PDF's "Personalize" flow. Nothing is saved yet; sample replies in the preview. EN/FR/AR.
- 2026-11-11 — "See all" on Home's moods card opens Your moods: the 5 Flittry moods (pick the default) and the user's own (edit, duplicate, delete). The creator now saves moods on the phone and edits them (`/mood/new?id=`). EN/FR/AR.
- 2026-11-11 — Settings rows get iOS-style icon tiles (white SF Symbol on a rounded square in a mood color), so the lists don't read as plain text.
- 2026-11-11 — Fix: Delete account didn't delete the Clerk user when the phone's row wasn't joined to the account yet (right after a sign-in, or after signing out and in again): the route now takes the account from the Clerk session. Deletion and sign-in linking share one Inngest queue per account (concurrency scope env), and a link whose Clerk account is gone stops for good, so a deleted account never comes back in Neon. 69 tests.
- 2026-11-11 — Default profile picture: without an account photo, Profile, the Settings account card and Home's top-left circle show Flittry's glass-orb picture (`design/profile-picture-default`, cut by `scripts/cut-avatar.py`, on ImageKit at `/flittry/profile/avatar-default.png`) instead of a mascot. Shared `Avatar` component.
- 2026-11-11 — Custom moods saved for real: signed-in accounts only (guests sign in first), `/api/moods` → `save-custom-mood` / `delete-custom-mood` Inngest functions → `custom_moods` in Neon (migration 0003: `deleted_at` marker and an index). The app loads them after sign-in, saves, edits, duplicates and deletes through the backend, and rolls back if it fails. 79 tests.
- 2026-11-11 — Custom-mood faces: 96 new mascots cut cleanly from the 4 sheets, each with a mood, a feeling and its color; Meet your mood shows the face Flittry picked from what the user entered (mood detected from traits, settings and the name in 3 languages; a color they don't have yet), with Change face (shuffle, 5 collections). Saved with the mood (migration 0004). 89 tests.
- 2026-11-11 — Custom mood face reveal: a "Finding its face" step before Meet your mood, where a slot reel spins through the faces (slowing down, a tick per face) and lands on the one Flittry picked (`SlotReel`), with "Reading your vibe… / Matching a face… / Found the one!". Another face spins a short reel; the springy zoom-ins are gone. Reduce Motion: no spin.
- 2026-11-11 — Custom moods stand on their own: faces are free (no collections, none locked, no Flittry mood name shown); the suggestion ranks all 96 (feeling, lean of the face's tag, a new color) and varies the order so Another face brings something different; the server records the face's tag as the base voice for the AI. Change face: only the grid scrolls, Done stays visible.
- 2026-11-11 — Mood creator polish: smoother slot reel (waits for its faces, one continuous slow-down, no fade-ins) with a light tap per face and a firm tap + success buzz on landing; faces drawn so their ball fills their place everywhere (MoodFace); Meet your mood redone (big face on a soft shadow, readable pills, Change face); Try your mood is now the last step, with Save.
- 2026-11-12 — First-time Home tips (spotlight over the message field, moods, +, See all, profile; skippable, shown once) and a "See how Flittry works" demo (phone mockup, a finger walks through turning on the keyboard to sending a reply), in Settings → Help and at the end of the tips.
- 2026-11-12 — Age on its own onboarding screen after gender (Yes / No, nothing pre-picked; Sassy comes into color on Yes); onboarding is 22 screens. Demo: Flittry's app icon on the Settings page (uploaded light and dark to ImageKit), and a last scene, "That's it! Enjoy Flittry", so the end is clear. Profile shows the Flittry Plus section too.
- 2026-11-12 — Home's Reply in the mood card scrolls sideways: Flittry's five moods, then the user's own (their faces), with a sixth bubble peeking at the edge; + is pinned at the end; names under every bubble. A custom mood can be the active one (tap; hold to edit; `activeMood.ts`); on opening, the active mood is scrolled into view.
- 2026-11-12 — Website started (`website/`, Astro + React Three Fiber): landing page with a 3D Hold & Slide hero, About, Contact, Support, Privacy policy, Terms of use, light and dark, English. Checked in headless Chrome at desktop and phone widths; `website` left out of the app's typecheck and lint. Contact email, site address and App Store link are stand-ins.
- 2026-11-12 — Website hero reworked into a keyboard to play with: sculpted keycaps with letters, each key a spring (firm press, one bounce back, slight squash), a ripple through the neighbours, a glow under the keys in the mood's color, key sounds made in the browser (switch to mute, remembered), the visitor's own keyboard plays the keys, hold the space bar and slide for moods, the sparkle key sends a wave. Opens by typing F-L-I-T-T-R-Y. Deployed by Houcine to Cloudflare (`npm run deploy`, `website/wrangler.jsonc`).
- 2026-11-12 — Website in three languages: English at `/`, French at `/fr`, Arabic at `/ar` (right to left, Arabic fonts, Arabic letters on the 3D keys, AZERTY in French). Hero fits one screen and no longer jumps on two-line replies. “How it works” plays as a 9-second film across its three cards (paste, hold and slide, replies written and one picked), only while on screen and not with Reduce Motion.
- 2026-11-13 — App buttons linked to the website (`src/lib/links.ts`), in the app's language (`/`, `/fr/`, `/ar/`), in the in-app browser: paywall Terms · Privacy, sign-in sheet legal line (always a link now), Settings → Terms of use, Privacy policy, Help center (Support page) and Contact us (support email with version and language when `EXPO_PUBLIC_SUPPORT_EMAIL` is set, else the Contact page). `EXPO_PUBLIC_WEBSITE_URL` defaults to the deployed site; the per-page `EXPO_PUBLIC_*_URL` values still override.
- 2026-11-13 — Flittry's contact email is flittry.contact@gmail.com: Settings → Contact us writes to it, and the website shows it on Contact, About and the legal pages (replacing the `.example` stand-in).
- 2026-11-13 — Keyboard: Arabic ض and ص no longer draw broken. They are ~30 pt wide at the key font size, wider than the ~24 pt label, so UILabel truncated them; letter labels now clip instead of truncating and grow past the key padding when the glyph needs it.
- 2026-11-13 — Keyboard: the violet button in the paste field shows a regenerate icon (two circling arrows with a sparkle, drawn from SF Symbols) while replies are showing, "Write new replies" for VoiceOver in EN/FR/AR; the wand stays for the first replies. Key click sound removed: haptics only.
- 2026-11-13 — Keyboard: the paste field's inside uses the key color (white in light, raised violet in dark) with a thin violet edge, so it stands apart from the keyboard background.
- 2026-11-13 — Keyboard: the paste field detects a copied message (`hasStrings`/`changeCount`, checked when the keyboard opens and each second while it's up, no paste banner). The hint becomes "Tap to paste what you copied" (EN/FR/AR) and a small soft Paste chip shows, lighter than the violet button; a tap pastes the real text (Full Access), else the demo message. A message already pasted isn't offered again until something new is copied.
- 2026-11-13 — Keyboard: the Paste chip is now a round icon-only button (clipboard icon, ✕ size, soft violet tint); VoiceOver still reads "Paste".
- 2026-11-13 — Keyboard: the paste field's hint always reads "Paste your message…"; a copied message shows only the round Paste button.
- 2026-11-13 — New splash (v3): a 3D keyboard whose space bar slides through the five moods, in two cuts (new user → Get started, returning user → Home), light and dark, no text so it serves EN/FR/AR. Old pill splash, its videos and mockups deleted. Not yet seen on a device.
- 2026-11-13 — Keyboard key design refreshed to the reference: soft raised keys (top-to-bottom fill, light top edge, soft shadow, 11 pt continuous corners), lavender function keys, rounded font (letters medium, labels semibold), semibold icons, and the return key always Flittry's violet gradient with an icon (return, send ✈, search, next, done; others keep their word). Keys sink to 95% on press and spring back (off with Reduce Motion). New tokens in `KeyboardTheme.swift` (keyBottom, functionKeyBottom, keyHighlight, primaryTop/Bottom, onPrimary), light and dark.
- 2026-11-13 — Keyboard: one shared look for every surface (`targets/keyboard/SoftSurface.swift`: `KeyStyle`, `SoftBackground`, `SoftButton`, spring press, rounded font). Applied to the keys, letter bubble, accents row (violet choice), paste field buttons (✕ and Paste lavender, write/regenerate violet), replies panel (soft reply cards that sink on tap, a small violet insert button like the return key, lavender flag and back buttons, report reasons) and the emoji search fields. Light and dark.
- 2026-11-13 — Splash, returning users: the cut no longer tries to land on Home's layout (the hand-off didn't look right); it ends as a logo (five moods in a row, wordmark, space bar key) and fades to Home.
- 2026-11-13 — Splash, returning users: the space bar key under the wordmark is gone; the slogan is shown there instead, as real text over the video (EN/FR/AR), and the cut is 2.9 s so it can be read.
- 2026-11-13 — Onboarding 4 (Meet the Moods) redone: the shake playground is replaced by a story that plays by itself (a gray keyboard and a flat "ok.", then the moods pop out and each rewrites it; EN/FR/AR). `MoodsPlayground` deleted. Not yet seen on a device.
- 2026-11-13 — Onboarding 4: story made easier to follow: Sam's question gives the "ok." a context, the space bar shows the mood's name, the line under the title says plainly what is happening at each step, and each mood gets a little more time.
- 2026-11-13 — Onboarding 4: the scene is now a real chat screen that changes look like the apps people text in; one mascot per answer and the mood's name only on the space bar (no more big mascot, bench, name chip, colored edges or glow).
- 2026-11-13 — Keyboard: options button at the end of the paste field (lavender grid; violet and turned a quarter while open). It opens `OptionsPanel` (`targets/keyboard/OptionsPanel.swift`): the area under the field blurs (keys or replies faintly visible) and six soft tiles spring out of the button, nearest first: Rewrite, Shorten, Expand, Translate, Moods, Settings (EN/FR/AR, RTL mirrored, light/dark, VoiceOver, Reduce Motion). A tap on the blur or the button closes it; a tile shows "Coming soon" for now (tools come with M5). The ✕ in the field now shows only when there's a message.
- 2026-11-13 — Keyboard options: Settings opens the app's Settings screen (`flittryaiapp://settings`, opened through the UIApplication in the responder chain, as other keyboards do; a note says to open Flittry if iOS refuses). `src/app/+native-intent.tsx` sends that link back to onboarding when it isn't finished. To be checked in the simulator and on a real iPhone.
- 2026-11-13 — Keyboard colors made unisex after tester feedback ("too girly"): cool slate neutrals instead of lavender (background, keys, function keys, ink, shadows) and one deep indigo accent (#4F46E5 light, #8B93F8 dark; return/primary gradient #5A55EE→#4338CA, dark #6366F1→#4F46E5). Only `KeyboardTheme.swift` (and MoodBar's two hard-coded violets) changed; the app's own theme is untouched.
- 2026-11-13 — Keyboard Translate panel (`targets/keyboard/TranslatePanel.swift`), opened from the options grid, in the keys' place like the replies: from/to language pills (code badge, name, ▾; the list of English / Français / العربية springs in the card's place), a turning ⇄ swap, the keyboard button to go back; the translation in a raised card with 🔊 (shimmer while translating); Insert (indigo, types it into the chat), Copy (Full Access), Listen (iOS voice), Translate again. In the keyboard's design system, EN/FR/AR (RTL mirrored), light/dark, VoiceOver, Reduce Motion. Demo translation for now (the sample message in the other language); the real one with M5 (Plus). No Share: keyboards can't open the share sheet.
- 2026-11-13 — Translate behaves as reading a received message: the pasted message's language is detected on the iPhone (NaturalLanguage: a confident sentence of 3+ words keeps any language, e.g. Español; short or unclear text leans to EN/FR/AR and the user's writing languages; Arabizi recognized by digit-letters and common words; emojis only → app language), translated into the app's language (or the user's other writing language / English if it's already in it). Buttons without duplicates: Reply (indigo, opens Flittry's replies), Copy, Listen, Translate again; the card's 🔊 and the ⇄ swap removed (→ arrow instead; the pills still let the user correct both languages). Nothing pasted: the card says "Paste a message to translate it" and Translate updates as soon as a message is pasted or cleared. Checked the detection on 20 sample messages.
- 2026-11-13 — Translate buttons clearer: the main one is wide at the bottom, "✨ Reply to this message" (Répondre à ce message / الرد على هذه الرسالة; VoiceOver hint: Flittry suggests replies you can send); above it Copy, Listen, ↻ Translate again.
- 2026-11-13 — Translate: Copy is a round icon button inside the card, beside the translation; the row under it is Listen and Translate again.
- 2026-11-13 — Options grid reordered by need: Rewrite, Translate, Moods / Shorten, Expand, Settings.
- 2026-11-13 — Space bar cleaner: the long indigo double arrow is now two small soft chevrons ‹ › at the ends (key ink at 30%), and the mood mascot behind it is fainter (10% light, 12% dark).
- 2026-11-13 — Translate Copy button gives feedback on itself: a short spinner, then green with a ✓ that pops (success haptic, VoiceOver "Copied"), then back to the copy icon after 1.4 s. New `success` tokens (green) in KeyboardTheme and `KeyStyle.success`. Without Full Access the note still asks to turn it on.
- 2026-11-13 — Translate Copy: the "Copied" note shows again, together with the green ✓.
- 2026-11-13 — Keyboard Moods panel (`targets/keyboard/MoodsPanel.swift`), from the options grid, in the keys' place: the five Flittry moods (brand order, Sassy center; locked under 18) and the account's own moods with their faces (locked ones dimmed with a lock, "needs Plus"), then Create (opens `flittryaiapp://mood/new`). The mood in use has an indigo ring and ✓; picking one goes back to the keys with it on the space bar, and the replies use its face and name (demo replies of its base mood until M5). Sliding on the space bar still picks one of the five. The app shares the moods with the keyboard (`customMoods` in the keyboard settings, updated on every change); the 96 faces are bundled in the keyboard (`scripts/make-keyboard-faces.py` → `Faces.xcassets`, about 4 MB on a phone). `+native-intent.tsx` also sends `mood/new` back to onboarding when it isn't finished. Needs `npx expo prebuild -p ios` (new files) and a new build.
- 2026-11-13 — Order mascots (advanced): the user picks up to 5 moods (Flittry or their own) for the keyboard's hold-and-slide, in order, with Restore (the five, Sassy center). In the app: Your moods → Advanced → Order mascots (`/mood/order`, `SpaceBarOrderScreen`): the bar with 5 places (hold and drag to move, tap to remove, VoiceOver move actions), Add a mood list, Restore default. In the keyboard: Moods panel → Order (`SpaceBarEditor.swift`), same controls. Stored on the phone (`src/lib/spaceBarMoods.ts`; keyboard: App Group `flittry.spaceBarMoods` + its own storage); both sides keep a timestamp and the newest wins (the app reads the keyboard's through the bridge's new `getKeyboardSpaceBar`). The slider now shows that list, faces included (gray made on the phone), skipping Sassy under 18 and deleted or locked moods. Needs a new development build (native module changed). EN/FR/AR, light/dark.
- 2026-11-13 — Order moods polish: called Order moods everywhere (not mascots), opened from a ⇆ Order moods button at the top right of Your moods (the Advanced section is gone). The order screen shows what the keyboard does: the bar of moods over a held space key, a highlight gliding from mood to mood with a finger sliding on the key (paused while dragging, off with Reduce Motion), and "Hold the space bar, then slide to switch mood". No more jump: moods sit in place and only glide while one is dragged.
- 2026-11-13 — Order moods preview drawn like the real keyboard while the space bar is held (`src/components/keyboard/KeyboardHoldPreview.tsx`): the keys blurred behind (expo-blur), the glass mood bar with the mood under the finger in color in a white highlight and the others gray (faces grayed by ImageKit, `faceUri(..., gray)`), its name, the space bar outlined in the accent with the mood faint at its end and a finger sliding; the moods are edited right in the bar. Keyboard colors in the app theme (`kb*`, `keyboardTop/Bottom`) now mirror KeyboardTheme.swift (the demo screen's keyboard uses them too). Light and dark.
- 2026-11-13 — Translate can be reported, like the replies: a 🚩 in its header (and a long press on the translation) shows the same reason grid; sent to Sentry → User Feedback by the keyboard with `report_kind: translation`, `screen: keyboard/translate`, `translate_from` / `translate_to` (the translation only, never the pasted message). `translation` added to the app's report kinds.
- 2026-11-13 — Translate's report has its own reasons and title ("What’s wrong with this translation?": Wrong meaning, Wrong language, Sounds unnatural, Offensive, Something else; EN/FR/AR; codes `wrong_meaning`, `wrong_language`, `unnatural`). Something else opens the app on Home with the report sheet already on the details step (`flittryaiapp://home?report=translation&content=…&from=…&to=…&mood=…` → `KeyboardReportOpener`), carrying the translation and `translate_from` / `translate_to` tags; there the user can write more and add screenshots. `ReportTarget` gained `reason` (skip to details) and `context` (extra tags).

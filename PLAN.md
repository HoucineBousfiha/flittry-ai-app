# Flittry v1 — Plan

The living to-do list for Flittry v1. **Check it before starting any work, and update it when the work is done.**

- Product spec: `docs/Flittry AI — Product Recap.pdf`
- Design reference: `design/` (design system, logo kit, mascots, onboarding screens 1–14)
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

## Open questions (decide before the task that needs them)

- [ ] OpenAI model for replies: check current models and prices against the $0.50 ceiling (before M5)
- [ ] Database migration tool (proposal: Drizzle ORM + drizzle-kit) (before M1)
- [ ] How to add the keyboard target with Continuous Native Generation (config plugin vs. a targets library): check current Expo SDK 58 docs (before M2)
- [ ] Production host for the API routes (before M11); serverless hosts need `Sentry.flush()` at the end of each request
- [ ] Designs for onboarding screens 15–24 (provided by Houcine) (before M7b)
- [ ] Mascot "selected" and "asleep" images per mood (before M2 keyboard mood strip)

---

## M0 — Foundations

- [x] Spec interview and decisions
- [x] Git-ignore `.env`; add `.env.example` (names only)
- [ ] Clean starter template leftovers; confirm `app.json` (name, bundle id, iOS only, icons from `design/Flittry Logo Kit/ios`)
- [ ] Splash screen (light/dark) from `design/splash-screens`
- [ ] Port design tokens (`design/Flittry Design System/tokens/theme.ts`) into the app theme
- [ ] Fonts: Fredoka (display); rounded system font for body text on iOS
- [ ] ImageKit setup: upload app images (mascots, onboarding art, backgrounds) and an image helper that builds sized URLs
- [ ] Base UI kit: key-style buttons (rest/pressed), cards, pills, glass surfaces, mascot component
- [ ] i18n setup: EN/FR/AR, device language fallback to EN, in-app switcher, full RTL for Arabic
- [ ] Typed env config (server vs `EXPO_PUBLIC_`) and API base URL (localhost on simulator, Mac LAN IP on iPhone)
- [x] Sentry in the app (`src/lib/sentry.ts`): errors, Expo Router tracing, feedback helper, strict privacy
- [ ] Flittry-styled feedback screen (EN/FR/AR, light/dark) calling `sendFeedback()`
- [ ] Lint + typecheck scripts pass; `expo-doctor` clean

## M1 — Backend core

- [ ] API routes structure (`src/app/api/...`), shared error format, request validation
- [ ] Neon connection (serverless driver) + migration setup
- [ ] Schema: `users`, `onboarding_answers`, `custom_moods`, `daily_usage`, `subscriptions`, `push_tokens` (no message content, ever)
- [ ] Guest identity: create guest user, issue long-lived token, verify on every request
- [ ] Profile endpoints: name, gender, 18+ flag, app language, writing languages, default mood, persona, texting style, spice level, time zone
- [x] Sentry on the backend (`src/server/sentry.ts`, `withSentry` route wrapper); no request bodies or message text
- [x] OpenAI client with Sentry AI monitoring, no prompt/reply text (`src/server/openai.ts`)
- [ ] Verify AI token/cost spans in Sentry once `OPENAI_API_KEY` is set
- [ ] Tests: guest creation, token auth, profile validation

## M2 — Keyboard extension: core typing

- [ ] Add keyboard extension target via config plugin (no hand edits in `ios/`)
- [ ] App Group (shared settings) + shared Keychain (guest token)
- [ ] Expo module bridge: app ↔ keyboard (settings, token, keyboard status, Full Access status)
- [ ] Layouts: English QWERTY, French AZERTY, Arabic (RTL); globe-key switching following writing languages
- [ ] Apple-like key sizes, popups, long-press accents, shift / caps lock, numbers & symbols, delete repeat, adaptive return key
- [ ] Haptics and key sounds; light and dark mode
- [ ] Works fully without Full Access (typing only)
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

- [ ] Custom emoji keyboard: categories, recents, search
- [ ] Memory and scroll performance check

## M5 — AI replies (panel + backend)

- [ ] Choose OpenAI model (see open questions); streaming with `store=false`
- [ ] Mood prompt system: 5 voices + emoji sets (1–2 emojis per reply), profile context, gender-aware grammar
- [ ] Language rules: reply in the incoming language within writing languages; dialects + Arabizi; fallback to first writing language
- [ ] Sassy: 18+ gate, spice level (teasing / bold / 🔥), suggestive never explicit, tones down outside flirty chats
- [ ] Moderation on input and output; a block suggests another mood
- [ ] Quotas: free 3/day (success only, user's local midnight), subscriber fair-use 150/day, enforced on backend
- [ ] Generate endpoint (a few options per call), regenerate
- [ ] Rewrite / shorten / expand / translate (paid only)
- [ ] Panel UI: Paste button, type or describe the situation, reply options, insert / edit / regenerate
- [ ] Optional clipboard auto-detect (offered once, explained once)
- [ ] Mood switching: hold space + slide (remote kill switch → slide across mood strip), Moods button, haptic, mascot reaction
- [ ] Subscribers: instant regenerate on switch; free: "Write in this mood" with remaining count
- [ ] Per-mood reply cache in memory only; cleared on new message
- [ ] Failures: ~10 s timeout, one auto retry, mascot error in app language, Retry button; failures don't count
- [ ] No Full Access → friendly card pointing to the app's setup guide
- [ ] Limit reached message (no button that opens the app, guideline 4.4.1); locked moods shown with a lock
- [ ] Tests: quota counting, fair-use, 18+ gate, language selection, moderation paths

## M6 — Main app

- [ ] Home: current default mood, keyboard status, quick test area
- [ ] Settings: app language, writing languages (max 3), default mood, spice level, 18+ toggle, analytics opt-out
- [ ] Free moods: quiz default + 2 picked by the user; Sassy never free
- [ ] Custom moods (subscribers): name, mascot, traits, length, emoji use, formality, instructions (moderated), preview, edit / duplicate / delete; locked (not deleted) when subscription ends
- [ ] Privacy screen ("Learn more" wording)
- [ ] Keyboard setup reminder for users who skipped it

## M7a — Onboarding screens 1–14 (designs in `design/onboarding`)

- [ ] Flow container: progress, back/skip, answers saved to the guest user
- [ ] 1 Get started (language switcher, floating mascots, "I already have an account")
- [ ] 2 Writing languages (device suggestions, search, max 3, skip)
- [ ] 3 The Stare
- [ ] 4 Meet the Moods (shake / tilt physics, tap fallback, Reduce Motion)
- [ ] 5 The Aha (in-app keyboard demo, hold space + slide)
- [ ] 6 Your name (optional)
- [ ] 7 Gender + "I'm 18 or older"
- [ ] 8 Who's in your chats?
- [ ] 9 Tricky texts (drives screen 10 and the persona)
- [ ] 10 Dynamic screen (overthinking slider / Oops fast / Oops ghost / glow-up)
- [ ] 11 Hardest texts
- [ ] 12 Texting style
- [ ] 13 Here's what we heard
- [ ] 14 Texting persona roll (persona → default mood; Ghost = Sassy only if 18+, else Chill), share card

## M7b — Onboarding screens 15–24 (blocked: waiting for designs)

- [ ] 15 Your turn, for real (notification mockups + chat + Flittry keyboard)
- [ ] 16 Keyboard setup + "Why Full Access?"
- [ ] 17 Keyboard check (real detection, specific fixes, See demo, Skip for now)
- [ ] 18 Review moment (native rating prompt)
- [ ] 19 Your Flittry is ready (summary card, shareable)
- [ ] 20 Flittry Squad invite
- [ ] 21 Allow notifications
- [ ] 22 You're all set (7 free days ready)
- [ ] 23 Trial reminder timeline
- [ ] 24 Paywall

## M8 — Monetization and accounts

- [ ] RevenueCat SDK: offerings, weekly + yearly (7-day trial), purchase, restore
- [ ] RevenueCat webhooks → `subscriptions` in Neon; backend checks entitlement per request
- [ ] Free tier after paywall close or trial end
- [ ] Clerk sign-in (Apple, Google, email): after paywall ("Save your Flittry"), first custom mood, new device
- [ ] Guest → account merge
- [ ] Account deletion (incl. Sign in with Apple token revocation)
- [ ] Tests: webhooks, entitlement checks, merge

## M9 — Notifications and background jobs

- [ ] Expo push token registration
- [ ] Inngest: day-5 trial reminder (skipped if cancelled), in mascot voice and app language
- [ ] Local notification fallback; reminder date shown in settings if notifications declined

## M10 — Analytics and privacy

- [ ] PostHog with strict event allowlist, session replay off, no message text
- [ ] Events: onboarding views/completions, screen 9 answer, screen 10 version, keyboard setup/check results, trial started, plan chosen, paywall closed, daily reply count, mood picked, free limit reached, upgrades from limit
- [ ] Reply/mood events logged by backend only (keyboard sends no analytics)
- [ ] Analytics opt-out
- [ ] Privacy policy + App Store privacy label wording
- [ ] Apply for OpenAI Zero Data Retention

## M11 — Quality and release

- [ ] Manual QA checklist (onboarding, keyboard, panel, paywall) on a real iPhone
- [ ] Accessibility: Dynamic Type, VoiceOver labels, Reduce Motion
- [ ] Choose production host and deploy API routes
- [ ] EAS build profiles (development, preview, production)
- [ ] `SENTRY_AUTH_TOKEN` set as an EAS secret so release builds upload source maps + dSYMs
- [ ] App Store: 18+ rating, screenshots, description, review notes (4.4.1, Full Access)
- [ ] TestFlight release

---

## Change log

- 2026-11-08 — Plan created after the spec interview. `.env` git-ignored, `.env.example` added.
- 2026-11-08 — Added implementation rules to `AGENTS.md`: ImageKit for images, light/dark mode, EN/FR/AR.
- 2026-11-08 — Installed Clerk skills for Claude Code (`.claude/skills/`, pinned in `skills-lock.json`): clerk, clerk-setup, clerk-expo, clerk-custom-ui, clerk-webhooks, clerk-backend-api, clerk-cli.
- 2026-11-08 — Sentry set up: projects `imhcndev/flittry-ai-app` and `imhcndev/flittry-ai-server`; errors, tracing (app → server linked), feedback helper, OpenAI cost monitoring, strict privacy.

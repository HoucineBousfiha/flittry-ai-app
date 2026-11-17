import { useSyncExternalStore } from 'react';
import PostHog from 'posthog-react-native';

import { getLanguage } from '@/i18n';
import { env } from '@/lib/env';
import { Settings } from '@/lib/settings';

/**
 * Product analytics (PostHog, EU region: Settings → Privacy & data → "Share usage data", on by
 * default). Strict by design, because Flittry handles private messages:
 * - only the events in `Events` below can be sent, with only their listed properties (choices and
 *   counts, never text, names or emails);
 * - no autocapture, no screen tracking, no session replay, no app lifecycle events, no surveys, no
 *   feature flags or remote config (all off here and in the PostHog project);
 * - PostHog drops the IP address (project setting); the only id is Flittry's random user id;
 * - the keyboard sends nothing (App Store and privacy promise); its use is counted by the server.
 * Every event also says whether it came from a development build (`dev`), to filter those out.
 */

type Plan = 'yearly' | 'weekly';
export type PaywallFrom = 'onboarding' | 'settings' | 'limit' | 'tool' | 'mood' | 'keyboard' | 'other';

/** Every event Flittry may send, and exactly what each one carries. */
export type Events = {
  /** `version`: only on screen 10, which of its four versions the tricky-text answer opened. */
  onboarding_step_viewed: { step: string; index: number; version?: 'overthinking' | 'reply-too-fast' | 'left-on-read' | 'glow-up' };
  onboarding_completed: Record<string, never>;
  /** Screen 9: which tricky-text answer (it picks screen 10's version and the persona). */
  onboarding_tricky_answered: { answer: string };
  keyboard_check_done: { added: boolean; full_access: boolean; typed_with_flittry: boolean; replied: boolean };
  paywall_viewed: { from: PaywallFrom };
  paywall_closed: { from: PaywallFrom; plan: Plan };
  plan_selected: { plan: Plan };
  purchase_started: { plan: Plan };
  purchase_completed: { plan: Plan; trial: boolean };
  purchase_cancelled: { plan: Plan };
  purchase_failed: { plan: Plan; reason: 'failed' | 'unavailable' };
  restore_done: { result: 'restored' | 'nothing' | 'unavailable' | 'failed' };
  /** The free plan's daily replies used up, in the app (the keyboard sends nothing). */
  free_limit_reached: { where: 'app' };
  /** An AI tool used in the app's Write sheet: which one, which mood (Flittry's or "custom"), how it went. */
  ai_tool_used: { tool: string; mood: string; outcome: string };
  /** A mood picked: one of Flittry's five, or "custom" for the user's own (never its name), and where. */
  mood_picked: { mood: string; where: 'onboarding' | 'home' | 'moods' | 'settings' | 'write' };
};

const KEY = 'flittry.usageData';
let on = Settings.get(KEY) !== 0;
const listeners = new Set<() => void>();

let client: PostHog | null = null;
let identified: string | null = null;

/** The PostHog client, made on first use (none without a project key in `.env`). */
function posthog() {
  if (client || !env.posthogKey) return client;
  client = new PostHog(env.posthogKey, {
    host: env.posthogHost,
    // Nothing is recorded or captured on its own: only `track` below sends anything.
    captureAppLifecycleEvents: false,
    enableSessionReplay: false,
    preloadFeatureFlags: false,
    sendFeatureFlagEvent: false,
    disableRemoteConfig: true,
    disableSurveys: true,
    errorTracking: { autocapture: { uncaughtExceptions: false, unhandledRejections: false, console: [] } },
    // PostHog also discards the IP (project setting); no GeoIP lookup either.
    disableGeoip: true,
    defaultOptIn: on,
  });
  if (!on) client.optOut();
  return client;
}

/** Sends one event from the list, with its listed properties only. Never throws. */
export function track<E extends keyof Events>(event: E, ...props: Events[E] extends Record<string, never> ? [] : [Events[E]]) {
  if (!on) return;
  try {
    posthog()?.capture(event, { ...(props[0] ?? {}), app_language: getLanguage(), dev: __DEV__ });
  } catch {
    // Analytics never gets in the user's way.
  }
}

/** Ties the events to Flittry's random user id (from `GET /api/plan`), never a name or email. */
export function identifyAnalytics(userId: string) {
  if (!on || identified === userId) return;
  identified = userId;
  try {
    posthog()?.identify(userId);
  } catch {
    // Ignored.
  }
}

/** After "Delete my data" or a sign-out: a fresh anonymous id, nothing carried over. */
export function resetAnalytics() {
  identified = null;
  try {
    client?.reset();
  } catch {
    // Ignored.
  }
}

/** Settings → Privacy & data → Share usage data. Off: nothing more is sent, at once. */
export function setUsageData(value: boolean) {
  on = value;
  Settings.set({ [KEY]: value ? 1 : 0 });
  listeners.forEach((l) => l());
  const c = posthog();
  if (!c) return;
  if (value) c.optIn();
  else c.optOut();
}

export function useUsageData(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => on,
  );
}

import * as Sentry from "@sentry/react-native";
import { isRunningInExpoGo } from "expo";

import { crashReportsOn } from "./crashReports";
import { env } from "./env";

const dsn = env.sentryDsn;

/**
 * Sentry for the iPhone app (project: imhcndev/flittry-ai-app).
 *
 * Privacy: Flittry never saves users' messages, so Sentry runs in strict mode:
 * no Session Replay, no default PII (IP, cookies, request bodies), and no
 * console breadcrumbs (they could contain message text).
 */
export function initSentry() {
  Sentry.init({
    dsn,
    enabled: Boolean(dsn),
    environment: __DEV__ ? "development" : "production",
    sendDefaultPii: false,
    initialScope: { user: { ip_address: null } },

    // Tracing: everything in dev, a sample in production.
    tracesSampleRate: __DEV__ ? 1.0 : 0.2,
    enableNativeFramesTracking: !isRunningInExpoGo(),

    integrations: [
      // Navigation spans and time-to-display for every Expo Router screen.
      Sentry.expoRouterIntegration({
        enableTimeToInitialDisplay: !isRunningInExpoGo(),
      }),
    ],

    // Settings → Crash reports off: nothing automatic leaves the phone. Feedback and reports the
    // user sends on purpose still go through.
    beforeSend(event) {
      if (!crashReportsOn() && event.type !== 'feedback') return null;
      return event;
    },
    beforeSendTransaction(event) {
      return crashReportsOn() ? event : null;
    },

    beforeBreadcrumb(breadcrumb) {
      if (breadcrumb.category === "console") return null;
      return breadcrumb;
    },
  });
}

export type FeedbackInput = {
  message: string;
  email?: string;
  name?: string;
  /** Links the feedback to an error, e.g. from `Sentry.lastEventId()`. */
  associatedEventId?: string;
};

/**
 * Sends user feedback to Sentry (shows under User Feedback in Sentry).
 * Flittry's own feedback screen (EN/FR/AR, light/dark) calls this; we don't
 * use Sentry's built-in form because it doesn't match the design system.
 */
export function sendFeedback({ message, email, name, associatedEventId }: FeedbackInput) {
  return Sentry.captureFeedback({ message, email, name, associatedEventId });
}

/** Identify the user on events (Flittry user id only, no name/email). */
export function setSentryUser(userId: string | null) {
  // ip_address: null stops Sentry from inferring the user's IP and location.
  Sentry.setUser(userId ? { id: userId, ip_address: null } : { ip_address: null });
}

export { Sentry };

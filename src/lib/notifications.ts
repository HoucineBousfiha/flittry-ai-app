import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { router, type Href } from 'expo-router';
import { useEffect, useSyncExternalStore } from 'react';
import { AppState, Linking, Settings } from 'react-native';

import { isOnboardingDone } from '@/components/onboarding/answers';
import { getStrings } from '@/i18n';
import { trialReminderDate } from '@/lib/trialReminder';
import { registerPushToken, unregisterPushToken } from '@/lib/backend';
import { loadInbox, markRead } from '@/lib/inbox';

/**
 * Notifications, kept in step with two things that can change on their own: the iOS permission
 * (the one on/off switch, in iOS Settings) and the push token (iOS can renew it). `refreshNotifications` reconciles them and runs at launch,
 * each time the app comes back to the foreground, and after every change. Whatever fails
 * (offline, backend down) is simply redone on the next run.
 */

export type Permission = 'granted' | 'denied' | 'undetermined';

/** The push token the backend knows about, so it's only sent again when it changes. */
const SYNCED_TOKEN_KEY = 'flittry.pushTokenSynced';
/**
 * When the free trial ends (ms), while it's active and set to renew. Kept in step with RevenueCat
 * (`setTrialEnd`, from `src/lib/purchases.ts`), so it's right after a restore, on a new iPhone, and
 * cleared once the trial is cancelled, converted or over.
 */
const TRIAL_END_KEY = 'flittry.trialEndsAt';
/** Older builds saved the start; no longer used. */
const OLD_TRIAL_KEY = 'flittry.trialStartedAt';

const TRIAL_REMINDER_ID = 'trial-reminder';

let permission: Permission = 'undetermined';
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());

// Shown even while the app is open.
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

function toPermission(p: Notifications.NotificationPermissionsStatus): Permission {
  // iOS also delivers quietly when the status is provisional (3) or ephemeral (4).
  const ios = p.ios?.status as number | undefined;
  if (p.granted || ios === 3 || ios === 4) return 'granted';
  return p.canAskAgain ? 'undetermined' : 'denied';
}

let running: Promise<void> = Promise.resolve();

/** Brings the permission, the backend's token and the scheduled reminders in line. One run at a time. */
export function refreshNotifications() {
  running = running.then(reconcile).catch(() => {});
  return running;
}

async function reconcile() {
  permission = toPermission(await Notifications.getPermissionsAsync());
  changed();
  const on = permission === 'granted';
  await syncPushToken(on);
  await scheduleReminders(on);
}

/** The project id Expo push tokens are issued for (set by `eas init`). */
function projectId(): string | undefined {
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined;
  return extra?.eas?.projectId ?? Constants.easConfig?.projectId;
}

async function syncPushToken(on: boolean) {
  const synced = Settings.get(SYNCED_TOKEN_KEY);
  if (!on) {
    if (typeof synced === 'string' && synced && (await unregisterPushToken(synced))) Settings.set({ [SYNCED_TOKEN_KEY]: '' });
    return;
  }
  const id = projectId();
  if (!id) return; // Push needs `eas init` first; local reminders still work.
  let token: string;
  try {
    token = (await Notifications.getExpoPushTokenAsync({ projectId: id })).data;
  } catch {
    return; // Simulator, or no push entitlement in this build.
  }
  if (token === synced) return;
  if (await registerPushToken(token)) {
    if (typeof synced === 'string' && synced) await unregisterPushToken(synced);
    Settings.set({ [SYNCED_TOKEN_KEY]: token });
  }
}

/** Local reminders: rebuilt every time, so they follow the current language and time zone. */
async function scheduleReminders(on: boolean) {
  await Notifications.cancelScheduledNotificationAsync(TRIAL_REMINDER_ID).catch(() => {});
  const endsAt = Settings.get(TRIAL_END_KEY);
  if (!on || typeof endsAt !== 'number' || endsAt <= 0) return;
  // 48 hours before the trial ends, at a friendly hour (`src/lib/trialReminder.ts`).
  const at = trialReminderDate(endsAt);
  if (at.getTime() <= Date.now()) return;
  const { title, body } = getStrings().push.trialReminder;
  await Notifications.scheduleNotificationAsync({
    identifier: TRIAL_REMINDER_ID,
    content: { title, body, data: { url: '/settings' }, interruptionLevel: 'timeSensitive' },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at },
  });
}

/**
 * The free trial as RevenueCat has it: when it ends (ms), or null when there's no trial to remind
 * about (none, cancelled, converted, over). Reschedules only when it changed.
 */
export function setTrialEnd(endsAt: number | null) {
  const saved = Settings.get(TRIAL_END_KEY);
  const next = endsAt ?? 0;
  if (saved === next && Settings.get(OLD_TRIAL_KEY) == null) return;
  Settings.set({ [TRIAL_END_KEY]: next, [OLD_TRIAL_KEY]: null });
  return refreshNotifications();
}

/** The Allow button in onboarding: shows the iOS prompt (only the first time). */
export async function askForNotifications() {
  try {
    await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowBadge: true, allowSound: true } });
  } catch {
    // The prompt couldn't show; the user can still turn them on in Settings.
  }
  await refreshNotifications();
}

/**
 * The Notifications row in Settings. The on/off switch lives in iOS Settings, so this opens
 * Flittry's notification page there. Before the user was ever asked, it shows the iOS prompt
 * instead (iOS only lists the page once the app has asked).
 */
export async function openNotificationSettings() {
  if (permission === 'undetermined') {
    await askForNotifications();
    return;
  }
  // UIApplication.openNotificationSettingsURLString; falls back to the app's page in Settings.
  Linking.openURL('app-settings:notifications').catch(() => Linking.openSettings().catch(() => {}));
}

/** Development only: a local notification in a few seconds, to see how one looks. */
export async function sendTestNotification() {
  const { title, body } = getStrings().push.test;
  await Notifications.scheduleNotificationAsync({
    content: { title, body, data: { url: '/settings' } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 3 },
  });
}

export function useNotifications() {
  const current = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => permission,
  );
  return { permission: current, on: current === 'granted' };
}

/**
 * Once, in the root layout: keeps everything in step and opens the screen a tapped notification
 * points to (also when the tap launched the app).
 */
export function useNotificationSetup() {
  const response = Notifications.useLastNotificationResponse();

  useEffect(() => {
    refreshNotifications();
    loadInbox();
    const appState = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      refreshNotifications();
      loadInbox();
    });
    // iOS renewed the token.
    const tokens = Notifications.addPushTokenListener(() => refreshNotifications());
    // A push arrived while the app is open: it's already in the inbox (the red dot shows).
    const received = Notifications.addNotificationReceivedListener(() => loadInbox());
    return () => {
      appState.remove();
      tokens.remove();
      received.remove();
    };
  }, []);

  useEffect(() => {
    // A tapped push is read.
    const notificationId = response?.notification.request.content.data?.notificationId;
    if (typeof notificationId === 'string') loadInbox().then(() => markRead(notificationId));
    const url = response?.notification.request.content.data?.url;
    if (typeof url !== 'string' || !url.startsWith('/') || !isOnboardingDone()) return;
    router.push(url as Href);
    Notifications.clearLastNotificationResponse();
  }, [response]);
}

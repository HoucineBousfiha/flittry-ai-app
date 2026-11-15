import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { router, type Href } from 'expo-router';
import { useEffect, useSyncExternalStore } from 'react';
import { AppState, Linking, Settings } from 'react-native';

import { isOnboardingDone } from '@/components/onboarding/answers';
import { getStrings } from '@/i18n';
import { getKeyboardStatus } from '@/lib/keyboard';
import { ALL_NUDGE_IDS, planNudges } from '@/lib/nudges';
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

/** Settings → Notifications → Tips & reminders (the weekly note, the comeback, the keyboard nudge). On by default. */
const TIPS_KEY = 'flittry.tips';
/** The last time the app came to the front, and when onboarding was finished (for the reminders). */
const LAST_ACTIVE_KEY = 'flittry.lastActiveAt';
const ONBOARDING_DONE_AT_KEY = 'flittry.onboardingDoneAt';

let tips = Settings.get(TIPS_KEY) !== 0;
const tipsListeners = new Set<() => void>();

/** Tips & reminders on or off; takes effect at once (the planned ones are cleared or rebuilt). */
export function setTips(on: boolean) {
  tips = on;
  Settings.set({ [TIPS_KEY]: on ? 1 : 0 });
  tipsListeners.forEach((l) => l());
  refreshNotifications();
}

export function useTips(): boolean {
  return useSyncExternalStore(
    (l) => {
      tipsListeners.add(l);
      return () => tipsListeners.delete(l);
    },
    () => tips,
  );
}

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
  // Each run happens when the app opens or comes back: that's a use (the comeback waits 10 days from it).
  Settings.set({ [LAST_ACTIVE_KEY]: Date.now() });
  if (isOnboardingDone() && typeof Settings.get(ONBOARDING_DONE_AT_KEY) !== 'number') Settings.set({ [ONBOARDING_DONE_AT_KEY]: Date.now() });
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

/** Local reminders: rebuilt every time, so they follow the current language, time zone and use. */
async function scheduleReminders(on: boolean) {
  await Promise.all([TRIAL_REMINDER_ID, ...ALL_NUDGE_IDS].map((id) => Notifications.cancelScheduledNotificationAsync(id).catch(() => {})));
  if (!on) return;
  const strings = getStrings().push;
  const at = (date: number | Date) => ({ type: Notifications.SchedulableTriggerInputTypes.DATE, date }) as const;

  // The trial reminder: 48 hours before the trial ends, at a friendly hour (`src/lib/trialReminder.ts`).
  const endsAt = Settings.get(TRIAL_END_KEY);
  let trialAt: number | null = null;
  if (typeof endsAt === 'number' && endsAt > 0 && trialReminderDate(endsAt).getTime() > Date.now()) {
    trialAt = trialReminderDate(endsAt).getTime();
    await Notifications.scheduleNotificationAsync({
      identifier: TRIAL_REMINDER_ID,
      content: { ...strings.trialReminder, data: { url: '/settings' }, interruptionLevel: 'timeSensitive' },
      trigger: at(trialAt),
    });
  }

  // Tips & reminders (`src/lib/nudges.ts`): the keyboard nudge, the comeback, the weekly note.
  if (!tips) return;
  const keyboard = getKeyboardStatus();
  const lastActive = Math.max(Number(Settings.get(LAST_ACTIVE_KEY)) || Date.now(), keyboard.lastOpenedAt ?? 0);
  const doneAt = Settings.get(ONBOARDING_DONE_AT_KEY);
  const nudges = planNudges({
    now: Date.now(),
    onboardingDoneAt: typeof doneAt === 'number' ? doneAt : null,
    keyboardReady: keyboard.known ? keyboard.added && keyboard.fullAccess === true : null,
    lastActiveAt: lastActive,
    trialReminderAt: trialAt,
    weeklyLines: strings.weekly.length,
  });
  // The weekly note is quiet (passive: no sound, the screen stays off, it waits in the list); the
  // keyboard nudge and the comeback show like any notification.
  for (const nudge of nudges) {
    const text = nudge.kind === 'keyboard' ? strings.keyboardSetup[nudge.index] : nudge.kind === 'comeback' ? strings.comeback : strings.weekly[nudge.index];
    await Notifications.scheduleNotificationAsync({
      identifier: nudge.id,
      content: { title: text.title, body: text.body, data: { url: nudge.kind === 'keyboard' ? '/settings' : '/home' }, interruptionLevel: nudge.kind === 'weekly' ? 'passive' : 'active' },
      trigger: at(nudge.at),
    });
  }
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

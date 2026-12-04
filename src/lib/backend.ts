import { getCalendars } from 'expo-localization';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

import { adoptAiConsentIfNewer, clearAiConsent, getAiConsent, subscribeAiConsent } from '@/lib/aiConsent';
import type { AiConsentRecord } from '@/lib/aiDisclosure';
import { clearCustomMoods } from '@/lib/customMoods';
import { APP_VERSION, markUpdateRequired } from '@/lib/appGate';
import { env } from '@/lib/env';
import { Sentry } from '@/lib/sentry';
import { getAnswers, isOnboardingDone, markNeedsSync, markOnboardingSynced, needsOnboardingSync, resetOnboarding, saveAnswers, setOnboardingDone } from '@/components/onboarding/answers';
import { chosenMood, personaFor, type Answers } from '@/components/onboarding/recap';
import { getLanguage } from '@/i18n';
import type { Mood, MoodEmojiUse, MoodFormality, MoodLength, MoodTrait } from '@/lib/answerOptions';
import { SHARED_GROUP, shareSettingsWithKeyboard } from '@/lib/keyboard';

const TOKEN_KEY = 'flittry.guestToken';
/** Readable after the first unlock, so the keyboard can use it while the phone is locked again. */
const KEYCHAIN = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK };
/** In the App Group's Keychain access group, so the keyboard can read it (`SharedStore.swift`). */
const SHARED_KEYCHAIN = SHARED_GROUP ? { ...KEYCHAIN, accessGroup: SHARED_GROUP } : null;

/** The saved token: the shared one, else one saved by an older build (moved to the shared group). */
async function loadToken(): Promise<string | null> {
  if (SHARED_KEYCHAIN) {
    try {
      const shared = await SecureStore.getItemAsync(TOKEN_KEY, SHARED_KEYCHAIN);
      if (shared) return shared;
    } catch {
      // This build has no App Group entitlement: use the app's own Keychain.
    }
  }
  const legacy = await SecureStore.getItemAsync(TOKEN_KEY, KEYCHAIN);
  // The old copy stays: a delete without an access group would also remove the shared copy, and
  // the shared one is always read first.
  if (legacy) await saveToken(legacy);
  return legacy;
}

/** Saves to the shared group when this build can, else to the app's own Keychain. */
async function saveToken(token: string) {
  if (SHARED_KEYCHAIN) {
    try {
      await SecureStore.setItemAsync(TOKEN_KEY, token, SHARED_KEYCHAIN);
      return;
    } catch {
      // No App Group entitlement in this build.
    }
  }
  await SecureStore.setItemAsync(TOKEN_KEY, token, KEYCHAIN);
}

const DEVICE_KEY = 'flittry.deviceKey';
let deviceKeyLoad: Promise<string | null> | null = null;

/**
 * This iPhone's key: a random id made once, in the shared Keychain (the keyboard sends it too).
 * The server counts the free replies per iPhone with it (a hash), so "Delete my data", a sign-out or
 * a reinstall (iOS keeps Keychain items) doesn't give 3 new free replies. It is never deleted and
 * points to no one: it isn't the user's id and is never stored with their data.
 */
function deviceKey(): Promise<string | null> {
  deviceKeyLoad ??= (async () => {
    const options = SHARED_KEYCHAIN ?? KEYCHAIN;
    try {
      const saved = await SecureStore.getItemAsync(DEVICE_KEY, options);
      if (saved) return saved;
      const made = Crypto.randomUUID();
      await SecureStore.setItemAsync(DEVICE_KEY, made, options);
      return made;
    } catch {
      // This build has no App Group entitlement: the app's own Keychain.
      try {
        const saved = await SecureStore.getItemAsync(DEVICE_KEY, KEYCHAIN);
        if (saved) return saved;
        const made = Crypto.randomUUID();
        await SecureStore.setItemAsync(DEVICE_KEY, made, KEYCHAIN);
        return made;
      } catch {
        return null;
      }
    }
  })().then((key) => {
    if (!key) deviceKeyLoad = null;
    return key;
  });
  return deviceKeyLoad;
}

/** Without an access group, iOS deletes the token from every group the app can use. */
const deleteToken = () => SecureStore.deleteItemAsync(TOKEN_KEY, KEYCHAIN);

class UnauthorizedError extends Error {}

/** A failed request, with the server's error code when it sent one (`{ error: { code } }`). */
export class BackendError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | null,
    message: string,
  ) {
    super(message);
  }
}

async function call(path: string, init: RequestInit & { token?: string; clerk?: string } = {}) {
  if (!env.apiUrl) throw new Error('No API URL');
  const { token, clerk, ...rest } = init;
  const device = await deviceKey();
  const response = await fetch(`${env.apiUrl}${path}`, {
    ...rest,
    // Always the live answer: iOS may otherwise reuse a cached GET (an old inbox, for example).
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache', 'X-Flittry-Version': APP_VERSION, ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(clerk ? { 'X-Clerk-Session': clerk } : {}), ...(device ? { 'X-Flittry-Device': device } : {}) },
  });
  if (response.status === 401) throw new UnauthorizedError();
  // Too old for the server (MIN_APP_VERSION): the app asks the user to update.
  if (response.status === 426) markUpdateRequired();
  if (!response.ok) {
    const code = await response
      .json()
      .then((body: { error?: { code?: unknown } }) => (typeof body?.error?.code === 'string' ? body.error.code : null))
      .catch(() => null);
    throw new BackendError(response.status, code, `${path} failed: ${response.status}`);
  }
  return response.status === 204 ? null : response.json();
}

/** Called after the token was replaced (signed-in users re-link the iPhone: `src/lib/auth.tsx`). */
const tokenResetListeners = new Set<() => void>();
export function onTokenReset(listener: () => void) {
  tokenResetListeners.add(listener);
  return () => {
    tokenResetListeners.delete(listener);
  };
}

let recovering: Promise<void> | null = null;

/**
 * The server no longer knows the saved token (the account was deleted on another iPhone, the
 * database was reset…). One recovery for everything that hit it at once: a fresh guest, the saved
 * answers sent again, and signed-in users re-linked to their account. The keyboard reads the new
 * token from the shared Keychain by itself. (2026-11-16: before, only onboarding recovered.)
 */
function recoverToken(): Promise<void> {
  recovering ??= (async () => {
    await deleteToken();
    await ensureGuest();
    if (isOnboardingDone()) {
      markNeedsSync();
      syncWithBackend();
    }
    tokenResetListeners.forEach((listener) => listener());
  })().finally(() => {
    recovering = null;
  });
  return recovering;
}

/** A request with the guest token; an unknown token is recovered once and the request tried again. */
async function authed(path: string, init: RequestInit & { clerk?: string } = {}) {
  try {
    return await call(path, { ...init, token: await ensureGuest() });
  } catch (error) {
    if (!(error instanceof UnauthorizedError)) throw error;
    await recoverToken();
    return call(path, { ...init, token: await ensureGuest() });
  }
}

let creatingGuest: Promise<string> | null = null;

/** The guest token, creating the silent guest account the first time. */
function ensureGuest(): Promise<string> {
  creatingGuest ??= (async () => {
    const saved = await loadToken();
    if (saved) return saved;
    const { token } = await call('/api/guest', { method: 'POST' });
    await saveToken(token);
    return token as string;
  })().finally(() => {
    creatingGuest = null;
  });
  return creatingGuest;
}

/**
 * An AI request made while the user watches (the onboarding recap and glow-up). Creates the guest if
 * needed. Throws on any failure or when `signal` aborts: the caller then shows its own text.
 */
export async function postAi<T>(path: string, body: unknown, signal: AbortSignal): Promise<T> {
  return (await authed(path, { method: 'POST', body: JSON.stringify(body), signal })) as T;
}

/** The user's plan today, from `GET /api/plan` (their id, Plus, uses left). */
export type RemotePlan = { userId: string; plus: boolean; used: number; limit: number; left: number };

/**
 * The plan as the backend has it. `refresh`: ask RevenueCat at once (after a purchase or a restore).
 * Null when the backend can't be reached.
 */
export async function fetchPlan(refresh = false): Promise<RemotePlan | null> {
  try {
    return (await authed(`/api/plan${refresh ? '?refresh=1' : ''}`)) as RemotePlan;
  } catch {
    return null;
  }
}

/** A one-time App Attest challenge for this iPhone (`src/lib/appAttest.ts`). Null when unavailable. */
export async function fetchAttestChallenge(): Promise<string | null> {
  try {
    return ((await authed('/api/attest/challenge')) as { challenge: string }).challenge;
  } catch {
    return null;
  }
}

/** Sends Apple's attestation. `ok`; `invalid` (Apple's answer or the challenge was refused); `retry` (offline, server). */
export async function sendAttestation(keyId: string, attestation: string, challenge: string): Promise<'ok' | 'invalid' | 'retry'> {
  try {
    await authed('/api/attest', { method: 'POST', body: JSON.stringify({ keyId, attestation, challenge }) });
    return 'ok';
  } catch (error) {
    return error instanceof BackendError && error.status === 400 ? 'invalid' : 'retry';
  }
}

async function sendOnboarding(token: string) {
  const a = getAnswers();
  await call('/api/onboarding', {
    method: 'PUT',
    token,
    body: JSON.stringify({
      profile: {
        name: a.name || null,
        gender: a.gender,
        isAdult: a.adult,
        appLanguage: getLanguage(),
        writingLanguages: a.languages,
        defaultMood: chosenMood(a),
        persona: personaFor(a).persona,
        textingStyle: a.style,
        spiceLevel: a.spice,
        timeZone: getCalendars()[0]?.timeZone ?? null,
        // The AI consent decision (null: never asked). The backend refuses AI requests without it.
        aiConsent: getAiConsent(),
      },
      answers: { chats: a.chats, hardest: a.hardest, tricky: a.tricky ?? 'overthink', overthinking: a.overthinking },
    }),
  });
  markOnboardingSynced();
}

/**
 * Creates the guest if needed and sends finished onboarding answers. Never throws: everything
 * works on the device, and what didn't reach the backend is retried on the next launch.
 */
export function syncWithBackend() {
  // One at a time, so a newer save can't be overtaken by an older one.
  syncing = syncing.then(runSync);
  return syncing;
}

let syncing: Promise<void> = Promise.resolve();

async function runSync() {
  try {
    const token = await ensureGuest();
    if (!needsOnboardingSync()) return;
    try {
      await sendOnboarding(token);
    } catch (error) {
      if (!(error instanceof UnauthorizedError)) throw error;
      // The saved token is no longer valid: start a new guest and send once more.
      await deleteToken();
      await sendOnboarding(await ensureGuest());
    }
  } catch {
    // Offline, or the local backend isn't running.
  }
}

let syncTimer: ReturnType<typeof setTimeout> | undefined;

/** Sends the profile shortly, once changes stop coming. Remembered if the app closes first. */
export function scheduleSync() {
  markNeedsSync();
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    markNeedsSync();
    syncWithBackend();
  }, 700);
}

/**
 * Sends each AI consent decision (onboarding, the consent sheet, Settings, or adopted from the
 * keyboard) to the backend. During onboarding it waits: finishing onboarding sends everything.
 */
export function startAiConsentSync() {
  return subscribeAiConsent(() => {
    if (isOnboardingDone()) scheduleSync();
  });
}

/** A change made in Settings: saved on the device at once, then sent to the backend. */
export function saveAndSync(patch: Partial<Answers>) {
  saveAnswers(patch);
  scheduleSync();
}

/** Tells the backend to send pushes to this device. True once it's saved. */
export async function registerPushToken(pushToken: string) {
  return pushTokenCall('PUT', pushToken);
}

/** Tells the backend to stop sending pushes to this device. True once it's done. */
export async function unregisterPushToken(pushToken: string) {
  return pushTokenCall('DELETE', pushToken);
}

async function pushTokenCall(method: 'PUT' | 'DELETE', pushToken: string) {
  try {
    await authed('/api/push-token', { method, body: JSON.stringify({ token: pushToken }) });
    return true;
  } catch {
    return false;
  }
}

/** Called when the user leaves the paywall: later launches open Home. */
export function finishOnboarding() {
  setOnboardingDone(true);
  shareSettingsWithKeyboard();
  syncWithBackend();
}

/** A notification from the inbox (`GET /api/notifications`), with its text in every app language. */
export type InboxNotification = {
  id: string;
  content: Record<string, { title: string; body: string }>;
  url: string | null;
  readAt: string | null;
  createdAt: string;
};

/** The notifications inbox, newest first. Throws when offline or the backend can't be reached. */
export async function fetchNotifications(): Promise<InboxNotification[]> {
  const { notifications } = await authed('/api/notifications');
  return notifications as InboxNotification[];
}

/** Marks one notification read (`id`), or all of them. True once the backend has it. */
export async function readNotifications(id?: string) {
  return inboxCall('PATCH', id);
}

/** Deletes one notification (`id`), or all of them. True once the backend has it. */
export async function deleteNotifications(id?: string) {
  return inboxCall('DELETE', id);
}

async function inboxCall(method: 'PATCH' | 'DELETE', id?: string) {
  try {
    await authed('/api/notifications', { method, body: JSON.stringify(id ? { id } : {}) });
    return true;
  } catch {
    return false;
  }
}

/**
 * After a Clerk sign-in: this device's guest joins the account (the backend merges them, see
 * `linkDevice`). True once the backend has it; retried at the next launch otherwise.
 */
export async function linkAccount(clerkSessionToken: string) {
  try {
    await authed('/api/account/link', { method: 'POST', clerk: clerkSessionToken });
    return true;
  } catch {
    return false;
  }
}

/**
 * "I already have an account": copies the account's saved settings and onboarding answers to this
 * phone. `restored`: onboarding is marked done (Home opens); `fresh`: the account has no finished
 * onboarding yet, so the user goes through it; `failed`: offline or the backend can't be reached.
 */
export async function restoreAccount(clerkSessionToken: string): Promise<'restored' | 'fresh' | 'failed'> {
  type Saved = {
    profile: {
      name: string | null;
      gender: Answers['gender'];
      isAdult: boolean;
      writingLanguages: string[];
      defaultMood: Answers['mood'] | null;
      textingStyle: Answers['style'] | null;
      spiceLevel: Answers['spice'];
      aiConsent?: AiConsentRecord | null;
    } | null;
    answers: { chats: Answers['chats']; hardest: Answers['hardest']; tricky: Answers['tricky']; overthinking: number | null } | null;
  };
  let saved: Saved;
  try {
    saved = (await call('/api/account', { clerk: clerkSessionToken })) as Saved;
  } catch (error) {
    // Why it failed (status and code, or the network), never who: App Review hit this (2.1(a)).
    Sentry.captureMessage('Account restore failed', {
      level: 'warning',
      tags: {
        area: 'auth',
        step: 'restore',
        reason: error instanceof BackendError ? `http_${error.status}` : error instanceof UnauthorizedError ? 'http_401' : 'network',
        code: error instanceof BackendError ? (error.code ?? 'none') : 'none',
      },
    });
    return 'failed';
  }
  const { profile, answers } = saved;
  if (!profile || !answers) return 'fresh';
  saveAnswers({
    name: profile.name ?? '',
    gender: profile.gender,
    adult: profile.isAdult,
    languages: profile.writingLanguages,
    mood: profile.defaultMood ?? undefined,
    style: profile.textingStyle ?? getAnswers().style,
    spice: profile.spiceLevel,
    chats: answers.chats,
    hardest: answers.hardest,
    tricky: answers.tricky,
    overthinking: answers.overthinking,
  });
  // The account's AI consent, if newer than this phone's (a decision on another iPhone counts here too).
  adoptAiConsentIfNewer(profile.aiConsent ?? null);
  setOnboardingDone(true);
  // Already on the account: nothing to send back.
  markOnboardingSynced();
  shareSettingsWithKeyboard();
  return 'restored';
}

/**
 * Change password (Profile), after the email code: the backend sets it with Clerk, no current
 * password needed. Null when saved, else the reason (Clerk's code, e.g. `form_password_pwned`;
 * `reverification_required` when the code is too old; `network` when offline).
 */
export async function changePassword(clerkSessionToken: string, password: string): Promise<string | null> {
  if (!env.apiUrl) return 'network';
  try {
    const response = await fetch(`${env.apiUrl}/api/account/password`, {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json', 'X-Clerk-Session': clerkSessionToken },
      body: JSON.stringify({ password }),
    });
    if (response.ok) return null;
    const body = (await response.json().catch(() => null)) as { error?: { code?: string } } | null;
    return body?.error?.code ?? 'unknown';
  } catch {
    return 'network';
  }
}

/**
 * Delete account (Profile): the backend deletes the user's data and, once signed in, their Clerk
 * account (`clerkSessionToken` proves it's theirs). Then this phone forgets everything: the token,
 * the onboarding answers, and the keyboard's copy of them. False when the backend can't be reached
 * (nothing is deleted then, so the user can try again).
 */
export async function deleteAccount(clerkSessionToken?: string) {
  try {
    await call('/api/account', { method: 'DELETE', token: await ensureGuest(), clerk: clerkSessionToken });
  } catch {
    return false;
  }
  await deleteToken();
  resetOnboarding();
  clearCustomMoods();
  // The data is gone: the next AI use asks again.
  clearAiConsent();
  shareSettingsWithKeyboard();
  return true;
}

/**
 * Sign out: this device's token stops opening the account, and the device starts over as a new
 * guest (its answers are sent to it). The account keeps its data for the next sign-in.
 */
export async function unlinkAccount() {
  try {
    await call('/api/account/link', { method: 'DELETE', token: await ensureGuest() });
  } catch {
    // Offline: the token is forgotten anyway, so it can't open the account from this device.
  }
  await deleteToken();
  markNeedsSync();
  syncWithBackend();
}

/** A custom mood as the backend keeps it (`/api/moods`). */
export type RemoteMood = {
  id: string;
  name: string;
  mascot: Mood;
  /** One of the 96 faces (src/lib/moodFaces.ts); null for moods saved before faces. */
  face: string | null;
  traits: MoodTrait[];
  length: MoodLength;
  emojiUse: MoodEmojiUse;
  formality: MoodFormality;
  instructions: string | null;
  locked: boolean;
  createdAt: string;
  updatedAt: string;
};

/** Reads the moods with the account's Clerk session. A 409 right after a first sign-in is retried. */
async function moodsCall(clerkSessionToken: string, init: RequestInit = {}, attempt = 0): Promise<unknown> {
  try {
    return await call('/api/moods', { ...init, clerk: clerkSessionToken });
  } catch (error) {
    // The account's row is still being made: wait a moment and try again (a few times).
    if (attempt < 3 && error instanceof Error && error.message.endsWith(': 409')) {
      await new Promise((resolve) => setTimeout(resolve, 1500 * (attempt + 1)));
      return moodsCall(clerkSessionToken, init, attempt + 1);
    }
    throw error;
  }
}

/** The account's moods, newest first. Throws when offline or not signed in. */
export async function fetchMoods(clerkSessionToken: string) {
  const { moods } = (await moodsCall(clerkSessionToken)) as { moods: RemoteMood[] };
  return moods;
}

/** Creates or edits a mood (same id = edit). Null once the backend has it, else the error code. */
export async function saveMoodRemote(clerkSessionToken: string, mood: Omit<RemoteMood, 'locked' | 'createdAt' | 'updatedAt'>) {
  return moodWrite(clerkSessionToken, { method: 'POST', body: JSON.stringify(mood) });
}

/** Who may create a mood with this name and description (`/api/moods/check`); null when offline. */
export type MoodVerdict = 'ok' | 'adult_only' | 'blocked';
export async function checkMoodRemote(clerkSessionToken: string, mood: { name: string; instructions: string | null }): Promise<MoodVerdict | null> {
  if (!env.apiUrl) return null;
  try {
    const response = await fetch(`${env.apiUrl}/api/moods/check`, {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json', 'X-Clerk-Session': clerkSessionToken },
      body: JSON.stringify(mood),
    });
    if (!response.ok) return null;
    const { verdict } = (await response.json()) as { verdict: MoodVerdict };
    return verdict;
  } catch {
    return null;
  }
}

/** Deletes a mood. Null once the backend has it, else the error code. */
export async function deleteMoodRemote(clerkSessionToken: string, id: string) {
  return moodWrite(clerkSessionToken, { method: 'DELETE', body: JSON.stringify({ id }) });
}

async function moodWrite(clerkSessionToken: string, init: RequestInit): Promise<string | null> {
  if (!env.apiUrl) return 'network';
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(`${env.apiUrl}/api/moods`, {
        ...init,
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json', 'X-Clerk-Session': clerkSessionToken },
      });
      if (response.ok) return null;
      const code = ((await response.json().catch(() => null)) as { error?: { code?: string } } | null)?.error?.code ?? 'unknown';
      // Right after a first sign-in the account may need a moment.
      if (code === 'account_not_ready' && attempt < 3) {
        await new Promise((resolve) => setTimeout(resolve, 1500 * (attempt + 1)));
        continue;
      }
      return code;
    } catch {
      return 'network';
    }
  }
}

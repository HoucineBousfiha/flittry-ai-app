import { ClerkProvider, useAuth, useClerk, useUser } from '@clerk/expo';
import { tokenCache } from '@clerk/expo/token-cache';
import * as Crypto from 'expo-crypto';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { PixelRatio } from 'react-native';

import { getAnswers, NAME_MAX_LENGTH } from '@/components/onboarding/answers';
import { checkMoodRemote, deleteAccount, deleteMoodRemote, fetchMoods, linkAccount, onTokenReset, restoreAccount, saveAndSync, saveMoodRemote, unlinkAccount, type MoodVerdict, type RemoteMood } from '@/lib/backend';
import { refreshPlan } from '@/lib/purchases';
import { clearCustomMoods, getCustomMood, getCustomMoods, setCustomMoods, type CustomMood } from '@/lib/customMoods';
import { env } from '@/lib/env';
import { Sentry } from '@/lib/sentry';
import { resetAnalytics } from '@/lib/analytics';
import { forgetChatMemory } from '@/lib/chatMemory';
import { Settings } from '@/lib/settings';

/**
 * Accounts (PLAN: optional Clerk sign-in with Apple, Google or email). Everyone starts as a silent
 * guest; signing in joins this device's guest to the account (`linkDevice` on the backend).
 * Without a publishable key in `.env`, the app stays guest-only and the sign-in sheet says so.
 */
export const AUTH_READY = env.clerkPublishableKey.startsWith('pk_');

/** The Clerk user this device's guest was last joined to, so it's only sent once per sign-in. */
const LINKED_KEY = 'flittry.linkedClerkUser';

/** Wraps the app in Clerk (session kept in the Keychain), and joins the guest after each sign-in. */
export function AuthProvider({ children }: { children: ReactNode }) {
  if (!AUTH_READY) return children;
  return (
    <ClerkProvider publishableKey={env.clerkPublishableKey} tokenCache={tokenCache}>
      <AccountLinker />
      <MoodsLoader />
      {children}
    </ClerkProvider>
  );
}

/**
 * Once signed in, tells the backend this device belongs to the account. Runs again at each launch
 * until the backend has it (offline sign-in, server down).
 */
function AccountLinker() {
  const { isLoaded, isSignedIn, userId, getToken } = useAuth();
  const { user } = useUser();
  const firstName = user?.firstName ?? null;
  // A new token (the old one was no longer known, `recoverToken`): link this iPhone again.
  const [resets, setResets] = useState(0);
  useEffect(
    () =>
      onTokenReset(() => {
        Settings.set({ [LINKED_KEY]: '' });
        setResets((n) => n + 1);
      }),
    [],
  );
  useEffect(() => {
    if (!isLoaded || !isSignedIn || !userId || Settings.get(LINKED_KEY) === userId) return;
    let alive = true;
    (async () => {
      const session = await getToken();
      if (!alive || !session || !(await linkAccount(session))) return;
      Settings.set({ [LINKED_KEY]: userId });
      fillNameFromAccount(firstName);
      // The device may now open another user (an existing account): RevenueCat follows it.
      refreshPlan(true);
    })();
    return () => {
      alive = false;
    };
  }, [isLoaded, isSignedIn, userId, getToken, firstName, resets]);
  return null;
}

/**
 * One name in Flittry: the one the user chose (onboarding or Settings → Your name), which the
 * replies use. The account's name (from Apple or Google) only fills it in when they never gave one,
 * and never replaces it.
 */
function fillNameFromAccount(firstName: string | null) {
  const name = firstName?.trim().slice(0, NAME_MAX_LENGTH);
  if (name && !getAnswers().name) saveAndSync({ name });
}

/** How the user signs in: Apple, Google, or an email code. */
export type SignInMethod = 'apple' | 'google' | 'email';

/** What the Profile screen and Home show about the account. A guest: `signedIn` false. */
export type Account = {
  loaded: boolean;
  signedIn: boolean;
  name: string | null;
  email: string | null;
  /** The account photo (from Apple, Google or an upload), or null to show the mascot. */
  imageUrl: string | null;
  method: SignInMethod | null;
  createdAt: Date | null;
  /** Email accounts only: true once a password is set (Change password), false before (Create one). */
  hasPassword: boolean;
};

const GUEST: Account = { loaded: true, signedIn: false, name: null, email: null, imageUrl: null, method: null, createdAt: null, hasPassword: false };

function useClerkAccount(): Account {
  const { isLoaded, user } = useUser();
  if (!isLoaded) return { ...GUEST, loaded: false };
  if (!user) return GUEST;
  const provider = user.externalAccounts[0]?.provider;
  return {
    loaded: true,
    signedIn: true,
    name: user.fullName || user.firstName || null,
    email: user.primaryEmailAddress?.emailAddress ?? null,
    imageUrl: user.hasImage ? user.imageUrl : null,
    method: provider === 'apple' ? 'apple' : provider === 'google' ? 'google' : 'email',
    createdAt: user.createdAt,
    hasPassword: user.passwordEnabled,
  };
}

/**
 * The account photo, sized for `points` on this screen. The photo comes from Apple, Google or the
 * user, and is served by Clerk's image CDN (it resizes from the URL), not ImageKit.
 */
export function accountPhotoUri(url: string, points: number) {
  const px = Math.ceil(points * PixelRatio.get());
  return `${url}${url.includes('?') ? '&' : '?'}width=${px}&height=${px}&fit=crop`;
}

/** The signed-in account, or a guest. Without Clerk keys everyone is a guest. */
export const useAccount: () => Account = AUTH_READY ? useClerkAccount : () => GUEST;

/**
 * Deletes the account for good (Profile → Delete account): the backend deletes the data and the
 * Clerk account, then this phone is signed out and forgets everything. False when offline.
 */
function useClerkDeleteAccount() {
  const { getToken, isSignedIn } = useAuth();
  const { signOut } = useClerk();
  return async () => {
    const session = isSignedIn ? await getToken() : null;
    if (isSignedIn && !session) return false;
    if (!(await deleteAccount(session ?? undefined))) return false;
    Settings.set({ [LINKED_KEY]: '' });
    // The Clerk account may already be gone: the local session is cleared either way.
    await signOut().catch(() => {});
    resetAnalytics();
    forgetChatMemory();
    refreshPlan();
    return true;
  };
}

export const useDeleteAccount: () => () => Promise<boolean> = AUTH_READY
  ? useClerkDeleteAccount
  : () => async () => {
      const done = await deleteAccount();
      if (done) {
        resetAnalytics();
        forgetChatMemory();
        refreshPlan();
      }
      return done;
    };

/** "I already have an account": restores the signed-in account's settings on this phone. */
/** Retries for the restore right after a sign-in (App Review hit a dead end here, 2.1(a), 2026-12-02). */
const TOKEN_TRIES = 6;
const TOKEN_WAIT_MS = 500;
const RESTORE_RETRY_MS = 1500;
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/**
 * Right after Sign in with Apple, Google or email, Clerk's first session token may not be ready
 * yet, and a phone just back from Apple's sheet may drop the first request. So: wait for the token
 * (up to ~3 s), and try the restore twice. A failure is reported to Sentry (why, never who).
 */
function useClerkRestoreAccount() {
  const { getToken } = useAuth();
  return async () => {
    let session: string | null = null;
    for (let i = 0; i < TOKEN_TRIES && !session; i++) {
      session = await getToken().catch(() => null);
      if (!session) await wait(TOKEN_WAIT_MS);
    }
    if (!session) {
      Sentry.captureMessage('Account restore failed', { level: 'warning', tags: { area: 'auth', step: 'restore', reason: 'no_token' } });
      return 'failed' as const;
    }
    const first = await restoreAccount(session);
    if (first !== 'failed') return first;
    await wait(RESTORE_RETRY_MS);
    const fresh = (await getToken().catch(() => null)) ?? session;
    return restoreAccount(fresh);
  };
}

export const useRestoreAccount: () => () => Promise<'restored' | 'fresh' | 'failed'> = AUTH_READY ? useClerkRestoreAccount : () => async () => 'fresh' as const;

/** "Save your Flittry": the sign-in offer shown once on Home, after the paywall. */
const SAVE_OFFER_KEY = 'flittry.saveOffer';

/** The paywall closed: offer to save the account next time Home opens, unless it was offered before. */
export function queueSaveOffer() {
  if (AUTH_READY && !Settings.get(SAVE_OFFER_KEY)) Settings.set({ [SAVE_OFFER_KEY]: 'pending' });
}

/** True once, when the offer is due; it's then marked as shown, so it never comes back. */
export function takeSaveOffer() {
  if (Settings.get(SAVE_OFFER_KEY) !== 'pending') return false;
  Settings.set({ [SAVE_OFFER_KEY]: 'shown' });
  return true;
}

/** Signs out of Clerk and turns this device back into a fresh guest. */
export function useSignOut() {
  const { signOut } = useClerk();
  return async () => {
    // First, while the device token still opens the account: stop it from doing so.
    await unlinkAccount();
    Settings.set({ [LINKED_KEY]: '' });
    clearCustomMoods();
    await signOut();
    // A new guest now: free plan, RevenueCat logged in as it, a fresh analytics id.
    resetAnalytics();
    forgetChatMemory();
    refreshPlan();
  };
}

/** Keeps the phone's copy of the account's moods: loaded after sign-in, cleared on sign-out. */
function MoodsLoader() {
  const { isLoaded, isSignedIn, userId } = useAuth();
  const refresh = useRefreshMoods();
  useEffect(() => {
    if (!isLoaded) return;
    if (!isSignedIn) {
      clearCustomMoods();
      return;
    }
    refresh();
  }, [isLoaded, isSignedIn, userId, refresh]);
  return null;
}

/** Loads the account's moods from the backend into the phone's copy. Offline: keeps the copy. */
function useClerkRefreshMoods() {
  const { getToken, isSignedIn } = useAuth();
  return useCallback(async () => {
    if (!isSignedIn) return;
    const session = await getToken().catch(() => null);
    if (!session) return;
    try {
      setCustomMoods((await fetchMoods(session)).map(({ updatedAt: _, ...m }) => m));
    } catch {
      // Offline or the backend is down: the copy stays as it was.
    }
  }, [getToken, isSignedIn]);
}

export const useRefreshMoods: () => () => Promise<void> = AUTH_READY ? useClerkRefreshMoods : () => async () => {};

/** What saving a mood takes (create or edit). */
export type MoodInput = Omit<CustomMood, 'id' | 'locked' | 'createdAt'> & { id?: string };

/**
 * Create, edit, duplicate and delete the account's moods. Each one updates the phone's copy at once,
 * then the backend (`/api/moods` → Inngest); if the backend says no, the copy is put back and the
 * error code is returned (`network`, `mood_limit`, `adult_only`…). Null when saved.
 */
function useClerkMoodActions() {
  const { getToken } = useAuth();
  const withSession = useCallback(
    async (write: (session: string) => Promise<string | null>, optimistic: CustomMood[]) => {
      const before = getCustomMoods();
      const session = await getToken().catch(() => null);
      if (!session) return 'not_signed_in';
      setCustomMoods(optimistic);
      const failure = await write(session);
      if (failure) setCustomMoods(before);
      return failure;
    },
    [getToken],
  );

  const save = useCallback(
    (input: MoodInput) => {
      const existing = input.id ? getCustomMood(input.id) : undefined;
      const mood: CustomMood = { locked: false, createdAt: new Date().toISOString(), ...existing, ...input, id: existing?.id ?? Crypto.randomUUID() };
      const others = getCustomMoods().filter((m) => m.id !== mood.id);
      const next = existing ? getCustomMoods().map((m) => (m.id === mood.id ? mood : m)) : [mood, ...others];
      const { locked: _, createdAt: __, ...body } = mood;
      return withSession((session) => saveMoodRemote(session, body as Omit<RemoteMood, 'locked' | 'createdAt' | 'updatedAt'>), next);
    },
    [withSession],
  );

  const remove = useCallback(
    (id: string) =>
      withSession(
        (session) => deleteMoodRemote(session, id),
        getCustomMoods().filter((m) => m.id !== id),
      ),
    [withSession],
  );

  const duplicate = useCallback(
    (id: string, name: string) => {
      const original = getCustomMood(id);
      if (!original) return Promise.resolve('not_found');
      const { id: _, locked: __, createdAt: ___, ...rest } = original;
      return save({ ...rest, name });
    },
    [save],
  );

  /** May this account create a mood with this name and description? Null when it can't tell (offline). */
  const check = useCallback(
    async (mood: { name: string; instructions: string | null }) => {
      const session = await getToken().catch(() => null);
      return session ? checkMoodRemote(session, mood) : null;
    },
    [getToken],
  );

  return { save, remove, duplicate, check };
}

const notSignedIn = async () => 'not_signed_in';
export const useMoodActions: () => {
  save: (input: MoodInput) => Promise<string | null>;
  remove: (id: string) => Promise<string | null>;
  duplicate: (id: string, name: string) => Promise<string | null>;
  check: (mood: { name: string; instructions: string | null }) => Promise<MoodVerdict | null>;
} = AUTH_READY ? useClerkMoodActions : () => ({ save: notSignedIn, remove: notSignedIn, duplicate: notSignedIn, check: async () => null });

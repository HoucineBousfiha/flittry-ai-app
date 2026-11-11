import { ClerkProvider, useAuth, useClerk, useUser } from '@clerk/expo';
import { tokenCache } from '@clerk/expo/token-cache';
import { useEffect, type ReactNode } from 'react';
import { PixelRatio, Settings } from 'react-native';

import { getAnswers, NAME_MAX_LENGTH } from '@/components/onboarding/answers';
import { deleteAccount, linkAccount, restoreAccount, saveAndSync, unlinkAccount } from '@/lib/backend';
import { env } from '@/lib/env';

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
  useEffect(() => {
    if (!isLoaded || !isSignedIn || !userId || Settings.get(LINKED_KEY) === userId) return;
    let alive = true;
    (async () => {
      const session = await getToken();
      if (!alive || !session || !(await linkAccount(session))) return;
      Settings.set({ [LINKED_KEY]: userId });
      fillNameFromAccount(firstName);
    })();
    return () => {
      alive = false;
    };
  }, [isLoaded, isSignedIn, userId, getToken, firstName]);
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
    return true;
  };
}

export const useDeleteAccount: () => () => Promise<boolean> = AUTH_READY ? useClerkDeleteAccount : () => () => deleteAccount();

/** "I already have an account": restores the signed-in account's settings on this phone. */
function useClerkRestoreAccount() {
  const { getToken } = useAuth();
  return async () => {
    const session = await getToken().catch(() => null);
    return session ? restoreAccount(session) : ('failed' as const);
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
    await signOut();
  };
}

import { ClerkProvider, useAuth, useClerk } from '@clerk/expo';
import { tokenCache } from '@clerk/expo/token-cache';
import { useEffect, type ReactNode } from 'react';
import { Settings } from 'react-native';

import { linkAccount, unlinkAccount } from '@/lib/backend';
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
  useEffect(() => {
    if (!isLoaded || !isSignedIn || !userId || Settings.get(LINKED_KEY) === userId) return;
    let alive = true;
    (async () => {
      const session = await getToken();
      if (alive && session && (await linkAccount(session))) Settings.set({ [LINKED_KEY]: userId });
    })();
    return () => {
      alive = false;
    };
  }, [isLoaded, isSignedIn, userId, getToken]);
  return null;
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

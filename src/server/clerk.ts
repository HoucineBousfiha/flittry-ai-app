import { createClerkClient, verifyToken } from '@clerk/backend';

import type { ClerkProfile } from './actions';
import { required } from './env';
import { ApiError } from './http';

let client: ReturnType<typeof createClerkClient> | undefined;

/** Clerk's backend API, with the secret key (server only, never in the app). */
export function clerk() {
  client ??= createClerkClient({ secretKey: required('CLERK_SECRET_KEY') });
  return client;
}

/**
 * The Clerk session behind the token the app sends (`X-Clerk-Session`), or a 401: the user, the
 * session, and how many minutes ago the user last proved who they are with a first factor (password
 * or email code; null when never in this session).
 */
export async function requireClerkSession(request: Request) {
  const token = request.headers.get('x-clerk-session');
  if (!token) throw new ApiError(401, 'clerk_session_missing', 'Sign in first.');
  let payload: Awaited<ReturnType<typeof verifyToken>>;
  try {
    payload = await verifyToken(token, { secretKey: required('CLERK_SECRET_KEY') });
  } catch {
    throw new ApiError(401, 'clerk_session_invalid', 'Your session has expired. Please sign in again.');
  }
  if (!payload.sub) throw new ApiError(401, 'clerk_session_invalid', 'Your session has expired. Please sign in again.');
  const age = (payload as { fva?: [number, number] }).fva?.[0];
  return { userId: payload.sub, sessionId: (payload.sid as string | undefined) ?? null, firstFactorAge: age !== undefined && age >= 0 ? age : null };
}

/** The Clerk user id behind a session token the app sends (`X-Clerk-Session`), or a 401. */
export async function requireClerkUserId(request: Request) {
  return (await requireClerkSession(request)).userId;
}

type ClerkUserLike = {
  primaryEmailAddressId?: string | null;
  emailAddresses?: { id: string; emailAddress: string }[];
  firstName?: string | null;
  lastName?: string | null;
  imageUrl?: string | null;
};

/** The fields we keep, from a Clerk user (backend API shape). */
export function profileOf(user: ClerkUserLike): ClerkProfile {
  const primary = user.emailAddresses?.find((e) => e.id === user.primaryEmailAddressId) ?? user.emailAddresses?.[0];
  return { email: primary?.emailAddress ?? null, firstName: user.firstName ?? null, lastName: user.lastName ?? null, imageUrl: user.imageUrl ?? null };
}

/** The same fields from a webhook payload (snake_case JSON). */
export function profileOfWebhook(data: {
  primary_email_address_id?: string | null;
  email_addresses?: { id: string; email_address: string }[];
  first_name?: string | null;
  last_name?: string | null;
  image_url?: string | null;
}): ClerkProfile {
  const primary = data.email_addresses?.find((e) => e.id === data.primary_email_address_id) ?? data.email_addresses?.[0];
  return { email: primary?.email_address ?? null, firstName: data.first_name ?? null, lastName: data.last_name ?? null, imageUrl: data.image_url ?? null };
}

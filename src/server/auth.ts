import { createHash, randomBytes } from 'node:crypto';

import { eq } from 'drizzle-orm';

import { requireClerkUserId } from './clerk';
import { getDb } from './db';
import { ApiError } from './http';
import { deviceTokens, users } from './schema';

/** A long random token. Only its hash is stored, so a database leak exposes no usable token. */
export function createToken() {
  return `flt_${randomBytes(32).toString('base64url')}`;
}

export function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

/** The user behind the request's `Authorization: Bearer` token, or a 401. */
export async function requireUser(request: Request) {
  const token = request.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1];
  const user = token ? await userForTokenHash(hashToken(token)) : undefined;
  if (!user) throw new ApiError(401, 'unauthorized', 'Missing or invalid token.');
  return user;
}

/** The user a device token opens: the row it created, or the account it was linked to. */
export async function userForTokenHash(tokenHash: string) {
  const db = getDb();
  // Both lookups at once (one round trip instead of two for signed-in users); the row the token
  // created wins over a linked account, as before.
  const [[own], [linked]] = await Promise.all([
    db.select().from(users).where(eq(users.tokenHash, tokenHash)).limit(1),
    db
      .select({ user: users })
      .from(deviceTokens)
      .innerJoin(users, eq(users.id, deviceTokens.userId))
      .where(eq(deviceTokens.tokenHash, tokenHash))
      .limit(1),
  ]);
  return own ?? linked?.user;
}

/** The account row of a Clerk user, if Flittry has one yet. */
export async function accountForClerkUser(clerkUserId: string) {
  const [row] = await getDb().select().from(users).where(eq(users.clerkUserId, clerkUserId)).limit(1);
  return row;
}

/**
 * The signed-in account behind the request's Clerk session (`X-Clerk-Session`), for features that
 * need an account (custom moods). 401 without a valid session. 409 `account_not_ready` in the few
 * seconds after a first sign-in, before the webhook or `link-account` has made the row: the app
 * tries again.
 */
export async function requireAccount(request: Request) {
  const clerkUserId = await requireClerkUserId(request);
  const account = await accountForClerkUser(clerkUserId);
  if (!account) throw new ApiError(409, 'account_not_ready', 'Your account is still being set up. Try again in a moment.');
  return { clerkUserId, account };
}

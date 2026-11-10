import { createHash, randomBytes } from 'node:crypto';

import { eq } from 'drizzle-orm';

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
  const [own] = await db.select().from(users).where(eq(users.tokenHash, tokenHash)).limit(1);
  if (own) return own;
  const [linked] = await db
    .select({ user: users })
    .from(deviceTokens)
    .innerJoin(users, eq(users.id, deviceTokens.userId))
    .where(eq(deviceTokens.tokenHash, tokenHash))
    .limit(1);
  return linked?.user;
}

import { createHash, randomBytes } from 'node:crypto';

import { eq } from 'drizzle-orm';

import { getDb } from './db';
import { ApiError } from './http';
import { users } from './schema';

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
  const [user] = token ? await getDb().select().from(users).where(eq(users.tokenHash, hashToken(token))).limit(1) : [];
  if (!user) throw new ApiError(401, 'unauthorized', 'Missing or invalid token.');
  return user;
}

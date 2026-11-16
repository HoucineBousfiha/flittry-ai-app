import { createHash } from 'node:crypto';

import { sql } from 'drizzle-orm';

import { getDb } from './db';
import { ApiError } from './http';
import { isProduction } from './runtime';
import { guestCreations } from './schema';

/** New guests a network address may create a day: plenty for a family or a school on one Wi-Fi. */
export const GUESTS_PER_ADDRESS_PER_DAY = 10;

/**
 * The caller's network address. On the live server only what the host sets and a caller can't
 * fake (security review, 2026-11-16): Cloudflare's `CF-Connecting-IP` (EAS Hosting runs on
 * Cloudflare), else the last `X-Forwarded-For` entry, the one the nearest proxy added (the first
 * entries are whatever the caller sent). Elsewhere (local development, tests) the usual headers.
 * Null when there's none: no limit then.
 */
export function clientAddress(request: Request, production = isProduction()): string | null {
  const cloudflare = request.headers.get('cf-connecting-ip')?.trim();
  if (cloudflare) return cloudflare;
  const forwarded = request.headers.get('x-forwarded-for')?.split(',').map((part) => part.trim()).filter(Boolean) ?? [];
  if (production) return forwarded.at(-1) ?? null;
  const address = (forwarded[0] ?? request.headers.get('x-real-ip'))?.trim();
  return address ? address : null;
}

/**
 * Counts a new guest for this address today, and refuses past the limit (429 `too_many_guests`).
 * Only a hash of the address mixed with the day is kept (so it can't be matched across days), and
 * rows older than two days are removed. Part of guest creation, so it runs in the route like the
 * insert (see `POST /api/guest`).
 */
export async function countGuestCreation(request: Request, now = new Date()) {
  const address = clientAddress(request);
  if (!address) return;
  const day = now.toISOString().slice(0, 10);
  const ipHash = createHash('sha256').update(`flittry-guest:${day}:${address}`).digest('hex');
  const db = getDb();
  const [row] = await db
    .insert(guestCreations)
    .values({ ipHash, day, count: 1 })
    .onConflictDoUpdate({ target: [guestCreations.ipHash, guestCreations.day], set: { count: sql`${guestCreations.count} + 1` } })
    .returning({ count: guestCreations.count });
  // The address's first guest today: a good moment to clear the old days.
  if (row.count === 1) await db.delete(guestCreations).where(sql`${guestCreations.day} < ${day}::date - 2`);
  if (row.count > GUESTS_PER_ADDRESS_PER_DAY) throw new ApiError(429, 'too_many_guests', 'Too many new accounts from this network today. Try again tomorrow.');
}

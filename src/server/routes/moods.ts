import { and, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';

import { CUSTOM_MOOD_LIMITS } from '@/lib/answerOptions';
import { listCustomMoods } from '@/server/actions';
import { requireAccount } from '@/server/auth';
import { getDb } from '@/server/db';
import { ApiError, readBody, route } from '@/server/http';
import { customMoodDeleted, customMoodSaved } from '@/server/inngest/events';
import { queue } from '@/server/inngest/queue';
import { classifyMoodText } from '@/server/customMoodVoice';
import { requirePlus } from '@/server/plan';
import { customMoodBody, publicCustomMood, withBaseVoice } from '@/server/moods';
import { customMoods } from '@/server/schema';

/**
 * Custom moods: the signed-in account's own moods (the five Flittry moods need no account). Every
 * request needs the Clerk session (`X-Clerk-Session`); the account comes from it.
 */

/** The account's moods, newest first. Reading changes nothing: no Inngest. */
export const GET = route('/api/moods', async (request) => {
  const { account } = await requireAccount(request);
  const moods = await listCustomMoods(account.id);
  return Response.json({ moods: moods.map(publicCustomMood) }, { headers: { 'Cache-Control': 'no-store' } });
});

/** Create or edit a mood (same id = edit), in the `save-custom-mood` Inngest function. Flittry Plus only (402 `plus_required`). */
export const POST = route('/api/moods', async (request) => {
  const { clerkUserId, account } = await requireAccount(request);
  const mood = withBaseVoice(await readBody(request, customMoodBody));
  await requirePlus(account.id);
  // A new mood counts against the limit; editing one never does.
  const [mine] = await getDb()
    .select({ id: customMoods.id, userId: customMoods.userId, deletedAt: customMoods.deletedAt })
    .from(customMoods)
    .where(eq(customMoods.id, mood.id))
    .limit(1);
  if (mine && mine.userId !== account.id) throw new ApiError(404, 'mood_not_found', 'This mood doesn’t exist.');
  if (mine?.deletedAt) throw new ApiError(410, 'mood_deleted', 'This mood was deleted.');
  if (!mine) {
    const count = await getDb().$count(customMoods, and(eq(customMoods.userId, account.id), isNull(customMoods.deletedAt)));
    if (count >= CUSTOM_MOOD_LIMITS.perAccount) throw new ApiError(409, 'mood_limit', `You can have up to ${CUSTOM_MOOD_LIMITS.perAccount} moods.`);
  }
  // The creator checks first; saving checks again, so the gate can't be skipped: a sexual mood needs
  // 18+, and nothing that crosses Flittry's hard limits is kept.
  const verdict = await classifyMoodText(mood.name, mood.instructions);
  if (verdict === 'blocked') throw new ApiError(422, 'mood_blocked', 'This mood’s description crosses Flittry’s limits.');
  if (verdict === 'adult' && !account.isAdult) throw new ApiError(403, 'mood_adult_only', 'This mood is for users who confirmed they are 18 or older.');
  await queue(customMoodSaved.create({ clerkUserId, mood, at: Date.now() }));
  return Response.json({ queued: true }, { status: 202 });
});

/** Delete a mood, in the `delete-custom-mood` Inngest function. */
export const DELETE = route('/api/moods', async (request) => {
  const { clerkUserId } = await requireAccount(request);
  const { id } = await readBody(request, z.strictObject({ id: z.uuid() }));
  await queue(customMoodDeleted.create({ clerkUserId, id, at: Date.now() }));
  return Response.json({ queued: true }, { status: 202 });
});

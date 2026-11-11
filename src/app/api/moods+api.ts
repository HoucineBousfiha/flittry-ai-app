import { z } from "zod";

import { listCustomMoods } from "@/server/actions";
import { requireAccount } from "@/server/auth";
import { getDb } from "@/server/db";
import { ApiError, readBody, route } from "@/server/http";
import { customMoodDeleted, customMoodSaved } from "@/server/inngest/events";
import { queue } from "@/server/inngest/queue";
import {
  assertMoodAllowed,
  customMoodBody,
  publicCustomMood,
} from "@/server/moods";
import { customMoods } from "@/server/schema";
import { CUSTOM_MOOD_LIMITS } from "@/lib/answerOptions";
import { and, eq, isNull } from "drizzle-orm";

/**
 * Custom moods: the signed-in account's own moods (the five Flittry moods need no account). Every
 * request needs the Clerk session (`X-Clerk-Session`); the account comes from it.
 */

/** The account's moods, newest first. Reading changes nothing: no Inngest. */
export const GET = route("/api/moods", async (request) => {
  const { account } = await requireAccount(request);
  const moods = await listCustomMoods(account.id);
  return Response.json(
    { moods: moods.map(publicCustomMood) },
    { headers: { "Cache-Control": "no-store" } },
  );
});

/** Create or edit a mood (same id = edit), in the `save-custom-mood` Inngest function. */
export const POST = route("/api/moods", async (request) => {
  const { clerkUserId, account } = await requireAccount(request);
  const mood = await readBody(request, customMoodBody);
  assertMoodAllowed(mood, account);
  // A new mood counts against the limit; editing one never does.
  const [mine] = await getDb()
    .select({
      id: customMoods.id,
      userId: customMoods.userId,
      deletedAt: customMoods.deletedAt,
    })
    .from(customMoods)
    .where(eq(customMoods.id, mood.id))
    .limit(1);
  if (mine && mine.userId !== account.id)
    throw new ApiError(404, "mood_not_found", "This mood doesn’t exist.");
  if (mine?.deletedAt)
    throw new ApiError(410, "mood_deleted", "This mood was deleted.");
  if (!mine) {
    const count = await getDb().$count(
      customMoods,
      and(eq(customMoods.userId, account.id), isNull(customMoods.deletedAt)),
    );
    if (count >= CUSTOM_MOOD_LIMITS.perAccount)
      throw new ApiError(
        409,
        "mood_limit",
        `You can have up to ${CUSTOM_MOOD_LIMITS.perAccount} moods.`,
      );
  }
  await queue(customMoodSaved.create({ clerkUserId, mood, at: Date.now() }));
  return Response.json({ queued: true }, { status: 202 });
});

/** Delete a mood, in the `delete-custom-mood` Inngest function. */
export const DELETE = route("/api/moods", async (request) => {
  const { clerkUserId } = await requireAccount(request);
  const { id } = await readBody(request, z.strictObject({ id: z.uuid() }));
  await queue(customMoodDeleted.create({ clerkUserId, id, at: Date.now() }));
  return Response.json({ queued: true }, { status: 202 });
});

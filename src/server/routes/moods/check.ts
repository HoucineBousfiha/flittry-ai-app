import { z } from 'zod';

import { CUSTOM_MOOD_LIMITS } from '@/lib/answerOptions';
import { requireAccount } from '@/server/auth';
import { assertAiAvailable } from '@/server/appGate';
import { classifyMoodText } from '@/server/customMoodVoice';
import { readBody, route } from '@/server/http';
import { requirePlus } from '@/server/plan';

const body = z.strictObject({
  name: z.string().trim().max(CUSTOM_MOOD_LIMITS.name),
  instructions: z.string().trim().max(CUSTOM_MOOD_LIMITS.note).nullable(),
});

/**
 * The creator's check, as soon as the description is written: may this account create this mood?
 * `ok`; `adult_only` (sexual, and the account isn't 18 or older: the app offers to update the age);
 * `blocked` (crosses Flittry's hard limits, for anyone). Changes nothing, so no Inngest run; it
 * only asks OpenAI's moderation, like the AI the user watches (see AGENTS.md). Flittry Plus only.
 */
export const POST = route('/api/moods/check', async (request) => {
  assertAiAvailable();
  const { account } = await requireAccount(request);
  const { name, instructions } = await readBody(request, body);
  await requirePlus(account.id);
  const verdict = await classifyMoodText(name, instructions);
  if (verdict === 'blocked') return Response.json({ verdict: 'blocked' });
  if (verdict === 'adult' && !account.isAdult) return Response.json({ verdict: 'adult_only' });
  return Response.json({ verdict: 'ok' });
});

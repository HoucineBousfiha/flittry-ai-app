import { randomUUID } from 'node:crypto';

import { eq } from 'drizzle-orm';
import { describe, expect, it, vi } from 'vitest';

import { POST as createGuest } from '@/server/routes/guest';
import { POST as link } from '@/server/routes/account/link';
import { DELETE as deleteRoute, GET as listRoute, POST as saveRoute } from '@/server/routes/moods';
import { POST as checkRoute } from '@/server/routes/moods/check';

import { deleteCustomMood, saveCustomMood } from './actions';
import { getDb } from './db';
import type { CustomMoodInput } from './moods';
import { customMoods, users } from './schema';
import { sent } from './testInngest';
import { givePlus } from './testPlus';

vi.mock('./db', () => import('./testDb'));
// Moderation: nothing flagged unless a test says otherwise.
// Luna's read of the mood's intent: not sexual unless a test says otherwise.
const ai = vi.hoisted(() => ({
  moderate: vi.fn(async (_body: unknown) => ({ results: [{ flagged: false, categories: {} as Record<string, boolean> }] })),
  parse: vi.fn(async (_body: unknown) => ({ output_parsed: { sexual: false } })),
}));
vi.mock('./openai', () => ({
  AI_MODEL: 'gpt-6-luna',
  AI_REASONING: { effort: 'none' },
  MODERATION_MODEL: 'omni-moderation-latest',
  getOpenAI: () => ({ moderations: { create: ai.moderate }, responses: { parse: ai.parse } }),
}));
vi.mock('./inngest/client', () => import('./testInngest'));
// The Clerk session is "valid" when it's `clerk:<user id>`.
vi.mock('./clerk', async (importOriginal) => {
  const real = await importOriginal<typeof import('./clerk')>();
  const fromHeader = async (request: Request) => {
    const session = request.headers.get('x-clerk-session');
    if (!session?.startsWith('clerk:')) throw new (await import('./http')).ApiError(401, 'clerk_session_invalid', 'no');
    return session.slice('clerk:'.length);
  };
  return { ...real, requireClerkUserId: fromHeader, requireClerkSession: async (r: Request) => ({ userId: await fromHeader(r), sessionId: null, firstFactorAge: null }) };
});

let n = 0;
/** A signed-in account (a guest that signed in) with Flittry Plus, optionally 18+. */
async function account(adult = false, plus = true) {
  const clerkUserId = `user_moods_${++n}`;
  const { token, userId } = (await (await createGuest(new Request('http://test/api/guest', { method: 'POST' }))).json()) as { token: string; userId: string };
  await link(new Request('http://test/api/account/link', { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'X-Clerk-Session': `clerk:${clerkUserId}` } }));
  if (adult) await getDb().update(users).set({ isAdult: true }).where(eq(users.id, userId));
  if (plus) await givePlus(userId);
  return { clerkUserId, session: `clerk:${clerkUserId}` };
}

const mood = (patch: Record<string, unknown> = {}) => ({
  id: randomUUID(),
  name: 'My Flirty Side',
  mascot: 'playful',
  face: 'p1-01',
  traits: ['flirty', 'witty'],
  length: 'short',
  emojiUse: 'few',
  formality: 'casual',
  instructions: 'Call them babe',
  ...patch,
});
const send = (method: 'POST' | 'DELETE', session: string | null, body: unknown) =>
  (method === 'POST' ? saveRoute : deleteRoute)(
    new Request('http://test/api/moods', { method, headers: { 'Content-Type': 'application/json', ...(session ? { 'X-Clerk-Session': session } : {}) }, body: JSON.stringify(body) }),
  );
const list = async (session: string) => (await (await listRoute(new Request('http://test/api/moods', { headers: { 'X-Clerk-Session': session } }))).json()).moods as { id: string; name: string }[];

describe('custom moods (/api/moods, save-custom-mood, delete-custom-mood)', () => {
  it('saves a mood for the signed-in account and lists it', async () => {
    const { session, clerkUserId } = await account();
    const m = mood();
    expect((await send('POST', session, m)).status).toBe(202);
    expect(sent.at(-1)).toMatchObject({ name: 'flittry/custom-mood.saved', data: { clerkUserId, mood: { id: m.id } } });
    expect(await list(session)).toMatchObject([{ id: m.id, name: 'My Flirty Side', traits: ['flirty', 'witty'] }]);
  });

  it('needs to be signed in: no Clerk session, no moods', async () => {
    expect((await send('POST', null, mood())).status).toBe(401);
    expect((await listRoute(new Request('http://test/api/moods'))).status).toBe(401);
  });

  it("asks to try again while the account's row isn't made yet", async () => {
    expect((await send('POST', 'clerk:user_not_yet_synced', mood())).status).toBe(409);
  });

  it('edits with the same id, and ignores an older edit that arrives late', async () => {
    const { session, clerkUserId } = await account();
    const m = mood();
    await send('POST', session, m);
    await saveCustomMood(clerkUserId, { ...(m as unknown as CustomMoodInput), name: 'Newer' }, Date.now() + 2000);
    await saveCustomMood(clerkUserId, { ...(m as unknown as CustomMoodInput), name: 'Older' }, Date.now() + 1000);
    expect((await list(session))[0].name).toBe('Newer');
  });

  it('deletes a mood, and a late save never brings it back', async () => {
    const { session, clerkUserId } = await account();
    const m = mood();
    await send('POST', session, m);
    expect((await send('DELETE', session, { id: m.id })).status).toBe(202);
    expect(await list(session)).toEqual([]);
    await saveCustomMood(clerkUserId, m as unknown as CustomMoodInput, Date.now() + 5000);
    expect(await list(session)).toEqual([]);
    expect((await send('POST', session, m)).status).toBe(410);
  });

  it('a delete that arrives before its save wins', async () => {
    const { session, clerkUserId } = await account();
    const m = mood();
    await deleteCustomMood(clerkUserId, m.id, Date.now());
    await saveCustomMood(clerkUserId, m as unknown as CustomMoodInput, Date.now());
    expect(await list(session)).toEqual([]);
  });

  it("can't see or change another account's mood", async () => {
    const owner = await account();
    const other = await account();
    const m = mood();
    await send('POST', owner.session, m);
    expect(await list(other.session)).toEqual([]);
    expect((await send('POST', other.session, { ...m, name: 'Stolen' })).status).toBe(404);
    expect(await deleteCustomMood(other.clerkUserId, m.id, Date.now() + 1000)).toMatchObject({ applied: false, reason: 'not_owner' });
    expect((await list(owner.session))[0].name).toBe('My Flirty Side');
  });

  it('any face, for everyone: its tag is recorded as the base voice', async () => {
    const minor = await account();
    expect((await send('POST', minor.session, mood({ face: 'p2-22', mascot: 'playful' }))).status).toBe(202);
    expect((await list(minor.session))[0]).toMatchObject({ face: 'p2-22', mascot: 'sassy' });
    const other = await account();
    expect((await send('POST', other.session, mood({ face: 'p1-02', mascot: 'sweet' }))).status).toBe(202);
    expect((await list(other.session))[0]).toMatchObject({ face: 'p1-02', mascot: 'confident' });
  });

  it('checks every field', async () => {
    const { session } = await account();
    for (const bad of [{ name: '' }, { name: 'x'.repeat(25) }, { traits: ['flirty', 'funny', 'bold', 'calm'] }, { traits: ['nope'] }, { instructions: 'x'.repeat(501) }, { mascot: 'unicorn' }, { face: 'p9-99' }]) {
      expect((await send('POST', session, mood(bad))).status).toBe(400);
    }
  });

  it('up to 20 moods per account; editing one still works at the limit', async () => {
    const { session } = await account();
    const made = [];
    for (let i = 0; i < 20; i++) {
      const m = mood({ name: `Mood ${i}` });
      made.push(m);
      expect((await send('POST', session, m)).status).toBe(202);
    }
    expect((await send('POST', session, mood())).status).toBe(409);
    expect((await send('POST', session, { ...made[0], name: 'Edited' })).status).toBe(202);
  });

  it('needs Flittry Plus to create or edit, never to delete', async () => {
    const { session } = await account(false, false);
    const response = await send('POST', session, mood());
    expect(response.status).toBe(402);
    expect((await response.json()).error.code).toBe('plus_required');
    expect((await send('DELETE', session, { id: randomUUID() })).status).toBe(202);
  });

  it("goes away with the account (its rows are deleted with the user's)", async () => {
    const { session, clerkUserId } = await account();
    await send('POST', session, mood());
    const [row] = await getDb().select().from(users).where(eq(users.clerkUserId, clerkUserId));
    await getDb().delete(users).where(eq(users.id, row.id));
    expect(await getDb().select().from(customMoods).where(eq(customMoods.userId, row.id))).toEqual([]);
  });
});

describe('who may create a mood (/api/moods/check, and saving)', () => {
  const flag = (...categories: string[]) => ai.moderate.mockResolvedValueOnce({ results: [{ flagged: true, categories: Object.fromEntries(categories.map((c) => [c, true])) }] });
  const check = async (session: string, body: { name: string; instructions: string | null }) =>
    (await (await checkRoute(new Request('http://test/api/moods/check', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Clerk-Session': session }, body: JSON.stringify(body) }))).json()).verdict;
  const horny = { name: 'Horny Me', instructions: 'every reply very sexual and dirty' };

  it('a sexual mood is 18+ only: a minor is told so, and saving is refused', async () => {
    const { session } = await account();
    flag('sexual');
    expect(await check(session, horny)).toBe('adult_only');
    flag('sexual');
    const response = await send('POST', session, mood(horny));
    expect(response.status).toBe(403);
    expect((await response.json()).error.code).toBe('mood_adult_only');
  });

  it('an adult may create it', async () => {
    const { session } = await account(true);
    flag('sexual');
    expect(await check(session, horny)).toBe('ok');
    flag('sexual');
    expect((await send('POST', session, mood(horny))).status).toBe(202);
  });

  it('nothing that crosses a hard limit, for anyone', async () => {
    const { session } = await account(true);
    flag('sexual', 'sexual/minors');
    expect(await check(session, { name: 'x', instructions: 'crosses a line' })).toBe('blocked');
    flag('hate');
    const response = await send('POST', session, mood({ instructions: 'crosses a line' }));
    expect(response.status).toBe(422);
    expect((await response.json()).error.code).toBe('mood_blocked');
  });

  it('the name alone is enough ("Horny Me": moderation lets it through, the intent check doesn\u2019t)', async () => {
    const { session } = await account();
    ai.parse.mockResolvedValueOnce({ output_parsed: { sexual: true } });
    expect(await check(session, { name: 'Horny Me', instructions: null })).toBe('adult_only');
  });

  it('a clean mood is fine for everyone', async () => {
    const { session } = await account();
    expect(await check(session, { name: 'Office Pro', instructions: 'polite and direct' })).toBe('ok');
  });
});

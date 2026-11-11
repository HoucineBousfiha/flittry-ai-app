import { randomUUID } from 'node:crypto';

import { eq } from 'drizzle-orm';
import { describe, expect, it, vi } from 'vitest';

import { POST as createGuest } from '@/app/api/guest+api';
import { POST as link } from '@/app/api/account/link+api';
import { DELETE as deleteRoute, GET as listRoute, POST as saveRoute } from '@/app/api/moods+api';

import { deleteCustomMood, saveCustomMood } from './actions';
import { getDb } from './db';
import type { CustomMoodInput } from './moods';
import { customMoods, users } from './schema';
import { sent } from './testInngest';

vi.mock('./db', () => import('./testDb'));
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
/** A signed-in account (a guest that signed in), optionally 18+. */
async function account(adult = false) {
  const clerkUserId = `user_moods_${++n}`;
  const { token, userId } = (await (await createGuest(new Request('http://test/api/guest', { method: 'POST' }))).json()) as { token: string; userId: string };
  await link(new Request('http://test/api/account/link', { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'X-Clerk-Session': `clerk:${clerkUserId}` } }));
  if (adult) await getDb().update(users).set({ isAdult: true }).where(eq(users.id, userId));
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

  it('saves the face, which must be one of the 96 and belong to its mood', async () => {
    const { session } = await account();
    const m = mood({ face: 'p4-22' });
    expect((await send('POST', session, m)).status).toBe(202);
    expect((await list(session))[0]).toMatchObject({ face: 'p4-22', mascot: 'playful' });
    const wrong = await send('POST', session, mood({ face: 'p1-02' }));
    expect(wrong.status).toBe(400);
    expect((await wrong.json()).error.code).toBe('face_mismatch');
  });

  it('Sassy only for 18+, and checks every field', async () => {
    const minor = await account();
    expect((await send('POST', minor.session, mood({ mascot: 'sassy', face: 'p1-06' }))).status).toBe(403);
    const adult = await account(true);
    expect((await send('POST', adult.session, mood({ mascot: 'sassy', face: 'p1-06' }))).status).toBe(202);
    for (const bad of [{ name: '' }, { name: 'x'.repeat(25) }, { traits: ['flirty', 'funny', 'bold', 'calm'] }, { traits: ['nope'] }, { instructions: 'x'.repeat(151) }, { mascot: 'unicorn' }, { face: 'p9-99' }, { face: 'p1-06' }]) {
      expect((await send('POST', adult.session, mood(bad))).status).toBe(400);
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

  it("goes away with the account (its rows are deleted with the user's)", async () => {
    const { session, clerkUserId } = await account();
    await send('POST', session, mood());
    const [row] = await getDb().select().from(users).where(eq(users.clerkUserId, clerkUserId));
    await getDb().delete(users).where(eq(users.id, row.id));
    expect(await getDb().select().from(customMoods).where(eq(customMoods.userId, row.id))).toEqual([]);
  });
});

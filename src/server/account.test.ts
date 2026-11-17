import { eq } from 'drizzle-orm';
import { describe, expect, it, vi } from 'vitest';

import { POST as createGuest } from '@/server/routes/guest';
import { DELETE as deleteAccountRoute, GET as getAccount } from '@/server/routes/account';
import { DELETE as unlink, POST as link } from '@/server/routes/account/link';
import { PUT as saveOnboarding } from '@/server/routes/onboarding';
import { GET as getProfile } from '@/server/routes/profile';
import { POST as webhook } from '@/server/routes/webhooks/clerk';

import { deleteAccount, linkDevice, syncClerkUser } from './actions';
import { hashToken } from './auth';
import { getDb } from './db';
import { deviceTokens, onboardingAnswers, users } from './schema';
import { sent } from './testInngest';

vi.mock('./db', () => import('./testDb'));
vi.mock('./inngest/client', () => import('./testInngest'));
// The Clerk session is "valid" when it's `clerk:<user id>`; the webhook body is trusted as-is.
vi.mock('./clerk', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./clerk')>()),
  requireClerkUserId: async (request: Request) => {
    const session = request.headers.get('x-clerk-session');
    if (!session?.startsWith('clerk:')) throw new (await import('./http')).ApiError(401, 'clerk_session_invalid', 'no');
    return session.slice('clerk:'.length);
  },
  requireClerkSession: async (request: Request) => {
    const session = request.headers.get('x-clerk-session');
    if (!session?.startsWith('clerk:')) throw new (await import('./http')).ApiError(401, 'clerk_session_invalid', 'no');
    return { userId: session.slice('clerk:'.length), sessionId: null, firstFactorAge: null };
  },
}));
vi.mock('@clerk/backend/webhooks', () => ({ verifyWebhook: async (request: Request) => request.json() }));

const empty = { email: null, firstName: null, lastName: null, imageUrl: null };
let n = 0;
const clerkId = () => `user_test_${++n}`;

async function newGuest() {
  return (await (await createGuest(new Request('http://test/api/guest', { method: 'POST' }))).json()) as { token: string; userId: string };
}
const row = async (id: string) => (await getDb().select().from(users).where(eq(users.id, id)))[0];
const byClerk = async (id: string) => (await getDb().select().from(users).where(eq(users.clerkUserId, id)))[0];
const linkReq = (token: string, session?: string) =>
  new Request('http://test/api/account/link', { method: 'POST', headers: { Authorization: `Bearer ${token}`, ...(session ? { 'X-Clerk-Session': session } : {}) } });
const profileOf = async (token: string) => (await getProfile(new Request('http://test/api/profile', { headers: { Authorization: `Bearer ${token}` } }))).json();

const hook = (type: string, data: Record<string, unknown>) =>
  webhook(new Request('http://test/api/webhooks/clerk', { method: 'POST', headers: { 'svix-id': `msg_${++n}` }, body: JSON.stringify({ type, data }) }));
const clerkUser = (id: string, updatedAt: number, first = 'Sara') => ({
  id,
  updated_at: updatedAt,
  first_name: first,
  last_name: 'B',
  image_url: 'https://img.clerk.com/x',
  primary_email_address_id: 'e1',
  email_addresses: [{ id: 'e1', email_address: 'sara@example.com' }],
});

describe('Clerk webhook (sync-clerk-user)', () => {
  it('creates the account row on user.created, with the Svix id as the event id', async () => {
    const id = clerkId();
    expect((await hook('user.created', clerkUser(id, 1000))).status).toBe(200);
    expect(sent.at(-1)).toMatchObject({ name: 'flittry/clerk-user.synced', id: expect.stringMatching(/^msg_/) });
    expect(await byClerk(id)).toMatchObject({ email: 'sara@example.com', firstName: 'Sara', tokenHash: null });
  });

  it('applies user.updated, and ignores an older one that arrives late', async () => {
    const id = clerkId();
    await hook('user.created', clerkUser(id, 1000));
    await hook('user.updated', clerkUser(id, 3000, 'Sarah'));
    await hook('user.updated', clerkUser(id, 2000, 'Old'));
    expect((await byClerk(id)).firstName).toBe('Sarah');
  });

  it('deletes the account on user.deleted', async () => {
    const id = clerkId();
    await hook('user.created', clerkUser(id, 1000));
    await hook('user.deleted', { id, deleted: true });
    expect(await byClerk(id)).toBeUndefined();
  });

  it('acknowledges other events without doing anything', async () => {
    const before = sent.length;
    expect((await hook('session.created', { id: 'sess_1' })).status).toBe(200);
    expect(sent.length).toBe(before);
  });
});

describe('signing in on a device (link-account)', () => {
  it('needs a valid Clerk session and a guest token', async () => {
    const { token } = await newGuest();
    expect((await link(linkReq(token))).status).toBe(401);
    expect((await link(linkReq('flt_nope', `clerk:${clerkId()}`))).status).toBe(401);
  });

  it('turns the guest into the account, keeping its answers', async () => {
    const { token, userId } = await newGuest();
    await getDb().insert(onboardingAnswers).values({ userId, chats: ['crush'], hardest: [], tricky: 'ghost' });
    const id = clerkId();
    expect((await link(linkReq(token, `clerk:${id}`))).status).toBe(202);
    expect((await row(userId)).clerkUserId).toBe(id);
    expect((await profileOf(token)).id).toBe(userId);
  });

  it('takes over the row the webhook already made', async () => {
    const id = clerkId();
    await syncClerkUser(id, 1000, { ...empty, email: 'a@b.c' });
    const webhookRow = await byClerk(id);
    const { token, userId } = await newGuest();
    await link(linkReq(token, `clerk:${id}`));
    expect(await row(webhookRow.id)).toBeUndefined();
    expect((await byClerk(id)).id).toBe(userId);
  });

  it('joins an account already used on another phone: the account wins, both phones open it', async () => {
    const id = clerkId();
    const first = await newGuest();
    await link(linkReq(first.token, `clerk:${id}`));
    const second = await newGuest();
    await link(linkReq(second.token, `clerk:${id}`));
    expect((await profileOf(second.token)).id).toBe(first.userId);
    expect((await profileOf(first.token)).id).toBe(first.userId);
    expect(await row(second.userId)).toBeUndefined();
  });

  it('switching to another account on the same phone gives that account its own row', async () => {
    const { token, userId } = await newGuest();
    const a = clerkId();
    const b = clerkId();
    await link(linkReq(token, `clerk:${a}`));
    await link(linkReq(token, `clerk:${b}`));
    const account = await byClerk(b);
    expect((await profileOf(token)).id).toBe(account.id);
    expect((await row(userId)).clerkUserId).toBe(a);
  });

  it('is safe to run twice', async () => {
    const { token, userId } = await newGuest();
    const id = clerkId();
    await linkDevice(hashToken(token), id, Date.now(), empty);
    expect(await linkDevice(hashToken(token), id, Date.now(), empty)).toMatchObject({ applied: false, reason: 'already_linked' });
    expect((await row(userId)).clerkUserId).toBe(id);
  });

  it('sign out: the token stops opening the account, which keeps its data', async () => {
    const id = clerkId();
    const first = await newGuest();
    await link(linkReq(first.token, `clerk:${id}`));
    const second = await newGuest();
    await link(linkReq(second.token, `clerk:${id}`));
    await unlink(new Request('http://test/api/account/link', { method: 'DELETE', headers: { Authorization: `Bearer ${second.token}` } }));
    expect((await profileOf(second.token)).error?.code).toBe('unauthorized');
    expect(await getDb().select().from(deviceTokens).where(eq(deviceTokens.tokenHash, hashToken(second.token)))).toHaveLength(0);
    expect(await byClerk(id)).toBeDefined();
  });

  it('deleting the account in Clerk removes it from every phone', async () => {
    const id = clerkId();
    const first = await newGuest();
    await link(linkReq(first.token, `clerk:${id}`));
    await hook('user.deleted', { id, deleted: true });
    expect((await profileOf(first.token)).error?.code).toBe('unauthorized');
  });
});

describe('deleting an account from the Profile screen (delete-account)', () => {
  const deleteReq = (token: string, session?: string) =>
    new Request('http://test/api/account', { method: 'DELETE', headers: { Authorization: `Bearer ${token}`, ...(session ? { 'X-Clerk-Session': session } : {}) } });

  it("deletes a guest's data with the device token alone", async () => {
    const { token, userId } = await newGuest();
    const response = await deleteAccountRoute(deleteReq(token));
    expect(response.status).toBe(202);
    expect(sent.at(-1)).toMatchObject({ name: 'flittry/account.deletion-requested', data: { userId, clerkUserId: null } });
    expect(await row(userId)).toBeUndefined();
    expect((await profileOf(token)).error?.code).toBe('unauthorized');
  });

  it("needs the account's own Clerk session once signed in", async () => {
    const id = clerkId();
    const { token, userId } = await newGuest();
    await link(linkReq(token, `clerk:${id}`));
    expect((await deleteAccountRoute(deleteReq(token))).status).toBe(401);
    expect((await deleteAccountRoute(deleteReq(token, `clerk:${clerkId()}`))).status).toBe(403);
    expect(await row(userId)).toBeDefined();
  });

  it('deletes the account and its data from every phone', async () => {
    const id = clerkId();
    const first = await newGuest();
    await link(linkReq(first.token, `clerk:${id}`));
    const second = await newGuest();
    await link(linkReq(second.token, `clerk:${id}`));
    expect((await deleteAccountRoute(deleteReq(first.token, `clerk:${id}`))).status).toBe(202);
    expect(sent.at(-1)).toMatchObject({ data: { clerkUserId: id } });
    expect(await byClerk(id)).toBeUndefined();
    expect(await getDb().select().from(onboardingAnswers).where(eq(onboardingAnswers.userId, first.userId))).toHaveLength(0);
    expect((await profileOf(second.token)).error?.code).toBe('unauthorized');
  });

  it("deletes the Clerk account even when this phone isn't joined to it yet (the bug)", async () => {
    // Signed in a moment ago: the webhook made the account row, link-account hasn't run yet.
    const id = clerkId();
    await hook('user.created', clerkUser(id, 1000));
    const { token, userId } = await newGuest();
    expect((await row(userId)).clerkUserId).toBeNull();
    expect((await deleteAccountRoute(deleteReq(token, `clerk:${id}`))).status).toBe(202);
    expect(sent.at(-1)).toMatchObject({ name: 'flittry/account.deletion-requested', data: { userId, clerkUserId: id, lock: `account-${id}` } });
    expect(await byClerk(id)).toBeUndefined();
    expect(await row(userId)).toBeUndefined();
  });

  it('a guest deletion has its own lock', async () => {
    const { token, userId } = await newGuest();
    await deleteAccountRoute(deleteReq(token));
    expect(sent.at(-1)).toMatchObject({ data: { clerkUserId: null, lock: `guest-${userId}` } });
  });

  it('is safe to run twice', async () => {
    const { userId } = await newGuest();
    expect(await deleteAccount(userId, null)).toMatchObject({ applied: true });
    expect(await deleteAccount(userId, null)).toMatchObject({ applied: false });
  });
});

describe('restoring an account on a new phone (GET /api/account)', () => {
  const accountReq = (session?: string) => new Request('http://test/api/account', { headers: session ? { 'X-Clerk-Session': session } : {} });
  const onboarding = {
    profile: { name: 'Sara', gender: 'woman', isAdult: true, appLanguage: 'fr', writingLanguages: ['fr', 'en'], defaultMood: 'playful', persona: 'main_character', textingStyle: { laugh: 'haha', emojis: false, length: 'long', vibe: 'sweet' }, spiceLevel: 'bold', timeZone: 'Europe/Paris' },
    answers: { chats: ['crush'], hardest: ['start'], tricky: 'overthink', overthinking: 3 },
  };

  it("returns the account's settings and onboarding answers, by the Clerk session alone", async () => {
    const id = clerkId();
    const { token } = await newGuest();
    await saveOnboarding(new Request('http://test/api/onboarding', { method: 'PUT', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(onboarding) }));
    await link(linkReq(token, `clerk:${id}`));
    const body = await (await getAccount(accountReq(`clerk:${id}`))).json();
    expect(body.profile).toMatchObject({ name: 'Sara', isAdult: true, writingLanguages: ['fr', 'en'], defaultMood: 'playful', spiceLevel: 'bold' });
    expect(body.answers).toEqual(onboarding.answers);
  });

  it('answers null for an account that never finished onboarding, or that Flittry has never seen', async () => {
    const id = clerkId();
    await hook('user.created', clerkUser(id, 1000));
    expect(await (await getAccount(accountReq(`clerk:${id}`))).json()).toMatchObject({ profile: { name: null }, answers: null });
    expect(await (await getAccount(accountReq(`clerk:${clerkId()}`))).json()).toEqual({ profile: null, answers: null });
  });

  it('needs a Clerk session', async () => {
    expect((await getAccount(accountReq())).status).toBe(401);
  });
});

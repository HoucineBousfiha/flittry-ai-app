import { and, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DELETE as deleteAccountRoute } from '@/server/routes/account';
import { POST as createGuest } from '@/server/routes/guest';
import { GET as getPlan } from '@/server/routes/plan';
import { POST as postReplies } from '@/server/routes/replies';
import { POST as postTextTool } from '@/server/routes/text-tools';
import { POST as postTranslate } from '@/server/routes/translate';
import { POST as postWebhook } from '@/server/routes/webhooks/revenuecat';

import { AI_CONSENT_VERSION } from '@/lib/aiDisclosure';
import { FREE_REPLIES_PER_DAY, PLUS_DAILY_CAP } from '@/lib/plans';

import { syncSubscription } from './actions';
import { localDay } from './plan';
import { plusEndingReminderAt, plusStillEnding } from './plusNotices';
import { dailyUsage, deviceUsage, subscriptions, users } from './schema';
import { getDb } from './testDb';
import { sent } from './testInngest';
import { givePlus } from './testPlus';

vi.mock('./db', () => import('./testDb'));
vi.mock('./inngest/client', () => import('./testInngest'));

const ai = vi.hoisted(() => ({
  parse: vi.fn(),
  moderate: vi.fn(async (_body: unknown) => ({ results: [{ flagged: false }] })),
}));
vi.mock('./openai', () => ({
  AI_MODEL: 'gpt-6-luna',
  REPLIES_MODEL: 'gpt-6.1-terra',
  REPLIES_SERVICE_TIER: 'priority',
  AI_REASONING: { effort: 'none' },
  MODERATION_MODEL: 'omni-moderation-latest',
  getOpenAI: () => ({ responses: { parse: ai.parse }, moderations: { create: ai.moderate } }),
}));

// RevenueCat: "not set up" unless a test says otherwise.
const rc = vi.hoisted(() => ({ ready: vi.fn(() => false), fetchPlus: vi.fn() }));
vi.mock('./revenuecat', () => ({ revenueCatReady: rc.ready, fetchPlus: rc.fetchPlus }));

const env = vi.hoisted(() => ({ REVENUECAT_WEBHOOK_AUTH: 'Bearer hook-secret' as string | undefined }));
vi.mock('./env', async (importOriginal) => {
  const real = await importOriginal<typeof import('./env')>();
  return { ...real, serverEnv: () => ({ ...real.serverEnv(), ...env }) };
});

const post = (path: string, token: string, body: unknown, device?: string) =>
  new Request(`http://test${path}`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, ...(device ? { 'X-Flittry-Device': device } : {}) }, body: JSON.stringify(body) });
const agreed = () => ({ given: true, version: AI_CONSENT_VERSION, at: Date.now() });
const R = { from: 'crush', theirGender: 'unknown' as const, genderClue: 'none', moment: 'testing', subtext: 'wants reassurance', goal: 'flirt back' };
const good = ['took you long enough to ask 😏', 'you tell me, you’re the one asking 💅', 'more than friends, less than boring 😌'];
const reply = (token: string, device?: string) => postReplies(post('/api/replies', token, { aiConsent: agreed(), mood: 'playful', message: 'so… what are we? 👀', appLanguage: 'en' }, device));
const code = async (response: Response) => ((await response.json()) as { error: { code: string } }).error.code;

async function newGuest() {
  return (await (await createGuest(new Request('http://test/api/guest', { method: 'POST' }))).json()) as { token: string; userId: string };
}
const usage = async (userId: string) =>
  (await getDb().select().from(dailyUsage).where(and(eq(dailyUsage.userId, userId), eq(dailyUsage.day, localDay(null)))))[0]?.count ?? 0;
const setUsage = (userId: string, count: number) => getDb().insert(dailyUsage).values({ userId, day: localDay(null), count });

beforeEach(() => {
  ai.parse.mockReset();
  ai.parse.mockResolvedValue({ output_parsed: { read: R, language: 'casual English', replies: good, meanings: [] } });
  rc.ready.mockReturnValue(false);
  rc.fetchPlus.mockReset();
  env.REVENUECAT_WEBHOOK_AUTH = 'Bearer hook-secret';
});

describe('the free plan', () => {
  it(`gets ${FREE_REPLIES_PER_DAY} replies a day, then 402 quota_reached (without asking the AI)`, async () => {
    const { token, userId } = await newGuest();
    for (let i = 0; i < FREE_REPLIES_PER_DAY; i++) {
      const response = await reply(token);
      expect(response.status).toBe(200);
      // Each answer says how many free replies are left today: 2, 1, 0.
      expect((await response.json()).left).toBe(FREE_REPLIES_PER_DAY - 1 - i);
    }
    expect(await usage(userId)).toBe(FREE_REPLIES_PER_DAY);
    ai.parse.mockClear();
    const response = await reply(token);
    expect(response.status).toBe(402);
    expect(await code(response)).toBe('quota_reached');
    expect(ai.parse).not.toHaveBeenCalled();
  });

  it('a burst of requests at once still gets only 3 (each use is counted before the AI is asked)', async () => {
    const { token, userId } = await newGuest();
    const responses = await Promise.all(Array.from({ length: 10 }, () => reply(token)));
    const statuses = responses.map((r) => r.status);
    expect(statuses.filter((s) => s === 200)).toHaveLength(FREE_REPLIES_PER_DAY);
    expect(statuses.filter((s) => s === 402)).toHaveLength(10 - FREE_REPLIES_PER_DAY);
    expect(ai.parse).toHaveBeenCalledTimes(FREE_REPLIES_PER_DAY);
    // The refused ones were given back: the day shows exactly the 3 written.
    expect(await usage(userId)).toBe(FREE_REPLIES_PER_DAY);
  });

  it('"Delete my data" (a new guest on the same iPhone) does not give 3 new free replies', async () => {
    const iphone = crypto.randomUUID();
    const first = await newGuest();
    for (let i = 0; i < FREE_REPLIES_PER_DAY; i++) expect((await reply(first.token, iphone)).status).toBe(200);
    expect((await deleteAccountRoute(new Request('http://test/api/account', { method: 'DELETE', headers: { Authorization: `Bearer ${first.token}` } }))).status).toBe(202);
    const again = await newGuest();
    const response = await reply(again.token, iphone);
    expect(response.status).toBe(402);
    expect(await code(response)).toBe('quota_reached');
    // The plan says so too, and another iPhone is not affected.
    const plan = await (await getPlan(new Request('http://test/api/plan', { headers: { Authorization: `Bearer ${again.token}`, 'X-Flittry-Device': iphone } }))).json();
    expect(plan).toMatchObject({ plus: false, left: 0 });
    expect((await reply(again.token, crypto.randomUUID())).status).toBe(200);
  });

  it('the iPhone count stores only a hash of its key', async () => {
    const iphone = crypto.randomUUID();
    const { token } = await newGuest();
    await reply(token, iphone);
    const rows = await getDb().select().from(deviceUsage);
    expect(rows.some((r) => r.deviceHash.includes(iphone))).toBe(false);
    expect(rows.some((r) => r.deviceHash.length === 64 && r.count >= 1)).toBe(true);
  });

  it("a failed reply doesn't count", async () => {
    const { token, userId } = await newGuest();
    ai.parse.mockRejectedValue(new Error('down'));
    expect((await reply(token)).status).toBe(502);
    expect(await usage(userId)).toBe(0);
  });

  it('Translate, Shorten, Expand, Rewrite and own moods are Plus only', async () => {
    const { token } = await newGuest();
    const responses = [
      await postTranslate(post('/api/translate', token, { aiConsent: agreed(), text: 'salut', to: 'en' })),
      await postTextTool(post('/api/text-tools', token, { aiConsent: agreed(), action: 'shorten', text: 'I was wondering if maybe we could meet up later today' })),
      await postReplies(post('/api/replies', token, { aiConsent: agreed(), mood: 'playful', message: 'hey', appLanguage: 'en', customMoodId: crypto.randomUUID() })),
    ];
    for (const response of responses) {
      expect(response.status).toBe(402);
      expect(await code(response)).toBe('plus_required');
    }
    expect(ai.parse).not.toHaveBeenCalled();
  });

  it('a purchase the webhook has not brought yet still counts (RevenueCat is asked before refusing)', async () => {
    const { token, userId } = await newGuest();
    await setUsage(userId, FREE_REPLIES_PER_DAY);
    rc.ready.mockReturnValue(true);
    rc.fetchPlus.mockResolvedValue({ active: true, expiresAt: Date.now() + 86_400_000, productId: 'flittry_plus_weekly', status: 'active', willRenew: true });
    expect((await reply(token)).status).toBe(200);
    expect(sent.some((e) => e.name === 'flittry/subscription.changed' && e.data.userId === userId)).toBe(true);
  });
});

describe('Flittry Plus', () => {
  it(`has a fair-use cap of ${PLUS_DAILY_CAP} a day (429 fair_use_reached)`, async () => {
    const { token, userId } = await newGuest();
    await givePlus(userId);
    await setUsage(userId, PLUS_DAILY_CAP - 1);
    const ok = await reply(token);
    expect(ok.status).toBe(200);
    expect((await ok.json()).left).toBeUndefined();
    const response = await reply(token);
    expect(response.status).toBe(429);
    expect(await code(response)).toBe('fair_use_reached');
  });

  it('ends when it expires', async () => {
    const { token, userId } = await newGuest();
    await givePlus(userId);
    await getDb().update(subscriptions).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(subscriptions.userId, userId));
    expect(await code(await postTranslate(post('/api/translate', token, { aiConsent: agreed(), text: 'salut', to: 'en' })))).toBe('plus_required');
  });

  it('sync-subscription saves what RevenueCat says, and an expiry after it', async () => {
    const { userId } = await newGuest();
    const expiresAt = Date.now() + 7 * 86_400_000;
    await syncSubscription(userId, async () => ({ active: true, expiresAt, productId: 'flittry_plus_yearly', status: 'trialing', willRenew: true }));
    expect((await getDb().select().from(subscriptions).where(eq(subscriptions.userId, userId)))[0]).toMatchObject({ status: 'trialing', productId: 'flittry_plus_yearly' });
    await syncSubscription(userId, async () => ({ active: false, expiresAt: null, productId: null, status: 'none', willRenew: null }));
    expect((await getDb().select().from(subscriptions).where(eq(subscriptions.userId, userId)))[0].status).toBe('expired');
    expect(await syncSubscription(crypto.randomUUID(), async () => ({ active: true, expiresAt: null, productId: null, status: 'active', willRenew: true }))).toMatchObject({ applied: false });
  });
});

describe('GET /api/plan', () => {
  it("gives the user's id, Plus and the uses left today", async () => {
    const { token, userId } = await newGuest();
    await setUsage(userId, 1);
    const plan = await (await getPlan(new Request('http://test/api/plan', { headers: { Authorization: `Bearer ${token}` } }))).json();
    expect(plan).toEqual({ userId, plus: false, used: 1, limit: FREE_REPLIES_PER_DAY, left: FREE_REPLIES_PER_DAY - 1 });
  });

  it('?refresh=1 asks RevenueCat at once and queues the save', async () => {
    const { token, userId } = await newGuest();
    rc.ready.mockReturnValue(true);
    rc.fetchPlus.mockResolvedValue({ active: true, expiresAt: null, productId: 'flittry_plus_yearly', status: 'trialing', willRenew: true });
    const plan = await (await getPlan(new Request('http://test/api/plan?refresh=1', { headers: { Authorization: `Bearer ${token}` } }))).json();
    expect(plan).toMatchObject({ plus: true, limit: PLUS_DAILY_CAP });
    expect(sent.at(-1)).toMatchObject({ name: 'flittry/subscription.changed', data: { userId, source: 'app' } });
  });
});

describe('RevenueCat webhook', () => {
  const hook = (auth: string | null, event: unknown) =>
    postWebhook(new Request('http://test/api/webhooks/revenuecat', { method: 'POST', headers: auth ? { Authorization: auth } : {}, body: JSON.stringify({ api_version: '1.0', event }) }));

  it('needs the Authorization set in RevenueCat', async () => {
    expect((await hook(null, { id: 'e1' })).status).toBe(401);
    expect((await hook('Bearer wrong', { id: 'e1' })).status).toBe(401);
    env.REVENUECAT_WEBHOOK_AUTH = undefined;
    expect((await hook('Bearer hook-secret', { id: 'e1' })).status).toBe(503);
  });

  it("queues a sync for each Flittry user it names (not RevenueCat's anonymous ids), once per event", async () => {
    const a = crypto.randomUUID();
    const b = crypto.randomUUID();
    const before = sent.length;
    const response = await hook('Bearer hook-secret', { id: 'evt-1', type: 'TRANSFER', app_user_id: a, aliases: [a, '$RCAnonymousID:abc'], transferred_from: [b] });
    expect(response.status).toBe(200);
    const queued = sent.slice(before);
    expect(queued.map((e) => e.data.userId).sort()).toEqual([a, b].sort());
    expect(queued.every((e) => e.name === 'flittry/subscription.changed' && e.data.source === 'webhook')).toBe(true);
  });
});

describe('Plus notices (RevenueCat webhook)', () => {
  const hook = (event: unknown) =>
    postWebhook(new Request('http://test/api/webhooks/revenuecat', { method: 'POST', headers: { Authorization: 'Bearer hook-secret' }, body: JSON.stringify({ api_version: '1.0', event }) }));

  it('a billing problem tells the subscriber at once, in their language, once per event', async () => {
    const user = crypto.randomUUID();
    const before = sent.length;
    expect((await hook({ id: 'bill-1', type: 'BILLING_ISSUE', app_user_id: user })).status).toBe(200);
    const notice = sent.slice(before).find((e) => e.name === 'flittry/notification.requested');
    expect(notice).toMatchObject({ id: 'rc-billing-bill-1', data: { userId: user, url: '/settings' } });
    expect(Object.keys((notice!.data as { content: object }).content).sort()).toEqual(['ar', 'en', 'fr']);
  });

  it('a cancellation starts the "ends in 2 days" reminder (not when access already ended)', async () => {
    const user = crypto.randomUUID();
    const endsAt = Date.now() + 6 * 86_400_000;
    let before = sent.length;
    await hook({ id: 'cancel-1', type: 'CANCELLATION', app_user_id: user, expiration_at_ms: endsAt });
    expect(sent.slice(before).find((e) => e.name === 'flittry/plus.cancelled')).toMatchObject({ data: { userId: user, endsAt } });
    before = sent.length;
    await hook({ id: 'cancel-2', type: 'CANCELLATION', app_user_id: user, expiration_at_ms: Date.now() - 1000 });
    expect(sent.slice(before).some((e) => e.name === 'flittry/plus.cancelled')).toBe(false);
  });

  it('is sent 48 hours before the end, moved earlier to a friendly hour in the user’s time zone', () => {
    const endsAt = Date.UTC(2026, 10, 22, 15, 0);
    expect(plusEndingReminderAt(endsAt, 'UTC')).toBe(Date.UTC(2026, 10, 20, 15, 0));
    // 03:00 in Tokyo → 19:00 the evening before (Tokyo is UTC+9).
    expect(plusEndingReminderAt(Date.UTC(2026, 10, 21, 18, 0), 'Asia/Tokyo')).toBe(Date.UTC(2026, 10, 19, 10, 0));
    for (let h = 0; h < 24; h++) {
      const end = Date.UTC(2026, 10, 22, h, 30);
      expect(end - plusEndingReminderAt(end, 'Europe/Paris')).toBeGreaterThanOrEqual(48 * 3_600_000);
    }
  });

  it('only if Plus is still set to end (renewal turned back on: nothing)', async () => {
    const state = { active: true, expiresAt: Date.now() + 86_400_000, productId: 'flittry_plus_yearly', status: 'active' };
    expect(await plusStillEnding('u', async () => ({ ...state, willRenew: false }))).toBe(true);
    expect(await plusStillEnding('u', async () => ({ ...state, willRenew: true }))).toBe(false);
    expect(await plusStillEnding('u', async () => ({ ...state, active: false, willRenew: false }))).toBe(false);
  });
});

describe('the local day', () => {
  it("resets at the user's midnight", () => {
    const now = new Date('2026-11-15T23:30:00Z');
    expect(localDay('UTC', now)).toBe('2026-11-15');
    expect(localDay('Asia/Tokyo', now)).toBe('2026-11-16');
    expect(localDay('America/New_York', now)).toBe('2026-11-15');
    expect(localDay('Not/AZone', now)).toBe('2026-11-15');
  });
});

// Rows go with the account, like everything else.
it('usage and subscription rows are deleted with the user', async () => {
  const { userId } = await newGuest();
  await givePlus(userId);
  await setUsage(userId, 2);
  await getDb().delete(users).where(eq(users.id, userId));
  expect(await getDb().select().from(subscriptions).where(eq(subscriptions.userId, userId))).toEqual([]);
  expect(await usage(userId)).toBe(0);
});

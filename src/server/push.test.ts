import { eq } from 'drizzle-orm';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { POST as createGuest } from '@/server/routes/guest';
import { DELETE as deleteToken, PUT as putToken } from '@/server/routes/push-token';

import { getDb } from './db';
import { removePushToken } from './actions';
import { checkReceipts, notifyUser, sendPush } from './push';
import { pushTokens, users } from './schema';

vi.mock('./db', () => import('./testDb'));
vi.mock('./inngest/client', () => import('./testInngest'));

const send = (method: string, token: string, body: unknown) =>
  new Request('http://test/api/push-token', { method, headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });

async function newGuest() {
  return (await (await createGuest(new Request('http://test/api/guest', { method: 'POST' }))).json()) as { token: string; userId: string };
}

let counter = 0;
const pushToken = () => `ExponentPushToken[test-${++counter}]`;
const tokensOf = (userId: string) => getDb().select().from(pushTokens).where(eq(pushTokens.userId, userId));

/** Fakes the Expo push service: `replies` are returned in order, as { status, json }. */
function fakeExpo(...replies: { status?: number; json?: unknown }[]) {
  const fetch = vi.fn(async () => {
    const reply = replies.shift() ?? { json: { data: [] } };
    return new Response(JSON.stringify(reply.json ?? {}), { status: reply.status ?? 200 });
  });
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

afterEach(() => vi.unstubAllGlobals());

describe('push token endpoints', () => {
  it('saves a token once, even when sent again', async () => {
    const { token, userId } = await newGuest();
    const device = pushToken();
    expect((await putToken(send('PUT', token, { token: device }))).status).toBe(202);
    expect((await putToken(send('PUT', token, { token: device }))).status).toBe(202);
    expect(await tokensOf(userId)).toHaveLength(1);
  });

  it('moves a token to whoever registers it last (same phone, new guest)', async () => {
    const first = await newGuest();
    const second = await newGuest();
    const device = pushToken();
    await putToken(send('PUT', first.token, { token: device }));
    await new Promise((resolve) => setTimeout(resolve, 5));
    await putToken(send('PUT', second.token, { token: device }));
    expect(await tokensOf(first.userId)).toHaveLength(0);
    expect(await tokensOf(second.userId)).toHaveLength(1);
  });

  it('removes a token, but only the caller’s own', async () => {
    const owner = await newGuest();
    const other = await newGuest();
    const device = pushToken();
    await putToken(send('PUT', owner.token, { token: device }));
    await new Promise((resolve) => setTimeout(resolve, 5));
    await deleteToken(send('DELETE', other.token, { token: device }));
    expect(await tokensOf(owner.userId)).toHaveLength(1);
    await deleteToken(send('DELETE', owner.token, { token: device }));
    expect(await tokensOf(owner.userId)).toHaveLength(0);
  });

  it('keeps a token registered again after a removal that runs late', async () => {
    const { token, userId } = await newGuest();
    const device = pushToken();
    const removedAt = Date.now() - 1;
    await putToken(send('PUT', token, { token: device }));
    expect(await removePushToken(userId, removedAt, device)).toEqual({ applied: false });
    expect(await tokensOf(userId)).toHaveLength(1);
  });

  it('rejects something that is not an Expo push token', async () => {
    const { token } = await newGuest();
    expect((await putToken(send('PUT', token, { token: 'abc' }))).status).toBe(400);
  });
});

describe('sending', () => {
  it('sends in batches of 100', async () => {
    const tokens = Array.from({ length: 150 }, pushToken);
    const fetch = fakeExpo(
      { json: { data: tokens.slice(0, 100).map((_, i) => ({ status: 'ok', id: `a${i}` })) } },
      { json: { data: tokens.slice(100).map((_, i) => ({ status: 'ok', id: `b${i}` })) } },
    );
    const sent = await sendPush(tokens.map((to) => ({ to, title: 't', body: 'b' })));
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(sent).toHaveLength(150);
  });

  it('retries when the push service is busy', async () => {
    const fetch = fakeExpo({ status: 503 }, { json: { data: [{ status: 'ok', id: 'x' }] } });
    const sent = await sendPush([{ to: pushToken(), title: 't', body: 'b' }]);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(sent[0].ticket.status).toBe('ok');
  });

  it('forgets a token whose app is gone', async () => {
    const { token, userId } = await newGuest();
    const device = pushToken();
    await putToken(send('PUT', token, { token: device }));
    fakeExpo({ json: { data: [{ status: 'error', message: 'gone', details: { error: 'DeviceNotRegistered' } }] } });
    await notifyUser(userId, { en: { title: 'Hi', body: 'There' } });
    expect(await tokensOf(userId)).toHaveLength(0);
  });

  it('also forgets it when the delivery receipt says so', async () => {
    const { token, userId } = await newGuest();
    const device = pushToken();
    await putToken(send('PUT', token, { token: device }));
    fakeExpo({ json: { data: { r1: { status: 'error', message: 'gone', details: { error: 'DeviceNotRegistered' } } } } });
    await checkReceipts([{ token: device, ticket: { status: 'ok', id: 'r1' } }]);
    expect(await tokensOf(userId)).toHaveLength(0);
  });

  it('writes in the user’s app language', async () => {
    const { token, userId } = await newGuest();
    await getDb().update(users).set({ appLanguage: 'fr' }).where(eq(users.id, userId));
    await putToken(send('PUT', token, { token: pushToken() }));
    const fetch = fakeExpo({ json: { data: [{ status: 'ok', id: 'x' }] } });
    await notifyUser(userId, { en: { title: 'Hello', body: 'en' }, fr: { title: 'Bonjour', body: 'fr' } });
    const sentBody = JSON.parse((fetch.mock.calls[0] as unknown as [string, { body: string }])[1].body);
    expect(sentBody[0]).toMatchObject({ title: 'Bonjour', sound: 'default' });
  });
});

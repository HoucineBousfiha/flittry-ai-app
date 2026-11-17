import { describe, expect, it, vi } from 'vitest';

import { POST as createGuest } from '@/server/routes/guest';
import { DELETE as deleteRoute, GET as listRoute, PATCH as readRoute } from '@/server/routes/notifications';

import { deleteNotifications, listNotifications, markNotificationsRead, saveNotification } from './actions';
import { sent } from './testInngest';

vi.mock('./db', () => import('./testDb'));
vi.mock('./inngest/client', () => import('./testInngest'));

const send = (method: string, token?: string, body?: unknown) =>
  new Request('http://test/api/notifications', {
    method,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: body === undefined ? undefined : JSON.stringify(body),
  });

const content = { en: { title: 'Hi', body: 'Hello' }, fr: { title: 'Salut', body: 'Bonjour' }, ar: { title: 'أهلا', body: 'مرحبا' } };

async function guestWithInbox(count: number, start = 1_000) {
  const { token, userId } = (await (await createGuest(new Request('http://test/api/guest', { method: 'POST' }))).json()) as { token: string; userId: string };
  const ids: string[] = [];
  for (let i = 0; i < count; i++) {
    const id = crypto.randomUUID();
    await saveNotification(userId, id, start + i * 1_000, content, '/settings');
    ids.push(id);
  }
  return { token, userId, ids };
}

const list = async (token: string) => (await (await listRoute(send('GET', token))).json()).notifications as { id: string; readAt: string | null; url: string | null }[];

describe('notifications inbox', () => {
  it('lists a user’s notifications, newest first, with every language', async () => {
    const { token, ids } = await guestWithInbox(3);
    const items = await list(token);
    expect(items.map((n) => n.id)).toEqual([...ids].reverse());
    expect(items[0]).toMatchObject({ readAt: null, url: '/settings', content });
  });

  it('saves a retried notification once', async () => {
    const { userId, ids } = await guestWithInbox(1);
    expect((await saveNotification(userId, ids[0], 1_000, content)).applied).toBe(false);
    expect(await listNotifications(userId)).toHaveLength(1);
  });

  it('rejects a missing token and a bad id', async () => {
    expect((await listRoute(send('GET'))).status).toBe(401);
    const { token } = await guestWithInbox(0);
    expect((await readRoute(send('PATCH', token, { id: 'nope' }))).status).toBe(400);
  });

  it('marks one notification read through the read-notifications function', async () => {
    const { token, userId, ids } = await guestWithInbox(2);
    const response = await readRoute(send('PATCH', token, { id: ids[0] }));
    expect(response.status).toBe(202);
    expect(sent[sent.length - 1]).toMatchObject({ name: 'flittry/notifications.read', data: { userId, id: ids[0] } });
    const items = await list(token);
    expect(items.find((n) => n.id === ids[0])?.readAt).not.toBeNull();
    expect(items.find((n) => n.id === ids[1])?.readAt).toBeNull();
  });

  it('marks all read, but not one that arrived after the tap', async () => {
    const { userId, ids } = await guestWithInbox(3);
    await markNotificationsRead(userId, 2_500);
    const items = await listNotifications(userId);
    expect(items.filter((n) => n.readAt).map((n) => n.id).sort()).toEqual([ids[0], ids[1]].sort());
  });

  it('deletes one, then all (only those sent before the tap)', async () => {
    const { token, userId, ids } = await guestWithInbox(3);
    expect((await deleteRoute(send('DELETE', token, { id: ids[1] }))).status).toBe(202);
    expect((await list(token)).map((n) => n.id)).toEqual([ids[2], ids[0]]);
    await deleteNotifications(userId, 2_000);
    expect((await list(token)).map((n) => n.id)).toEqual([ids[2]]);
    await deleteRoute(send('DELETE', token, {}));
    expect(await list(token)).toEqual([]);
  });

  it('never touches another user’s notifications', async () => {
    const a = await guestWithInbox(1);
    const b = await guestWithInbox(1);
    await readRoute(send('PATCH', b.token, { id: a.ids[0] }));
    await deleteRoute(send('DELETE', b.token, { id: a.ids[0] }));
    expect(await list(a.token)).toEqual([expect.objectContaining({ id: a.ids[0], readAt: null })]);
  });
});

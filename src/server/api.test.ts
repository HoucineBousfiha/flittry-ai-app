import { eq } from 'drizzle-orm';
import { describe, expect, it, vi } from 'vitest';

import { POST as createGuest } from '@/app/api/guest+api';
import { PUT as putOnboarding } from '@/app/api/onboarding+api';
import { GET as getProfile, PATCH as patchProfile } from '@/app/api/profile+api';

import { saveOnboarding, updateProfile } from './actions';
import { getDb } from './db';
import { onboardingAnswers, users } from './schema';
import { inngest, sent } from './testInngest';

vi.mock('./db', () => import('./testDb'));
vi.mock('./inngest/client', () => import('./testInngest'));

const send = (method: string, path: string, token?: string, body?: unknown) =>
  new Request(`http://test${path}`, {
    method,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: body === undefined ? undefined : JSON.stringify(body),
  });

async function newGuest() {
  const response = await createGuest(send('POST', '/api/guest'));
  expect(response.status).toBe(201);
  return (await response.json()) as { token: string; userId: string };
}

const userRow = async (id: string) => (await getDb().select().from(users).where(eq(users.id, id)))[0];
const patch = (token: string, body: unknown) => patchProfile(send('PATCH', '/api/profile', token, body));
const lastEvent = () => sent[sent.length - 1];

const onboarding = {
  profile: {
    name: 'Sara',
    gender: 'woman',
    isAdult: true,
    appLanguage: 'fr',
    writingLanguages: ['fr', 'ar'],
    defaultMood: 'sassy',
    persona: 'mysterious_ghost',
    textingStyle: { laugh: 'lol', emojis: true, length: 'short', vibe: 'chaotic' },
    timeZone: 'Africa/Casablanca',
  },
  answers: { chats: ['crush', 'friends'], hardest: ['flirt'], tricky: 'ghost', overthinking: null },
} as const;

describe('guest accounts', () => {
  it('stores only the hash of the token, and records the run', async () => {
    const { token, userId } = await newGuest();
    expect((await userRow(userId)).tokenHash).not.toContain(token);
    expect(lastEvent()).toMatchObject({ name: 'flittry/guest.created', data: { userId } });
  });

  it('gives each guest a different token', async () => {
    expect((await newGuest()).token).not.toBe((await newGuest()).token);
  });

  it('still creates the guest if Inngest is down', async () => {
    inngest.send.mockRejectedValueOnce(new Error('down'));
    expect((await createGuest(send('POST', '/api/guest'))).status).toBe(201);
  });
});

describe('token auth', () => {
  it('rejects a missing token', async () => {
    const response = await getProfile(send('GET', '/api/profile'));
    expect(response.status).toBe(401);
    expect((await response.json()).error.code).toBe('unauthorized');
  });

  it('rejects an unknown token', async () => {
    expect((await getProfile(send('GET', '/api/profile', 'flt_nope'))).status).toBe(401);
  });

  it('returns the profile for a valid token, without the hash', async () => {
    const { token, userId } = await newGuest();
    const body = await (await getProfile(send('GET', '/api/profile', token))).json();
    expect(body.id).toBe(userId);
    expect(body).not.toHaveProperty('tokenHash');
  });
});

describe('profile updates (update-profile function)', () => {
  it('queues a valid change and the run saves it', async () => {
    const { token, userId } = await newGuest();
    const response = await patch(token, { name: ' Sara ', appLanguage: 'ar', writingLanguages: ['ar', 'fr'], timeZone: 'Europe/Paris' });
    expect(response.status).toBe(202);
    expect(lastEvent()).toMatchObject({ name: 'flittry/profile.updated', data: { userId, patch: { name: 'Sara' } } });
    expect(await userRow(userId)).toMatchObject({ name: 'Sara', appLanguage: 'ar', writingLanguages: ['ar', 'fr'] });
  });

  it.each([
    ['more than 3 writing languages', { writingLanguages: ['en', 'fr', 'ar', 'es'] }],
    ['a repeated writing language', { writingLanguages: ['en', 'en'] }],
    ['an unknown writing language', { writingLanguages: ['xx'] }],
    ['an unsupported app language', { appLanguage: 'es' }],
    ['an unknown mood', { defaultMood: 'grumpy' }],
    ['an invalid time zone', { timeZone: 'Mars/Base' }],
    ['an unknown field', { tokenHash: 'x' }],
    ['an empty update', {}],
  ])('rejects %s before queueing anything', async (_case, body) => {
    const { token } = await newGuest();
    const before = sent.length;
    const response = await patch(token, body);
    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe('invalid_request');
    expect(sent.length).toBe(before);
  });

  it('rejects a body that is not JSON', async () => {
    const { token } = await newGuest();
    const response = await patchProfile(new Request('http://test/api/profile', { method: 'PATCH', headers: { Authorization: `Bearer ${token}` }, body: '{' }));
    expect((await response.json()).error.code).toBe('invalid_json');
  });

  it('answers 503 when Inngest is down, so the app retries', async () => {
    const { token } = await newGuest();
    inngest.send.mockRejectedValueOnce(new Error('down'));
    const response = await patch(token, { name: 'Sara' });
    expect(response.status).toBe(503);
    expect((await response.json()).error.code).toBe('queue_unavailable');
  });

  it('never lets an older run undo a newer change', async () => {
    const { userId } = await newGuest();
    await updateProfile(userId, Date.now() + 2000, { name: 'Newer' });
    expect(await updateProfile(userId, Date.now() + 1000, { name: 'Older' })).toEqual({ applied: false });
    expect((await userRow(userId)).name).toBe('Newer');
  });
});

describe('18+ gate', () => {
  it('keeps Sassy and higher spice from under-18s', async () => {
    const { token } = await newGuest();
    expect((await patch(token, { defaultMood: 'sassy' })).status).toBe(403);
    expect((await patch(token, { spiceLevel: 'bold' })).status).toBe(403);
  });

  it('allows Sassy once 18+ is confirmed, and blocks removing 18+ while it is set', async () => {
    const { token } = await newGuest();
    expect((await patch(token, { isAdult: true, defaultMood: 'sassy' })).status).toBe(202);
    expect((await patch(token, { isAdult: false })).status).toBe(403);
  });

  it('is checked again inside the run', async () => {
    const { userId } = await newGuest();
    await expect(updateProfile(userId, Date.now() + 5000, { defaultMood: 'sassy' })).rejects.toThrow();
  });
});

describe('onboarding (save-onboarding function)', () => {
  const put = (token: string, body: unknown) => putOnboarding(send('PUT', '/api/onboarding', token, body));

  it('saves the profile and the answers, and can be repeated', async () => {
    const { token, userId } = await newGuest();
    expect((await put(token, onboarding)).status).toBe(202);
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect((await put(token, { ...onboarding, answers: { ...onboarding.answers, chats: ['work'] } })).status).toBe(202);
    expect(await userRow(userId)).toMatchObject({ name: 'Sara', defaultMood: 'sassy', persona: 'mysterious_ghost' });
    const rows = await getDb().select().from(onboardingAnswers).where(eq(onboardingAnswers.userId, userId));
    expect(rows).toHaveLength(1);
    expect(rows[0].chats).toEqual(['work']);
  });

  it('keeps the newest answers when runs arrive out of order', async () => {
    const { userId } = await newGuest();
    const newer = { profile: onboarding.profile, answers: { ...onboarding.answers, chats: ['work' as const] } };
    await saveOnboarding(userId, Date.now() + 2000, newer as never);
    await saveOnboarding(userId, Date.now() + 1000, onboarding as never);
    const [row] = await getDb().select().from(onboardingAnswers).where(eq(onboardingAnswers.userId, userId));
    expect(row.chats).toEqual(['work']);
  });

  it('saves the spice level', async () => {
    const { token, userId } = await newGuest();
    await put(token, { ...onboarding, profile: { ...onboarding.profile, spiceLevel: 'bold' } });
    expect((await userRow(userId)).spiceLevel).toBe('bold');
  });

  it('refuses Sassy without 18+', async () => {
    const { token } = await newGuest();
    expect((await put(token, { ...onboarding, profile: { ...onboarding.profile, isAdult: false } })).status).toBe(403);
  });

  it('refuses incomplete answers', async () => {
    const { token } = await newGuest();
    expect((await put(token, { profile: onboarding.profile, answers: { chats: [] } })).status).toBe(400);
  });
});

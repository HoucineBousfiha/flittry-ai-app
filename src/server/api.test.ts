import { eq } from 'drizzle-orm';
import { describe, expect, it, vi } from 'vitest';

import { POST as createGuest } from '@/server/routes/guest';
import { PUT as putOnboarding } from '@/server/routes/onboarding';
import { GET as getProfile, PATCH as patchProfile } from '@/server/routes/profile';

import { AI_CONSENT_VERSION } from '@/lib/aiDisclosure';

import { saveOnboarding, updateProfile } from './actions';
import { ApiError } from './http';
import { assertAiConsent } from './profile';
import { getDb } from './db';
import { GUESTS_PER_ADDRESS_PER_DAY } from './guestLimit';
import { guestCreations, onboardingAnswers, users } from './schema';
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

  it('allows 10 new guests a day per network address, then 429 too_many_guests', async () => {
    const from = (ip: string) => createGuest(new Request('http://test/api/guest', { method: 'POST', headers: { 'X-Forwarded-For': `${ip}, 10.0.0.1` } }));
    for (let i = 0; i < GUESTS_PER_ADDRESS_PER_DAY; i++) expect((await from('203.0.113.7')).status).toBe(201);
    const refused = await from('203.0.113.7');
    expect(refused.status).toBe(429);
    expect((await refused.json()).error.code).toBe('too_many_guests');
    // Another network is not affected, and only a hash of the address is kept.
    expect((await from('198.51.100.4')).status).toBe(201);
    const rows = await getDb().select().from(guestCreations);
    expect(rows.every((r) => r.ipHash.length === 64 && !r.ipHash.includes('203.0.113.7'))).toBe(true);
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

describe('AI consent (App Store 5.1.1(i))', () => {
  const put = (token: string, body: unknown) => putOnboarding(send('PUT', '/api/onboarding', token, body));
  const agreed = (at: number) => ({ given: true, version: AI_CONSENT_VERSION, at });

  it('is saved with the onboarding and returned with the profile', async () => {
    const { token, userId } = await newGuest();
    const consent = agreed(Date.now());
    expect((await put(token, { ...onboarding, profile: { ...onboarding.profile, aiConsent: consent } })).status).toBe(202);
    expect((await userRow(userId)).aiConsent).toEqual(consent);
    expect(await (await getProfile(send('GET', '/api/profile', token))).json()).toMatchObject({ aiConsent: consent });
  });

  it('can be withdrawn from Settings', async () => {
    const { token, userId } = await newGuest();
    await patch(token, { aiConsent: agreed(1000) });
    await patch(token, { aiConsent: { given: false, version: AI_CONSENT_VERSION, at: 2000 } });
    expect((await userRow(userId)).aiConsent?.given).toBe(false);
  });

  it('is never erased by a phone that was not asked, nor undone by an older decision', async () => {
    const { userId } = await newGuest();
    await updateProfile(userId, Date.now(), { aiConsent: agreed(5000) });
    await updateProfile(userId, Date.now() + 10, { aiConsent: null });
    await updateProfile(userId, Date.now() + 20, { aiConsent: { given: false, version: AI_CONSENT_VERSION, at: 4000 } });
    expect((await userRow(userId)).aiConsent).toEqual(agreed(5000));
  });

  it('refuses a malformed decision', async () => {
    const { token } = await newGuest();
    expect((await patch(token, { aiConsent: { given: 'yes', version: 1, at: 1 } })).status).toBe(400);
  });

  it('blocks AI requests without consent to the current disclosure', () => {
    expect(() => assertAiConsent({ aiConsent: null })).toThrow(ApiError);
    expect(() => assertAiConsent({ aiConsent: { given: false, version: AI_CONSENT_VERSION, at: 1 } })).toThrow(ApiError);
    expect(() => assertAiConsent({ aiConsent: { given: true, version: AI_CONSENT_VERSION - 1, at: 1 } })).toThrow(ApiError);
    expect(() => assertAiConsent({ aiConsent: agreed(1) })).not.toThrow();
  });
});

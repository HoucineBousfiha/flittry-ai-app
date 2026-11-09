import { eq } from 'drizzle-orm';
import { describe, expect, it, vi } from 'vitest';

import { PUT as putOnboarding } from '@/app/api/onboarding+api';
import { POST as createGuest } from '@/app/api/guest+api';
import { GET as getProfile, PATCH as patchProfile } from '@/app/api/profile+api';

import { getDb } from './db';
import { onboardingAnswers, users } from './schema';

// An in-memory Postgres with the real migrations: dev and prod share one Neon database, so tests never touch it.
vi.mock('./db', async () => {
  const { PGlite } = await import('@electric-sql/pglite');
  const { drizzle } = await import('drizzle-orm/pglite');
  const { migrate } = await import('drizzle-orm/pglite/migrator');
  const schema = await import('./schema');
  const db = drizzle(new PGlite(), { schema });
  await migrate(db, { migrationsFolder: 'drizzle' });
  return { getDb: () => db };
});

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

const patch = (token: string, body: unknown) => patchProfile(send('PATCH', '/api/profile', token, body));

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
};

describe('guest accounts', () => {
  it('stores only the hash of the token', async () => {
    const { token, userId } = await newGuest();
    const [row] = await getDb().select().from(users).where(eq(users.id, userId));
    expect(row.tokenHash).not.toContain(token);
  });

  it('gives each guest a different token', async () => {
    expect((await newGuest()).token).not.toBe((await newGuest()).token);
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

describe('profile validation', () => {
  it('saves valid fields', async () => {
    const { token } = await newGuest();
    const response = await patch(token, { name: ' Sara ', appLanguage: 'ar', writingLanguages: ['ar', 'fr'], timeZone: 'Europe/Paris' });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ name: 'Sara', appLanguage: 'ar', writingLanguages: ['ar', 'fr'] });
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
  ])('rejects %s', async (_case, body) => {
    const { token } = await newGuest();
    const response = await patch(token, body);
    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe('invalid_request');
  });

  it('rejects a body that is not JSON', async () => {
    const { token } = await newGuest();
    const response = await patchProfile(new Request('http://test/api/profile', { method: 'PATCH', headers: { Authorization: `Bearer ${token}` }, body: '{' }));
    expect((await response.json()).error.code).toBe('invalid_json');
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
    expect((await patch(token, { isAdult: true, defaultMood: 'sassy' })).status).toBe(200);
    expect((await patch(token, { isAdult: false })).status).toBe(403);
  });
});

describe('onboarding', () => {
  const put = (token: string, body: unknown) => putOnboarding(send('PUT', '/api/onboarding', token, body));

  it('saves the profile and the answers, and can be repeated', async () => {
    const { token, userId } = await newGuest();
    expect((await put(token, onboarding)).status).toBe(200);
    const second = { ...onboarding, answers: { ...onboarding.answers, chats: ['work'] } };
    const response = await put(token, second);
    expect(await response.json()).toMatchObject({ name: 'Sara', defaultMood: 'sassy', persona: 'mysterious_ghost' });
    const rows = await getDb().select().from(onboardingAnswers).where(eq(onboardingAnswers.userId, userId));
    expect(rows).toHaveLength(1);
    expect(rows[0].chats).toEqual(['work']);
  });

  it('saves the spice level', async () => {
    const { token } = await newGuest();
    const response = await put(token, { ...onboarding, profile: { ...onboarding.profile, spiceLevel: 'bold' } });
    expect(await response.json()).toMatchObject({ spiceLevel: 'bold' });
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

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { POST as createGuest } from '@/server/routes/guest';
import { POST as postGlowUp } from '@/server/routes/onboarding/glow-up';
import { POST as postRecap } from '@/server/routes/onboarding/recap';
import { PATCH as patchProfile } from '@/server/routes/profile';

import { AI_CONSENT_VERSION } from '@/lib/aiDisclosure';

import { ApiError } from './http';
import { checkGlowUp, checkRecap, recapPromptInput, type Recap, type RecapInput } from './onboardingAi';
import { sent } from './testInngest';

vi.mock('./db', () => import('./testDb'));
vi.mock('./inngest/client', () => import('./testInngest'));

const ai = vi.hoisted(() => ({
  parse: vi.fn(),
  moderate: vi.fn(async (_body: { input: string[] }) => ({ results: [{ flagged: false }] })),
}));
vi.mock('./openai', () => ({
  AI_MODEL: 'gpt-6-luna',
  AI_REASONING: { effort: 'none' },
  MODERATION_MODEL: 'omni-moderation-latest',
  getOpenAI: () => ({ responses: { parse: ai.parse }, moderations: { create: ai.moderate } }),
}));

const send = (method: string, path: string, token?: string, body?: unknown) =>
  new Request(`http://test${path}`, {
    method,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: body === undefined ? undefined : JSON.stringify(body),
  });

async function newGuest() {
  return (await (await createGuest(send('POST', '/api/guest'))).json()) as { token: string; userId: string };
}

const agreed = (at = Date.now()) => ({ given: true, version: AI_CONSENT_VERSION, at });

const recap: Recap = {
  headline: '{name}, you’re **all heart** with a **chaotic streak** 💜',
  personaTitle: 'The 2 AM Overthinker',
  lines: { chats: 'In your chats: crush & besties', hardest: 'Hardest part: flirting', tricky: 'You overthink every reply', style: 'Short, emoji-heavy & chaotic' },
  taglines: { sweet: 'Soft heart, fast thumbs.', playful: 'Chaos with a smile.', sassy: 'Quick wit, zero chill.', chill: 'Cool, even on read.', confident: 'Says it like it is.' },
};

const answers: Omit<RecapInput, 'aiConsent'> = {
  appLanguage: 'fr',
  gender: 'woman',
  isAdult: true,
  writingLanguages: ['fr', 'ar'],
  hasName: true,
  chats: ['crush', 'friends'],
  hardest: ['flirt'],
  tricky: 'overthink',
  overthinking: 3,
  textingStyle: { laugh: 'lol', emojis: true, length: 'short', vibe: 'chaotic' },
};

const lastEvent = () => sent[sent.length - 1];

beforeEach(() => {
  ai.parse.mockReset();
  ai.moderate.mockClear();
});

describe('checks on what the AI wrote', () => {
  it('accepts a good recap', () => {
    expect(checkRecap(recap, true)).toBe(recap);
  });

  it('refuses {name} when the user gave no name', () => {
    expect(() => checkRecap(recap, false)).toThrow(ApiError);
  });

  it('refuses unbalanced bold, and lines that are too long', () => {
    expect(() => checkRecap({ ...recap, headline: 'you’re **all heart 💜' }, true)).toThrow(ApiError);
    expect(() => checkRecap({ ...recap, lines: { ...recap.lines, chats: 'x'.repeat(60) } }, true)).toThrow(ApiError);
  });

  it('refuses the same tagline on two cards, and a persona title that is too long', () => {
    expect(() => checkRecap({ ...recap, taglines: { ...recap.taglines, chill: recap.taglines.sweet } }, true)).toThrow(ApiError);
    expect(() => checkRecap({ ...recap, personaTitle: 'The Very Very Long Overthinking Romantic' }, true)).toThrow(ApiError);
  });

  it('refuses a glow-up with the wrong number of rewrites', () => {
    expect(() => checkGlowUp({ rewrites: [recap.taglines] }, 2)).toThrow(ApiError);
  });

  it('sends the answers in words, never a name', () => {
    const input = JSON.parse(recapPromptInput({ ...answers, aiConsent: null }));
    expect(input).not.toHaveProperty('name');
    expect(input.language).toBe('French');
    expect(input.hardest).toEqual(['flirting']);
  });
});

describe('POST /api/onboarding/recap', () => {
  it('at most 10 a day per user and per iPhone, then 429 without asking the AI', async () => {
    const { token } = await newGuest();
    const iphone = crypto.randomUUID();
    const call = (t: string, device: string) =>
      postRecap(new Request('http://test/api/onboarding/recap', { method: 'POST', headers: { Authorization: `Bearer ${t}`, 'X-Flittry-Device': device }, body: JSON.stringify({ ...answers, aiConsent: agreed() }) }));
    ai.parse.mockResolvedValue({ output_parsed: recap });
    for (let i = 0; i < 10; i++) expect((await call(token, iphone)).status).toBe(200);
    ai.parse.mockClear();
    const refused = await call(token, iphone);
    expect(refused.status).toBe(429);
    expect((await refused.json()).error.code).toBe('too_many_requests');
    expect(ai.parse).not.toHaveBeenCalled();
    // A new guest on the same iPhone is refused too; another iPhone with a new guest is fine.
    expect((await call((await newGuest()).token, iphone)).status).toBe(429);
    expect((await call((await newGuest()).token, crypto.randomUUID())).status).toBe(200);
  });

  it('sends nothing to the AI without consent', async () => {
    const { token } = await newGuest();
    const response = await postRecap(send('POST', '/api/onboarding/recap', token, { ...answers, aiConsent: null }));
    expect(response.status).toBe(403);
    expect((await response.json()).error.code).toBe('ai_consent_required');
    expect(ai.parse).not.toHaveBeenCalled();
  });

  it('a newer "no" saved on the account wins over an older "yes" from the phone', async () => {
    const { token } = await newGuest();
    await patchProfile(send('PATCH', '/api/profile', token, { aiConsent: { given: false, version: AI_CONSENT_VERSION, at: Date.now() } }));
    const response = await postRecap(send('POST', '/api/onboarding/recap', token, { ...answers, aiConsent: agreed(Date.now() - 60_000) }));
    expect(response.status).toBe(403);
    expect(ai.parse).not.toHaveBeenCalled();
  });

  it('returns the recap, checked by moderation, and records the run without any text', async () => {
    const { token, userId } = await newGuest();
    ai.parse.mockResolvedValue({ output_parsed: recap });
    const response = await postRecap(send('POST', '/api/onboarding/recap', token, { ...answers, aiConsent: agreed() }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(recap);

    const request = ai.parse.mock.calls[0][0];
    expect(request).toMatchObject({ model: 'gpt-6-luna', reasoning: { effort: 'none' }, store: false });
    expect(ai.moderate.mock.calls[0][0].input).toContain(recap.lines.chats);

    expect(lastEvent()).toMatchObject({ name: 'flittry/onboarding-ai.written', data: { userId, kind: 'recap', outcome: 'written' } });
    expect(JSON.stringify(lastEvent().data)).not.toContain('heart');
  });

  it('answers 502 when moderation flags the text, and records it', async () => {
    const { token } = await newGuest();
    ai.parse.mockResolvedValue({ output_parsed: recap });
    ai.moderate.mockResolvedValueOnce({ results: [{ flagged: true }] });
    const response = await postRecap(send('POST', '/api/onboarding/recap', token, { ...answers, aiConsent: agreed() }));
    expect(response.status).toBe(502);
    expect(lastEvent().data).toMatchObject({ kind: 'recap', outcome: 'ai_unusable' });
  });

  it('answers 502 when the AI does not answer', async () => {
    const { token } = await newGuest();
    ai.parse.mockRejectedValue(new Error('timeout'));
    const response = await postRecap(send('POST', '/api/onboarding/recap', token, { ...answers, aiConsent: agreed() }));
    expect(response.status).toBe(502);
    expect((await response.json()).error.code).toBe('ai_unavailable');
  });
});

describe('POST /api/onboarding/glow-up', () => {
  it('returns one set of mood rewrites per text', async () => {
    const { token } = await newGuest();
    const rewrites = [recap.taglines, recap.taglines];
    ai.parse.mockResolvedValue({ output_parsed: { rewrites } });
    const body = { appLanguage: 'en', gender: null, isAdult: false, writingLanguages: ['en'], texts: ['ok see you tomorrow', 'sorry I was busy'], aiConsent: agreed() };
    const response = await postGlowUp(send('POST', '/api/onboarding/glow-up', token, body));
    expect(response.status).toBe(200);
    expect((await response.json()).rewrites).toHaveLength(2);
    expect(lastEvent().data).toMatchObject({ kind: 'glow-up', outcome: 'written' });
  });
});

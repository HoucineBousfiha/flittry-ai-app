import { beforeEach, describe, expect, it, vi } from 'vitest';

import { POST as createGuest } from '@/server/routes/guest';
import { POST as postTranslate } from '@/server/routes/translate';

import { AI_CONSENT_VERSION } from '@/lib/aiDisclosure';

import { ApiError } from './http';
import { sent } from './testInngest';
import { givePlus } from './testPlus';
import { checkTranslation, translatePromptInput } from './translate';

vi.mock('./db', () => import('./testDb'));
vi.mock('./inngest/client', () => import('./testInngest'));

const ai = vi.hoisted(() => ({ parse: vi.fn() }));
vi.mock('./openai', () => ({
  AI_MODEL: 'gpt-6-luna',
  AI_REASONING: { effort: 'none' },
  getOpenAI: () => ({ responses: { parse: ai.parse } }),
}));

const send = (token: string | undefined, body: unknown) =>
  new Request('http://test/api/translate', {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: JSON.stringify(body),
  });

/** A guest with Flittry Plus (Translate is a Plus feature; the free plan is tested in plan.test.ts). */
async function newGuest() {
  const response = await createGuest(new Request('http://test/api/guest', { method: 'POST' }));
  const guest = (await response.json()) as { token: string; userId: string };
  await givePlus(guest.userId);
  return guest;
}

const agreed = () => ({ given: true, version: AI_CONSENT_VERSION, at: Date.now() });
const body = (over: object = {}) => ({ aiConsent: agreed(), text: 'wesh t’es où ?', to: 'en', ...over });
const lastEvent = () => sent[sent.length - 1];

beforeEach(() => {
  ai.parse.mockReset();
});

describe('checks on the translation', () => {
  it('trims it and keeps a clean language code', () => {
    expect(checkTranslation({ from: ' FR ', translation: ' hey, where are you? ' }, 'wesh t’es où ?')).toEqual({ from: 'fr', translation: 'hey, where are you?' });
    expect(checkTranslation({ from: 'French', translation: 'hi' }, 'salut').from).toBe('und');
  });

  it('refuses an empty translation, or one far longer than the message (it answered instead)', () => {
    expect(() => checkTranslation({ from: 'fr', translation: '  ' }, 'salut')).toThrow(ApiError);
    expect(() => checkTranslation({ from: 'fr', translation: 'x'.repeat(400) }, 'salut')).toThrow(ApiError);
  });

  it('sends the text, the target, the gender, and the source only when the user picked it', () => {
    const input = JSON.parse(translatePromptInput({ aiConsent: null, text: 'are you ready?', to: 'fr', gender: 'woman' }));
    expect(input).toMatchObject({ targetLanguage: 'French', gender: 'woman', text: 'are you ready?' });
    expect(input).not.toHaveProperty('from');
    expect(JSON.parse(translatePromptInput({ aiConsent: null, text: 'hi', to: 'ar', from: 'en' })).from).toBe('en');
  });
});

describe('POST /api/translate', () => {
  it('sends nothing to the AI without consent', async () => {
    const { token } = await newGuest();
    const response = await postTranslate(send(token, body({ aiConsent: null })));
    expect(response.status).toBe(403);
    expect(ai.parse).not.toHaveBeenCalled();
  });

  it('needs a token', async () => {
    expect((await postTranslate(send(undefined, body()))).status).toBe(401);
  });

  it('returns the translation and the detected language, and records the run without any text', async () => {
    const { token, userId } = await newGuest();
    ai.parse.mockResolvedValue({ output_parsed: { from: 'fr', translation: 'hey, where are you?' } });
    const response = await postTranslate(send(token, body()));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ from: 'fr', translation: 'hey, where are you?' });
    expect(ai.parse.mock.calls[0][0]).toMatchObject({ model: 'gpt-6-luna', store: false });
    expect(lastEvent()).toMatchObject({ name: 'flittry/translation.written', data: { userId, from: 'fr', to: 'en', outcome: 'written' } });
    expect(JSON.stringify(lastEvent().data)).not.toContain('where');
  });

  it('keeps the language the user picked', async () => {
    const { token } = await newGuest();
    ai.parse.mockResolvedValue({ output_parsed: { from: 'es', translation: 'hey' } });
    const response = await postTranslate(send(token, body({ from: 'fr' })));
    expect((await response.json()).from).toBe('fr');
  });

  it('answers 502 when the AI does not answer', async () => {
    const { token } = await newGuest();
    ai.parse.mockRejectedValue(new Error('timeout'));
    const response = await postTranslate(send(token, body()));
    expect(response.status).toBe(502);
    expect(lastEvent().data).toMatchObject({ outcome: 'ai_unavailable' });
  });

  it('refuses an empty text, a huge one, and a language Flittry does not list (any listed one is fine)', async () => {
    const { token } = await newGuest();
    expect((await postTranslate(send(token, body({ text: ' ' })))).status).toBe(400);
    expect((await postTranslate(send(token, body({ text: 'x'.repeat(2001) })))).status).toBe(400);
    expect((await postTranslate(send(token, body({ to: 'xx' })))).status).toBe(400);
    expect((await postTranslate(send(token, body({ to: 'es' })))).status).not.toBe(400);
  });
});

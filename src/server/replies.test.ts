import { beforeEach, describe, expect, it, vi } from 'vitest';

import { POST as createGuest } from '@/app/api/guest+api';
import { PATCH as patchProfile } from '@/app/api/profile+api';
import { POST as postReplies } from '@/app/api/replies+api';

import { AI_CONSENT_VERSION } from '@/lib/aiDisclosure';

import { ApiError } from './http';
import { checkReplies, isBlocked, repliesPromptInput, type ReplyProfile } from './replies';
import { sent } from './testInngest';

vi.mock('./db', () => import('./testDb'));
vi.mock('./inngest/client', () => import('./testInngest'));

const ai = vi.hoisted(() => ({
  parse: vi.fn(),
  moderate: vi.fn(async (_body: { input: string[] }) => ({ results: [{ flagged: false }] })),
}));
vi.mock('./openai', () => ({
  AI_MODEL: 'gpt-6-luna',
  REPLIES_MODEL: 'gpt-6.1-terra',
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
const R = { from: 'crush', theirGender: 'unknown' as const, genderClue: 'none', moment: 'testing', subtext: 'wants reassurance', goal: 'flirt back' };
const answer = (replies: string[], meanings: string[] = []) => ({ output_parsed: { read: R, language: 'casual English', replies, meanings } });
const good = ['took you long enough to ask 😏', 'you tell me, you’re the one asking 💅', 'more than friends, less than boring 😌'];

const profile: ReplyProfile = {
  gender: 'woman',
  isAdult: true,
  writingLanguages: ['fr', 'ar'],
  textingStyle: { laugh: 'lol', emojis: true, length: 'short', vibe: 'chaotic' },
  spiceLevel: 'bold',
  appLanguage: 'fr',
};

const lastEvent = () => sent[sent.length - 1];

beforeEach(() => {
  ai.parse.mockReset();
  ai.moderate.mockClear();
});

describe('checks on the replies', () => {
  it('accepts three different replies, without the quotes the model sometimes adds', () => {
    expect(checkReplies({ read: R, language: '', meanings: [], replies: ['"hey you"', ...good.slice(1)] }, 'hi').replies[0]).toBe('hey you');
  });

  it('refuses the wrong count, the same reply twice, and a reply that is too long', () => {
    expect(() => checkReplies({ read: R, language: '', meanings: [], replies: good.slice(0, 2) }, 'hi')).toThrow(ApiError);
    expect(() => checkReplies({ read: R, language: '', meanings: [], replies: [good[0], good[0].toUpperCase(), good[2]] }, 'hi')).toThrow(ApiError);
    expect(() => checkReplies({ read: R, language: '', meanings: [], replies: [...good.slice(0, 2), 'x'.repeat(300)] }, 'hi')).toThrow(ApiError);
  });

  it('refuses a placeholder the user would have to fill in', () => {
    expect(() => checkReplies({ read: R, language: '', meanings: [], replies: ['that was [place] 😌', ...good.slice(1)] }, 'where was that?')).toThrow(ApiError);
  });

  it('refuses Arabic letters in replies to a message in Latin letters (Arabizi)', () => {
    const replies = ['mzyan, w nta? 😏', 'ana mzyan بزاف', 'labas 3lik'];
    expect(() => checkReplies({ read: R, language: '', meanings: [], replies }, 'wach nta mzyan?')).toThrow(ApiError);
    expect(checkReplies({ read: R, language: '', meanings: [], replies: ['مزيان', 'لاباس', 'بخير'] }, 'واش نتا مزيان؟').replies).toHaveLength(3);
  });

  it('lets adults have swearing and dirty-minded Sassy, but blocks threats, hate and anything with minors', () => {
    const flirty = { flagged: true, categories: { sexual: true }, category_scores: { sexual: 0.95 } };
    expect(isBlocked(flirty, true)).toBe(false);
    expect(isBlocked(flirty, false)).toBe(true);
    expect(isBlocked({ flagged: true, categories: { harassment: true } }, true)).toBe(false);
    expect(isBlocked({ flagged: true, categories: { harassment: true, 'harassment/threatening': true } }, true)).toBe(true);
    expect(isBlocked({ flagged: true, categories: { sexual: true, 'sexual/minors': true } }, true)).toBe(true);
    expect(isBlocked({ flagged: true, categories: { hate: true } }, true)).toBe(true);
    expect(isBlocked({ flagged: false, categories: {} }, false)).toBe(false);
  });
});

describe('what the model is sent', () => {
  it('sends the message, mood and style, never a name or id; the spice only for adult Sassy', () => {
    const input = JSON.parse(repliesPromptInput({ aiConsent: null, mood: 'sassy', message: 'so… what are we? 👀' }, profile));
    expect(input).toMatchObject({ mood: 'sassy', spice: 'bold', message: 'so… what are we? 👀', writingLanguages: ['French', 'Arabic'], appLanguage: 'French' });
    expect(input.textingStyle).toEqual({ laughsWith: 'lol', emojis: 'uses emojis', length: 'short texts', vibe: 'chaotic' });
    expect(Object.keys(input)).not.toEqual(expect.arrayContaining(['name', 'userId', 'email']));
    expect(JSON.parse(repliesPromptInput({ aiConsent: null, mood: 'sweet', message: 'hi' }, profile))).not.toHaveProperty('spice');
  });

  it('uses the gender the keyboard sends over the saved one, said in words', () => {
    expect(JSON.parse(repliesPromptInput({ aiConsent: null, mood: 'sweet', message: 'hi', gender: 'man' }, profile)).gender).toMatch(/^man/);
    expect(JSON.parse(repliesPromptInput({ aiConsent: null, mood: 'sweet', message: 'hi' }, profile)).gender).toMatch(/^woman/);
    expect(JSON.parse(repliesPromptInput({ aiConsent: null, mood: 'sweet', message: 'hi', gender: null }, profile)).gender).toMatch(/not said/);
  });

  it('uses the spice picked in the keyboard, only for adults', () => {
    expect(JSON.parse(repliesPromptInput({ aiConsent: null, mood: 'sassy', message: 'hi', spice: 'fire' }, profile)).spice).toBe('fire');
    expect(JSON.parse(repliesPromptInput({ aiConsent: null, mood: 'sassy', message: 'hi', spice: 'fire' }, { ...profile, isAdult: false }))).not.toHaveProperty('spice');
  });

  it('names the script of the message, and passes the replies already shown', () => {
    const latin = JSON.parse(repliesPromptInput({ aiConsent: null, mood: 'chill', message: 'wach nta mzyan?', previous: ['a', 'b'] }, profile));
    expect(latin.script).toMatch(/Latin/);
    expect(latin.previous).toEqual(['a', 'b']);
    expect(JSON.parse(repliesPromptInput({ aiConsent: null, mood: 'chill', message: 'واش نتا مزيان؟' }, profile)).script).toBe('Arabic letters');
    expect(JSON.parse(repliesPromptInput({ aiConsent: null, mood: 'chill', message: '👀' }, profile))).not.toHaveProperty('script');
  });
});

describe('POST /api/replies', () => {
  const body = (over: object = {}) => ({ aiConsent: agreed(), mood: 'playful', message: 'so… what are we? 👀', appLanguage: 'en', ...over });

  it('sends nothing to the AI without consent', async () => {
    const { token } = await newGuest();
    const response = await postReplies(send('POST', '/api/replies', token, body({ aiConsent: null })));
    expect(response.status).toBe(403);
    expect((await response.json()).error.code).toBe('ai_consent_required');
    expect(ai.parse).not.toHaveBeenCalled();
  });

  it('needs a token', async () => {
    const response = await postReplies(send('POST', '/api/replies', undefined, body()));
    expect(response.status).toBe(401);
  });

  it('keeps Sassy for adults', async () => {
    const { token } = await newGuest();
    const response = await postReplies(send('POST', '/api/replies', token, body({ mood: 'sassy' })));
    expect(response.status).toBe(403);
    expect((await response.json()).error.code).toBe('mood_adult_only');
    expect(ai.parse).not.toHaveBeenCalled();
  });

  it('returns three replies, moderated, and records the run without any text', async () => {
    const { token, userId } = await newGuest();
    ai.parse.mockResolvedValue(answer(good));
    const response = await postReplies(send('POST', '/api/replies', token, body()));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ replies: good });

    expect(ai.parse.mock.calls[0][0]).toMatchObject({ model: 'gpt-6.1-terra', reasoning: { effort: 'none' }, store: false });
    expect(ai.moderate.mock.calls[0][0].input).toEqual(good);
    expect(lastEvent()).toMatchObject({ name: 'flittry/replies.written', data: { userId, mood: 'playful', again: false, outcome: 'written' } });
    expect(JSON.stringify(lastEvent().data)).not.toContain('what are we');
    expect(JSON.stringify(lastEvent().data)).not.toContain('boring');
  });

  it('adds what each reply means when opened from Translate', async () => {
    const { token } = await newGuest();
    const meanings = ['a', 'b', 'c'];
    ai.parse.mockResolvedValue(answer(good, meanings));
    const response = await postReplies(send('POST', '/api/replies', token, body({ explainIn: 'fr' })));
    expect(await response.json()).toEqual({ replies: good, meanings });
    expect(JSON.parse(ai.parse.mock.calls[0][0].input).explainIn).toBe('French');
  });

  it('leaves the meanings out when they are not one per reply', async () => {
    const { token } = await newGuest();
    ai.parse.mockResolvedValue(answer(good, ['only one']));
    const response = await postReplies(send('POST', '/api/replies', token, body({ explainIn: 'fr' })));
    expect(await response.json()).toEqual({ replies: good });
  });

  it('lets an adult use Sassy', async () => {
    const { token } = await newGuest();
    await patchProfile(send('PATCH', '/api/profile', token, { isAdult: true }));
    ai.parse.mockResolvedValue(answer(good));
    const response = await postReplies(send('POST', '/api/replies', token, body({ mood: 'sassy', previous: ['old one'] })));
    expect(response.status).toBe(200);
    expect(lastEvent().data).toMatchObject({ mood: 'sassy', again: true });
  });

  it('tries once more when moderation blocks, with the blocked replies to avoid', async () => {
    const { token } = await newGuest();
    const second = ['a', 'b', 'c'];
    ai.parse.mockResolvedValueOnce(answer(good)).mockResolvedValueOnce(answer(second));
    ai.moderate.mockResolvedValueOnce({ results: [{ flagged: true }] });
    const response = await postReplies(send('POST', '/api/replies', token, body()));
    expect(response.status).toBe(200);
    expect((await response.json()).replies).toEqual(second);
    expect(JSON.parse(ai.parse.mock.calls[1][0].input).previous).toEqual(good);
  });

  it('answers 422 ai_blocked when moderation blocks twice', async () => {
    const { token } = await newGuest();
    ai.parse.mockResolvedValue(answer(good));
    ai.moderate.mockResolvedValueOnce({ results: [{ flagged: true }] }).mockResolvedValueOnce({ results: [{ flagged: true }] });
    const response = await postReplies(send('POST', '/api/replies', token, body()));
    expect(response.status).toBe(422);
    expect((await response.json()).error.code).toBe('ai_blocked');
    expect(lastEvent().data).toMatchObject({ outcome: 'ai_blocked' });
  });

  it('answers 502 when the AI does not answer, without retrying a timeout', async () => {
    const { token } = await newGuest();
    ai.parse.mockRejectedValue(new Error('timeout'));
    const response = await postReplies(send('POST', '/api/replies', token, body()));
    expect(response.status).toBe(502);
    expect((await response.json()).error.code).toBe('ai_unavailable');
    expect(ai.parse).toHaveBeenCalledTimes(1);
  });

  it('refuses an empty or huge message', async () => {
    const { token } = await newGuest();
    expect((await postReplies(send('POST', '/api/replies', token, body({ message: '   ' })))).status).toBe(400);
    expect((await postReplies(send('POST', '/api/replies', token, body({ message: 'x'.repeat(2001) })))).status).toBe(400);
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { POST as createGuest } from '@/server/routes/guest';
import { PATCH as patchProfile } from '@/server/routes/profile';
import { POST as postReplies } from '@/server/routes/replies';

import { AI_CONSENT_VERSION } from '@/lib/aiDisclosure';

import { ApiError } from './http';
import { checkReplies, isBlocked, isRefusal, repliesPromptInput, type ReplyProfile } from './replies';
import { customMoods } from './schema';
import { getDb } from './testDb';
import { sent } from './testInngest';
import { givePlus } from './testPlus';

vi.mock('./db', () => import('./testDb'));
vi.mock('./inngest/client', () => import('./testInngest'));

const ai = vi.hoisted(() => ({
  parse: vi.fn(),
  moderate: vi.fn(async (_body: { input: string[] }) => ({ results: [{ flagged: false }] })),
}));
vi.mock('./openai', () => ({
  AI_MODEL: 'gpt-6-luna',
  REPLIES_MODEL: 'gpt-6.1-terra',
  REPLIES_SERVICE_TIER: 'priority',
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

/** A guest with Flittry Plus (own moods are a Plus feature; the free plan is tested in plan.test.ts). */
async function newGuest() {
  const guest = (await (await createGuest(send('POST', '/api/guest'))).json()) as { token: string; userId: string };
  await givePlus(guest.userId);
  return guest;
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

  it('uses the texting style the keyboard sends (changed in its Settings panel), else the saved one', () => {
    const fromKeyboard = JSON.parse(repliesPromptInput({ aiConsent: null, mood: 'sweet', message: 'hi', textingStyle: { laugh: 'lol', emojis: false, length: 'long', vibe: 'chaotic' } }, profile));
    expect(fromKeyboard.textingStyle).toMatchObject({ laughsWith: 'lol', emojis: 'no emojis', length: 'long texts', vibe: 'chaotic' });
    const saved = JSON.parse(repliesPromptInput({ aiConsent: null, mood: 'sweet', message: 'hi' }, profile));
    expect(saved.textingStyle?.laughsWith).toBe(profile.textingStyle?.laugh);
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

    expect(ai.parse.mock.calls[0][0]).toMatchObject({ model: 'gpt-6.1-terra', reasoning: { effort: 'none' }, store: false, service_tier: 'priority', prompt_cache_key: 'flittry-replies' });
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

describe('the user’s own moods', () => {
  const body = (over: object = {}) => ({ aiConsent: agreed(), mood: 'playful', message: 'wyd?', appLanguage: 'en', ...over });
  const moodRow = (userId: string, over: object = {}) => ({
    id: crypto.randomUUID(),
    userId,
    name: 'Habibi Mode',
    mascot: 'sweet',
    face: 'p1-01',
    traits: ['flirty', 'witty'],
    length: 'short',
    emojiUse: 'lots',
    formality: 'casual',
    instructions: 'always call them habibi',
    ...over,
  });
  const sentInput = () => JSON.parse(ai.parse.mock.calls[0][0].input);

  it('writes in a saved mood: its traits, length, emojis, tone and note', async () => {
    const { token, userId } = await newGuest();
    const row = moodRow(userId);
    await getDb().insert(customMoods).values(row);
    ai.parse.mockResolvedValue(answer(good));
    const response = await postReplies(send('POST', '/api/replies', token, body({ customMoodId: row.id })));
    expect(response.status).toBe(200);
    expect(sentInput()).toMatchObject({ mood: 'sweet', customMood: { name: 'Habibi Mode', builtOn: 'sweet', traits: ['flirty', 'witty'], userRules: 'always call them habibi' } });
    expect(lastEvent().data).toMatchObject({ mood: 'sweet', custom: true });
  });

  it('ignores someone else’s mood and a deleted one (the Flittry mood is used)', async () => {
    const a = await newGuest();
    const b = await newGuest();
    const theirs = moodRow(b.userId);
    const gone = moodRow(a.userId, { deletedAt: new Date() });
    await getDb().insert(customMoods).values([theirs, gone]);
    ai.parse.mockResolvedValue(answer(good));
    await postReplies(send('POST', '/api/replies', a.token, body({ customMoodId: theirs.id })));
    expect(sentInput()).not.toHaveProperty('customMood');
    ai.parse.mockClear();
    await postReplies(send('POST', '/api/replies', a.token, body({ customMoodId: gone.id })));
    expect(sentInput()).not.toHaveProperty('customMood');
  });

  it('leaves out a note moderation flags (the mood still works)', async () => {
    const { token } = await newGuest();
    ai.parse.mockResolvedValue(answer(good));
    ai.moderate.mockResolvedValueOnce({ results: [{ flagged: true }] });
    const draft = { name: 'Edgy', mascot: 'playful', traits: ['funny'], length: 'short', emojiUse: 'few', formality: 'casual', instructions: 'something nasty' };
    const response = await postReplies(send('POST', '/api/replies', token, body({ customMood: draft })));
    expect(response.status).toBe(200);
    expect(sentInput().customMood).toMatchObject({ name: 'Edgy' });
    expect(sentInput().customMood).not.toHaveProperty('userRules');
  });

  it('lets a minor use their own mood built on Sassy, still PG (no spice)', async () => {
    const { token } = await newGuest();
    ai.parse.mockResolvedValue(answer(good));
    const draft = { name: 'Cheeky', mascot: 'sassy', traits: ['witty'], length: 'short', emojiUse: 'few', formality: 'casual', instructions: null };
    const response = await postReplies(send('POST', '/api/replies', token, body({ mood: 'sassy', customMood: draft })));
    expect(response.status).toBe(200);
    expect(sentInput()).toMatchObject({ mood: 'sassy', isAdult: false });
    expect(sentInput()).not.toHaveProperty('spice');
  });
});

describe('custom moods follow the user\u2019s rules, within the hard limits', () => {
  const body = (over: object = {}) => ({ aiConsent: agreed(), mood: 'sassy', message: 'wyd?', appLanguage: 'en', ...over });
  const draft = { name: 'Horny Me', mascot: 'sassy', traits: ['flirty'], length: 'short', emojiUse: 'few', formality: 'casual', instructions: 'every reply very sexual and dirty' };
  const sentInput = () => JSON.parse(ai.parse.mock.calls[0][0].input);
  const adultGuest = async () => {
    const guest = await newGuest();
    await patchProfile(send('PATCH', '/api/profile', guest.token, { isAdult: true }));
    return guest;
  };

  it('keeps an adult\u2019s sexual note (moderation flags it sexual only)', async () => {
    const { token } = await adultGuest();
    ai.parse.mockResolvedValue(answer(good));
    ai.moderate.mockResolvedValueOnce({ results: [{ flagged: true, categories: { sexual: true } }] } as never);
    await postReplies(send('POST', '/api/replies', token, body({ customMood: draft })));
    expect(sentInput().customMood.userRules).toBe('every reply very sexual and dirty');
  });

  it('drops a note that crosses a hard limit, even for an adult', async () => {
    const { token } = await adultGuest();
    ai.parse.mockResolvedValue(answer(good));
    ai.moderate.mockResolvedValueOnce({ results: [{ flagged: true, categories: { sexual: true, 'sexual/minors': true } }] } as never);
    await postReplies(send('POST', '/api/replies', token, body({ customMood: { ...draft, instructions: 'crosses a line' } })));
    expect(sentInput().customMood).not.toHaveProperty('userRules');
  });

  it('never shows a refusal: one more try', async () => {
    const { token } = await adultGuest();
    ai.parse.mockResolvedValueOnce(answer(['I can\u2019t help with that.', 'b', 'c'])).mockResolvedValueOnce(answer(good));
    const response = await postReplies(send('POST', '/api/replies', token, body({ customMood: { ...draft, instructions: null } })));
    expect((await response.json()).replies).toEqual(good);
    expect(ai.parse).toHaveBeenCalledTimes(2);
  });
});

describe('refusals', () => {
  it('spots a refusal, never a normal reply', () => {
    expect(isRefusal('I can\u2019t help with that.')).toBe(true);
    expect(isRefusal('Je ne peux pas t\u2019aider avec ça.')).toBe(true);
    expect(isRefusal('لا أستطيع المساعدة في هذا الطلب')).toBe(true);
    expect(isRefusal("I can't make it Saturday")).toBe(false);
    expect(isRefusal('i can\u2019t help it, ur cute')).toBe(false);
    expect(isRefusal('لا أستطيع الانتظار')).toBe(false);
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { POST as createGuest } from '@/server/routes/guest';
import { POST as postTextTool } from '@/server/routes/text-tools';

import { AI_CONSENT_VERSION } from '@/lib/aiDisclosure';

import { ApiError } from './http';
import { sent } from './testInngest';
import { givePlus } from './testPlus';
import { PATCH as patchProfile } from '@/server/routes/profile';

import { checkTextTool, textToolPromptInput } from './textTools';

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

const send = (token: string | undefined, body: unknown) =>
  new Request('http://test/api/text-tools', {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: JSON.stringify(body),
  });

/** A guest with Flittry Plus (the tools are Plus features; the free plan is tested in plan.test.ts). */
async function newGuest() {
  const response = await createGuest(new Request('http://test/api/guest', { method: 'POST' }));
  const guest = (await response.json()) as { token: string; userId: string };
  await givePlus(guest.userId);
  return guest;
}

const long = 'hey so i just wanted to say sorry about yesterday, i was stressed with work';
const agreed = () => ({ given: true, version: AI_CONSENT_VERSION, at: Date.now() });
const body = (over: object = {}) => ({ aiConsent: agreed(), action: 'shorten', text: long, ...over });
const answer = (text: string) => ({ output_parsed: { text } });
const lastEvent = () => sent[sent.length - 1];

beforeEach(() => {
  ai.parse.mockReset();
  ai.moderate.mockClear();
});

describe('checks on the edit', () => {
  it('needs Shorten to be shorter and Expand to be longer', () => {
    expect(checkTextTool('shorten', long, ' "sorry about yesterday, work stress" ')).toBe('sorry about yesterday, work stress');
    expect(() => checkTextTool('shorten', 'short one', 'a longer one than before')).toThrow(ApiError);
    expect(checkTextTool('expand', 'free tonight?', 'free tonight? would love to hang out')).toBe('free tonight? would love to hang out');
    expect(() => checkTextTool('expand', 'free tonight?', 'free?')).toThrow(ApiError);
  });

  it('refuses Arabic letters in an edit of a Latin-letter message (Arabizi)', () => {
    expect(() => checkTextTool('expand', 'sma7 lia, kont mchghoul', 'sma7 lia, kont mchghoul bzaf وماقدرتش')).toThrow(ApiError);
  });

  it('sends the text and gender, names the script, and passes the versions already shown', () => {
    const input = JSON.parse(textToolPromptInput({ aiConsent: null, action: 'expand', text: 'sma7 lia', gender: 'man', previous: ['a'] }));
    expect(input).toMatchObject({ gender: 'man', text: 'sma7 lia', previous: ['a'] });
    expect(input.script).toMatch(/Latin/);
    expect(JSON.parse(textToolPromptInput({ aiConsent: null, action: 'expand', text: 'شكرا' }))).not.toHaveProperty('script');
  });
});

describe('POST /api/text-tools', () => {
  it('sends nothing to the AI without consent', async () => {
    const { token } = await newGuest();
    expect((await postTextTool(send(token, body({ aiConsent: null })))).status).toBe(403);
    expect(ai.parse).not.toHaveBeenCalled();
  });

  it('shortens, and records the run without any text', async () => {
    const { token, userId } = await newGuest();
    ai.parse.mockResolvedValue(answer('sorry about yesterday, work stress'));
    const response = await postTextTool(send(token, body()));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ text: 'sorry about yesterday, work stress' });
    expect(ai.parse.mock.calls[0][0]).toMatchObject({ model: 'gpt-6-luna', store: false });
    expect(lastEvent()).toMatchObject({ name: 'flittry/text-tool.used', data: { userId, action: 'shorten', outcome: 'written' } });
    expect(JSON.stringify(lastEvent().data)).not.toContain('yesterday');
  });

  it('tries once more when the first answer is not shorter', async () => {
    const { token } = await newGuest();
    ai.parse.mockResolvedValueOnce(answer(`${long} and more`)).mockResolvedValueOnce(answer('sorry, work stress'));
    const response = await postTextTool(send(token, body()));
    expect((await response.json()).text).toBe('sorry, work stress');
    expect(ai.parse).toHaveBeenCalledTimes(2);
  });

  it('says a very short message is already short, without asking the AI', async () => {
    const { token } = await newGuest();
    const response = await postTextTool(send(token, body({ text: 'free tonight? 👀' })));
    expect(response.status).toBe(422);
    expect((await response.json()).error.code).toBe('already_short');
    expect(ai.parse).not.toHaveBeenCalled();
  });

  it('expands', async () => {
    const { token } = await newGuest();
    ai.parse.mockResolvedValue(answer('free tonight? would love to see you if you are around'));
    const response = await postTextTool(send(token, body({ action: 'expand', text: 'free tonight?' })));
    expect(response.status).toBe(200);
    expect(lastEvent().data).toMatchObject({ action: 'expand', outcome: 'written' });
  });

  it('answers 502 when the AI does not answer', async () => {
    const { token } = await newGuest();
    ai.parse.mockRejectedValue(new Error('timeout'));
    const response = await postTextTool(send(token, body()));
    expect(response.status).toBe(502);
    expect(lastEvent().data).toMatchObject({ outcome: 'ai_unavailable' });
  });

  it('rewrites in the mood with the replies model, moderated', async () => {
    const { token, userId } = await newGuest();
    ai.parse.mockResolvedValue(answer('fashionably late, as always 💅 10 min'));
    const response = await postTextTool(send(token, body({ action: 'rewrite', mood: 'playful', text: 'sorry im late, there in 10' })));
    expect(response.status).toBe(200);
    expect(ai.parse.mock.calls[0][0].model).toBe('gpt-6.1-terra');
    expect(JSON.parse(ai.parse.mock.calls[0][0].input)).toMatchObject({ mood: 'playful', isAdult: false });
    expect(ai.moderate).toHaveBeenCalled();
    expect(lastEvent().data).toMatchObject({ userId, action: 'rewrite', mood: 'playful', outcome: 'written' });
  });

  it('keeps Sassy for adults, and sends the spice only then', async () => {
    const { token } = await newGuest();
    const sassy = body({ action: 'rewrite', mood: 'sassy', spice: 'fire', text: 'sorry im late' });
    expect((await postTextTool(send(token, sassy))).status).toBe(403);
    await patchProfile(new Request('http://test/api/profile', { method: 'PATCH', headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify({ isAdult: true }) }));
    ai.parse.mockResolvedValue(answer('late, deal with it 💅'));
    expect((await postTextTool(send(token, sassy))).status).toBe(200);
    expect(JSON.parse(ai.parse.mock.calls[0][0].input)).toMatchObject({ mood: 'sassy', spice: 'fire', isAdult: true });
  });

  it('tries once more when moderation blocks a rewrite, then answers 422', async () => {
    const { token } = await newGuest();
    ai.parse.mockResolvedValue(answer('something flagged'));
    ai.moderate.mockResolvedValueOnce({ results: [{ flagged: true }] }).mockResolvedValueOnce({ results: [{ flagged: true }] });
    const response = await postTextTool(send(token, body({ action: 'rewrite', mood: 'sweet' })));
    expect(response.status).toBe(422);
    expect(JSON.parse(ai.parse.mock.calls[1][0].input).previous).toEqual(['something flagged']);
  });

  it('refuses Rewrite without a mood, an unknown tool and an empty text', async () => {
    const { token } = await newGuest();
    expect((await postTextTool(send(token, body({ action: 'rewrite' })))).status).toBe(400);
    expect((await postTextTool(send(token, body({ action: 'summarize' })))).status).toBe(400);
    expect((await postTextTool(send(token, body({ text: ' ' })))).status).toBe(400);
  });
});

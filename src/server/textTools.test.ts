import { beforeEach, describe, expect, it, vi } from 'vitest';

import { POST as createGuest } from '@/app/api/guest+api';
import { POST as postTextTool } from '@/app/api/text-tools+api';

import { AI_CONSENT_VERSION } from '@/lib/aiDisclosure';

import { ApiError } from './http';
import { sent } from './testInngest';
import { checkTextTool, textToolPromptInput } from './textTools';

vi.mock('./db', () => import('./testDb'));
vi.mock('./inngest/client', () => import('./testInngest'));

const ai = vi.hoisted(() => ({ parse: vi.fn() }));
vi.mock('./openai', () => ({
  AI_MODEL: 'gpt-6-luna',
  AI_REASONING: { effort: 'none' },
  getOpenAI: () => ({ responses: { parse: ai.parse } }),
}));

const send = (token: string | undefined, body: unknown) =>
  new Request('http://test/api/text-tools', {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: JSON.stringify(body),
  });

async function newGuest() {
  const response = await createGuest(new Request('http://test/api/guest', { method: 'POST' }));
  return (await response.json()) as { token: string; userId: string };
}

const long = 'hey so i just wanted to say sorry about yesterday, i was stressed with work';
const agreed = () => ({ given: true, version: AI_CONSENT_VERSION, at: Date.now() });
const body = (over: object = {}) => ({ aiConsent: agreed(), action: 'shorten', text: long, ...over });
const answer = (text: string) => ({ output_parsed: { text } });
const lastEvent = () => sent[sent.length - 1];

beforeEach(() => {
  ai.parse.mockReset();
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

  it('refuses an unknown tool and an empty text', async () => {
    const { token } = await newGuest();
    expect((await postTextTool(send(token, body({ action: 'rewrite' })))).status).toBe(400);
    expect((await postTextTool(send(token, body({ text: ' ' })))).status).toBe(400);
  });
});

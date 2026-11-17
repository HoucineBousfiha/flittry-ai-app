import { beforeEach, describe, expect, it, vi } from 'vitest';

import { POST as postAttest } from '@/server/routes/attest';
import { GET as getChallenge } from '@/server/routes/attest/challenge';
import { POST as createGuest } from '@/server/routes/guest';
import { POST as postReplies } from '@/server/routes/replies';

import { AI_CONSENT_VERSION } from '@/lib/aiDisclosure';

import { checkChallenge, makeChallenge } from './appAttest';
import { hashToken } from './auth';
import { ApiError } from './http';
import { attestedDevices } from './schema';
import { getDb } from './testDb';
import { givePlus } from './testPlus';

vi.mock('./db', () => import('./testDb'));
vi.mock('./inngest/client', () => import('./testInngest'));

// Apple's answer: accepted unless a test says otherwise (a real one needs a real iPhone).
const apple = vi.hoisted(() => ({ verify: vi.fn((_input: unknown) => ({ keyId: 'k', publicKey: 'PUBLIC-KEY' })) }));
vi.mock('node-app-attest', () => ({ verifyAttestation: apple.verify }));

const ai = vi.hoisted(() => ({ parse: vi.fn(), moderate: vi.fn(async () => ({ results: [{ flagged: false }] })) }));
vi.mock('./openai', () => ({
  AI_MODEL: 'gpt-6-luna',
  REPLIES_MODEL: 'gpt-6.1-terra',
  REPLIES_SERVICE_TIER: 'priority',
  AI_REASONING: { effort: 'none' },
  MODERATION_MODEL: 'omni-moderation-latest',
  getOpenAI: () => ({ responses: { parse: ai.parse }, moderations: { create: ai.moderate } }),
}));

const env = vi.hoisted(() => ({ APP_ATTEST_SECRET: 'test-secret-0123456789' as string | undefined, APPLE_TEAM_ID: 'TEAM123456', APP_ATTEST_REQUIRED: 'false' }));
vi.mock('./env', async (importOriginal) => {
  const real = await importOriginal<typeof import('./env')>();
  return { ...real, serverEnv: () => ({ ...real.serverEnv(), ...env }) };
});

const R = { from: 'crush', theirGender: 'unknown' as const, genderClue: 'none', moment: 'testing', subtext: 'wants reassurance', goal: 'flirt back' };
const good = ['took you long enough to ask 😏', 'you tell me, you’re the one asking 💅', 'more than friends, less than boring 😌'];

async function newGuest() {
  return (await (await createGuest(new Request('http://test/api/guest', { method: 'POST' }))).json()) as { token: string; userId: string };
}
const headers = (token: string, device: string) => ({ Authorization: `Bearer ${token}`, 'X-Flittry-Device': device });
const challengeFor = async (token: string, device: string) => (await (await getChallenge(new Request('http://test/api/attest/challenge', { headers: headers(token, device) }))).json()).challenge as string;
const attest = (token: string, device: string, challenge: string) =>
  postAttest(new Request('http://test/api/attest', { method: 'POST', headers: headers(token, device), body: JSON.stringify({ keyId: 'key-1', attestation: 'AAAA', challenge }) }));
const reply = (token: string, device: string) =>
  postReplies(new Request('http://test/api/replies', { method: 'POST', headers: headers(token, device), body: JSON.stringify({ aiConsent: { given: true, version: AI_CONSENT_VERSION, at: Date.now() }, mood: 'playful', message: 'hey 👀', appLanguage: 'en' }) }));

beforeEach(() => {
  apple.verify.mockClear();
  apple.verify.mockImplementation(() => ({ keyId: 'k', publicKey: 'PUBLIC-KEY' }));
  ai.parse.mockResolvedValue({ output_parsed: { read: R, language: 'casual English', replies: good, meanings: [] } });
  env.APP_ATTEST_SECRET = 'test-secret-0123456789';
  env.APP_ATTEST_REQUIRED = 'false';
});

describe('App Attest challenges', () => {
  it('are tied to the iPhone, signed, and last 10 minutes', () => {
    const device = hashToken('iphone-a');
    const now = Date.now();
    const challenge = makeChallenge(device, now);
    expect(() => checkChallenge(challenge, device, now + 60_000)).not.toThrow();
    expect(() => checkChallenge(challenge, hashToken('iphone-b'), now)).toThrow(ApiError);
    expect(() => checkChallenge(challenge, device, now + 11 * 60_000)).toThrow(ApiError);
    expect(() => checkChallenge(challenge.replace(/.$/, (c) => (c === 'A' ? 'B' : 'A')), device, now)).toThrow(ApiError);
  });

  it('need the device key, and a secret on the server', async () => {
    const { token } = await newGuest();
    expect((await getChallenge(new Request('http://test/api/attest/challenge', { headers: { Authorization: `Bearer ${token}` } }))).status).toBe(400);
    env.APP_ATTEST_SECRET = undefined;
    expect((await getChallenge(new Request('http://test/api/attest/challenge', { headers: headers(token, crypto.randomUUID()) }))).status).toBe(503);
  });
});

describe('POST /api/attest', () => {
  it("checks Apple's attestation with Flittry's app id and saves the iPhone (its key's hash only)", async () => {
    const { token } = await newGuest();
    const device = crypto.randomUUID();
    const challenge = await challengeFor(token, device);
    expect((await attest(token, device, challenge)).status).toBe(202);
    expect(apple.verify).toHaveBeenCalledWith(expect.objectContaining({ challenge, keyId: 'key-1', bundleIdentifier: 'com.houcine-expo.flittry-ai-app', teamIdentifier: 'TEAM123456', allowDevelopmentEnvironment: false }));
    const [row] = (await getDb().select().from(attestedDevices)).filter((r) => r.deviceHash === hashToken(device));
    expect(row).toMatchObject({ keyId: 'key-1', publicKey: 'PUBLIC-KEY' });
  });

  it("refuses an attestation Apple doesn't confirm, or a challenge made for another iPhone", async () => {
    const { token } = await newGuest();
    const device = crypto.randomUUID();
    apple.verify.mockImplementation(() => {
      throw new Error('certificate chain');
    });
    const refused = await attest(token, device, await challengeFor(token, device));
    expect(refused.status).toBe(400);
    expect((await refused.json()).error.code).toBe('attest_invalid');
    const other = await attest(token, device, await challengeFor(token, crypto.randomUUID()));
    expect((await other.json()).error.code).toBe('attest_challenge_invalid');
  });
});

describe('free replies once App Attest is required', () => {
  it('need an iPhone Apple vouched for; Plus does not', async () => {
    env.APP_ATTEST_REQUIRED = 'true';
    const { token, userId } = await newGuest();
    const device = crypto.randomUUID();
    const refused = await reply(token, device);
    expect(refused.status).toBe(403);
    expect((await refused.json()).error.code).toBe('device_not_verified');

    await attest(token, device, await challengeFor(token, device));
    expect((await reply(token, device)).status).toBe(200);

    // A key invented by a script gets nothing.
    expect((await reply(token, crypto.randomUUID())).status).toBe(403);
    // Plus is paid for: no check.
    await givePlus(userId);
    expect((await reply(token, crypto.randomUUID())).status).toBe(200);
  });
});

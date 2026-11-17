import { afterEach, describe, expect, it, vi } from 'vitest';

import { GET as getConfig } from '@/server/routes/config';
import { POST as createGuest } from '@/server/routes/guest';
import { POST as postReplies } from '@/server/routes/replies';

import { isOlder } from './appGate';

/** The switches over builds already in people's hands: minimum version, AI pause. */

vi.mock('./db', () => import('./testDb'));
vi.mock('./inngest/client', () => import('./testInngest'));

const env = vi.hoisted(() => ({ MIN_APP_VERSION: undefined as string | undefined, AI_PAUSED: undefined as string | undefined }));
vi.mock('./env', async (importOriginal) => {
  const real = await importOriginal<typeof import('./env')>();
  return { ...real, serverEnv: () => ({ ...real.serverEnv(), ...env }) };
});

afterEach(() => {
  env.MIN_APP_VERSION = undefined;
  env.AI_PAUSED = undefined;
});

const guest = async () => ((await (await createGuest(new Request('http://test/api/guest', { method: 'POST' }))).json()) as { token: string }).token;
const reply = (token: string, version?: string) =>
  postReplies(
    new Request('http://test/api/replies', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, ...(version ? { 'X-Flittry-Version': version } : {}) },
      body: JSON.stringify({ aiConsent: null, mood: 'playful', message: 'hey', appLanguage: 'en' }),
    }),
  );
const code = async (response: Response) => ((await response.json()) as { error: { code: string } }).error.code;

describe('versions', () => {
  it('compares like versions, not text', () => {
    expect(isOlder('1.0.9', '1.0.10')).toBe(true);
    expect(isOlder('1.2', '1.2.0')).toBe(false);
    expect(isOlder('2.0.0', '1.9.9')).toBe(false);
    expect(isOlder('banana', '1.0.0')).toBe(false);
  });
});

describe('the minimum version', () => {
  it('asks an older app or keyboard to update (426), before anything runs', async () => {
    env.MIN_APP_VERSION = '1.0.3';
    const response = await reply(await guest(), '1.0.2');
    expect(response.status).toBe(426);
    expect(await code(response)).toBe('update_required');
  });

  it('lets the current version and builds without the header through', async () => {
    env.MIN_APP_VERSION = '1.0.3';
    const token = await guest();
    expect((await reply(token, '1.0.3')).status).not.toBe(426);
    expect((await reply(token)).status).not.toBe(426);
  });

  it('GET /api/config answers even an old build', async () => {
    env.MIN_APP_VERSION = '1.0.3';
    env.AI_PAUSED = 'true';
    const response = await getConfig(new Request('http://test/api/config', { headers: { 'X-Flittry-Version': '0.9.0' } }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ minVersion: '1.0.3', aiPaused: true });
  });
});

describe('the AI pause', () => {
  it('replies answer 503 ai_paused while paused', async () => {
    env.AI_PAUSED = 'true';
    const response = await reply(await guest(), '1.0.0');
    expect(response.status).toBe(503);
    expect(await code(response)).toBe('ai_paused');
  });
});

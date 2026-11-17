import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { clientAddress } from './guestLimit';
import { ApiError, MAX_BODY_BYTES, readBody } from './http';
import { trustedSubscription } from './revenuecat';

/** The security review's fixes (2026-11-16), so none of them can quietly come undone. */

vi.mock('./db', () => import('./testDb'));

const env = vi.hoisted(() => ({ SENTRY_ENVIRONMENT: 'development', REVENUECAT_ALLOW_SANDBOX: undefined as string | undefined, REVENUECAT_ALLOW_TEST_STORE: undefined as string | undefined }));
vi.mock('./env', async (importOriginal) => {
  const real = await importOriginal<typeof import('./env')>();
  return { ...real, serverEnv: () => ({ ...real.serverEnv(), ...env }) };
});

afterEach(() => {
  env.SENTRY_ENVIRONMENT = 'development';
  env.REVENUECAT_ALLOW_SANDBOX = undefined;
  env.REVENUECAT_ALLOW_TEST_STORE = undefined;
  vi.unstubAllEnvs();
});

describe('which purchases give Plus', () => {
  it('a real App Store purchase, always', () => {
    expect(trustedSubscription({ store: 'app_store', environment: 'production' })).toBe(true);
  });

  it('sandbox (TestFlight, local) only when allowed', () => {
    expect(trustedSubscription({ store: 'app_store', environment: 'sandbox' })).toBe(false);
    env.REVENUECAT_ALLOW_SANDBOX = 'true';
    expect(trustedSubscription({ store: 'app_store', environment: 'sandbox' })).toBe(true);
  });

  it('the free Test Store: in development when allowed, never on the live server', () => {
    expect(trustedSubscription({ store: 'test_store', environment: 'sandbox' })).toBe(false);
    env.REVENUECAT_ALLOW_TEST_STORE = 'true';
    expect(trustedSubscription({ store: 'test_store', environment: 'sandbox' })).toBe(true);
    env.SENTRY_ENVIRONMENT = 'production';
    expect(trustedSubscription({ store: 'test_store', environment: 'sandbox' })).toBe(false);
  });
});

describe("the caller's address (guest limit)", () => {
  const request = (headers: Record<string, string>) => new Request('http://test/api/guest', { method: 'POST', headers });

  it('on the live server, a faked X-Forwarded-For entry is ignored (the last one, added by the proxy, counts)', () => {
    expect(clientAddress(request({ 'x-forwarded-for': '6.6.6.6, 203.0.113.9' }), true)).toBe('203.0.113.9');
  });

  it("Cloudflare's address wins", () => {
    expect(clientAddress(request({ 'cf-connecting-ip': '198.51.100.7', 'x-forwarded-for': '6.6.6.6' }), true)).toBe('198.51.100.7');
  });

  it('none: no address', () => {
    expect(clientAddress(request({}), true)).toBeNull();
  });
});

describe('request size', () => {
  const schema = z.object({ text: z.string() });

  it('refuses a body bigger than the limit (413), declared or not', async () => {
    const big = JSON.stringify({ text: 'x'.repeat(MAX_BODY_BYTES) });
    const declared = new Request('http://test', { method: 'POST', body: big, headers: { 'content-length': String(big.length) } });
    await expect(readBody(declared, schema)).rejects.toMatchObject({ status: 413, code: 'too_large' });
    const undeclared = new Request('http://test', { method: 'POST', body: big });
    await expect(readBody(undeclared, schema)).rejects.toBeInstanceOf(ApiError);
  });

  it('still reads a normal body', async () => {
    const ok = new Request('http://test', { method: 'POST', body: JSON.stringify({ text: 'hi' }) });
    await expect(readBody(ok, schema)).resolves.toEqual({ text: 'hi' });
  });
});

describe('development switches never work on the live server', () => {
  it('Inngest refuses to run unsigned (INNGEST_DEV) in production', async () => {
    env.SENTRY_ENVIRONMENT = 'production';
    vi.stubEnv('INNGEST_DEV', '1');
    const { POST } = await import('@/server/routes/inngest');
    const response = await POST(new Request('http://test/api/inngest', { method: 'POST', body: '{}' }));
    expect(response.status).toBe(503);
  });

  it('the test notification route is gone in production', async () => {
    env.SENTRY_ENVIRONMENT = 'production';
    const { POST } = await import('@/server/routes/push-test');
    const response = await POST(new Request('http://test/api/push-test', { method: 'POST' }));
    expect(response.status).toBe(404);
  });
});

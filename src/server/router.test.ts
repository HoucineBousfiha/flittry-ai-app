import { readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

import { dispatch, methodsOf, ROUTES } from './router';

const ROUTES_DIR = join(__dirname, 'routes');

/** Every route file under `src/server/routes/`, as its `/api/...` path. */
function routeFiles(dir = ROUTES_DIR): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return routeFiles(full);
    if (!name.endsWith('.ts') || name.endsWith('.test.ts')) return [];
    return [`/api/${relative(ROUTES_DIR, full).replace(/\.ts$/, '')}`];
  });
}

describe('API router', () => {
  it('lists every file in src/server/routes/, and nothing else', () => {
    expect(Object.keys(ROUTES).sort()).toEqual(routeFiles().sort());
  });

  it('gives every route at least one HTTP method', () => {
    for (const [path, module] of Object.entries(ROUTES)) expect(methodsOf(module), path).not.toHaveLength(0);
  });

  it('keeps the addresses the app, Inngest and the webhooks call', () => {
    const expected: Record<string, string[]> = {
      '/api/account': ['GET', 'DELETE'],
      '/api/account/link': ['POST', 'DELETE'],
      '/api/account/password': ['POST'],
      '/api/attest': ['POST'],
      '/api/attest/challenge': ['GET'],
      '/api/config': ['GET'],
      '/api/guest': ['POST'],
      '/api/inngest': ['GET', 'POST', 'PUT'],
      '/api/moods': ['GET', 'POST', 'DELETE'],
      '/api/moods/check': ['POST'],
      '/api/notifications': ['GET', 'PATCH', 'DELETE'],
      '/api/onboarding': ['PUT'],
      '/api/onboarding/glow-up': ['POST'],
      '/api/onboarding/recap': ['POST'],
      '/api/plan': ['GET'],
      '/api/profile': ['GET', 'PATCH'],
      '/api/push-test': ['POST'],
      '/api/push-token': ['PUT', 'DELETE'],
      '/api/replies': ['POST'],
      '/api/text-tools': ['POST'],
      '/api/translate': ['POST'],
      '/api/webhooks/clerk': ['POST'],
      '/api/webhooks/revenuecat': ['POST'],
    };
    for (const [path, methods] of Object.entries(expected)) expect(methodsOf(ROUTES[path]).sort(), path).toEqual([...methods].sort());
  });

  it('answers 404 for an unknown path and 405 (with Allow) for a method a route lacks', async () => {
    const missing = await dispatch(new Request('http://localhost/api/nope'));
    expect(missing.status).toBe(404);
    const wrong = await dispatch(new Request('http://localhost/api/config', { method: 'DELETE' }));
    expect(wrong.status).toBe(405);
    expect(wrong.headers.get('Allow')).toBe('GET');
  });

  it('reaches the handler, with or without a trailing slash', async () => {
    for (const url of ['http://localhost/api/config', 'http://localhost/api/config/']) {
      const response = await dispatch(new Request(url));
      expect(response.status, url).toBe(200);
    }
  });
});

import { serverEnv } from './env';
import { ApiError } from './http';

/**
 * Two switches the server holds over builds already in people's hands, changed with a server
 * setting, no app update (2026-11-16):
 * - `MIN_APP_VERSION`: an app or keyboard older than this is asked to update (426 `update_required`).
 *   They send their version in `X-Flittry-Version`; a request without it (a build from before the
 *   switch) is let through.
 * - `AI_PAUSED=true`: replies, Translate, the text tools and the AI checks answer 503 `ai_paused`;
 *   the app and the keyboard show a calm "back soon" instead of an error.
 */

/** Whether `version` ("1.2.3") is older than `min`. Missing parts count as 0; anything unreadable as not older. */
export function isOlder(version: string, min: string) {
  const parts = (v: string) => v.split('.').map((p) => Number.parseInt(p, 10));
  const a = parts(version);
  const b = parts(min);
  if ([...a, ...b].some((n) => Number.isNaN(n))) return false;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    if (x !== y) return x < y;
  }
  return false;
}

/** The switches' current values (also what `GET /api/config` sends). */
export function appConfig() {
  const env = serverEnv();
  return { minVersion: env.MIN_APP_VERSION || null, aiPaused: env.AI_PAUSED === 'true' };
}

/** 426 `update_required` for an app or keyboard older than `MIN_APP_VERSION`. */
export function assertAppVersion(request: Request) {
  const { minVersion } = appConfig();
  const version = request.headers.get('x-flittry-version');
  if (minVersion && version && isOlder(version, minVersion)) throw new ApiError(426, 'update_required', 'Please update Flittry to keep using it.');
}

/** 503 `ai_paused` while the AI features are switched off. */
export function assertAiAvailable() {
  if (appConfig().aiPaused) throw new ApiError(503, 'ai_paused', 'Flittry’s AI is taking a short break. Try again soon.');
}

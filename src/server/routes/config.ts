import { appConfig } from '@/server/appGate';
import { route } from '@/server/http';

/**
 * The switches the app reads at launch and when it comes back (`src/lib/appGate.ts`): the oldest
 * version that may still be used, and whether the AI is paused. No sign-in, nothing saved; reachable
 * by an old build (no version gate) so it can be told to update.
 */
export const GET = route(
  '/api/config',
  async () => Response.json(appConfig(), { headers: { 'Cache-Control': 'public, max-age=60' } }),
  { versionGate: false },
);

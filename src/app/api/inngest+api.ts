import { serve } from 'inngest/edge';

import { inngest } from '@/server/inngest/client';
import { functions } from '@/server/inngest/functions';
import { isProduction } from '@/server/runtime';
import { Sentry } from '@/server/sentry';

/** Where Inngest calls our functions (GET: info, PUT: register them, POST: run one). */
const serveInngest = serve({ client: inngest, functions, servePath: '/api/inngest' });

/**
 * `INNGEST_DEV` turns off Inngest's signature check (for the local Dev Server). On the live server
 * that would let anyone run Flittry's functions (delete an account, change a plan…), so it refuses
 * to serve instead, and Sentry says why. Production uses INNGEST_SIGNING_KEY (security review).
 */
function handler(request: Request) {
  if (isProduction() && process.env.INNGEST_DEV) {
    Sentry.captureMessage('INNGEST_DEV is set on the production server: /api/inngest refused', 'fatal');
    return Response.json({ error: { code: 'misconfigured', message: 'Not available.' } }, { status: 503 });
  }
  return serveInngest(request);
}

export const GET = handler;
export const POST = handler;
export const PUT = handler;

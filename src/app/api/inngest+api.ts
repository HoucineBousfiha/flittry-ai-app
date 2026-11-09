import { serve } from 'inngest/edge';

import { inngest } from '@/server/inngest/client';
import { functions } from '@/server/inngest/functions';

/** Where Inngest calls our functions (GET: info, PUT: register them, POST: run one). */
const handler = serve({ client: inngest, functions, servePath: '/api/inngest' });

export const GET = (request: Request) => handler(request);
export const POST = (request: Request) => handler(request);
export const PUT = (request: Request) => handler(request);

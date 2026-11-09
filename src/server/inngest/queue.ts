import { ApiError } from '../http';

import { inngest } from './client';

type Event = Parameters<typeof inngest.send>[0];

/**
 * Hands an action to Inngest. If Inngest can't take it, the request fails with 503 so the app
 * retries later: an action is never silently dropped.
 */
export async function queue(event: Event) {
  try {
    await inngest.send(event);
  } catch {
    throw new ApiError(503, 'queue_unavailable', 'Please try again in a moment.');
  }
}

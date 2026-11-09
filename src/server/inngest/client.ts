import { Inngest } from 'inngest';

/**
 * The Inngest client. Every backend action runs as an Inngest function (AGENTS.md), so each one
 * shows up as a run in the Inngest dashboard: http://localhost:8288 in development.
 * `INNGEST_DEV=1` sends events to the local Dev Server; production needs INNGEST_EVENT_KEY and
 * INNGEST_SIGNING_KEY.
 */
export const inngest = new Inngest({ id: 'flittry' });

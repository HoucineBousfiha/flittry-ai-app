import { neon, neonConfig } from '@neondatabase/serverless';
import { drizzle, type NeonHttpDatabase } from 'drizzle-orm/neon-http';

import { required } from './env';
import * as schema from './schema';

let db: NeonHttpDatabase<typeof schema> | undefined;

/**
 * Errors that mean the connection to Neon was never opened (Wi-Fi switching, a DNS hiccup, the
 * Mac waking up): the query never left, so trying again can't run it twice. Seen in Sentry as
 * "Error connecting to database: AggregateError" (FLITTRY-AI-SERVER-3, -4).
 */
const CONNECT_CODES = new Set(['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'ETIMEDOUT', 'EHOSTUNREACH', 'ENETUNREACH', 'ENETDOWN', 'UND_ERR_CONNECT_TIMEOUT']);

export function isConnectError(error: unknown, depth = 0): boolean {
  if (!error || typeof error !== 'object' || depth > 4) return false;
  const { code, cause, errors } = error as { code?: unknown; cause?: unknown; errors?: unknown };
  if (typeof code === 'string' && CONNECT_CODES.has(code)) return true;
  // Node tries every address of the host (IPv6 and IPv4) and reports them together.
  if (Array.isArray(errors) && errors.length > 0) return errors.every((e) => isConnectError(e, depth + 1));
  return isConnectError(cause, depth + 1);
}

const RETRY_DELAYS_MS = [250, 800];

/** `fetch` for Neon's HTTP driver, trying again (twice) when the connection couldn't be opened. */
export async function fetchWithConnectRetry(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fetch(input, init);
    } catch (error) {
      if (attempt >= RETRY_DELAYS_MS.length || !isConnectError(error)) throw error;
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAYS_MS[attempt]));
    }
  }
}

/** The database, connected on first use. The same Neon database serves dev and prod. */
export function getDb() {
  if (!db) {
    neonConfig.fetchFunction = fetchWithConnectRetry;
    db = drizzle(neon(required('DATABASE_URL')), { schema });
  }
  return db;
}

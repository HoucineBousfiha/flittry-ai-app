import { deferTask } from 'expo-server';
import type { z } from 'zod';

import { assertAppVersion } from './appGate';
import { withSentry } from './sentry';

/** A failure the client is meant to see, sent as `{ error: { code, message } }`. */
export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** Wraps a route handler: Sentry, and the shared error format. */
/**
 * Runs `task` after the response is sent (the server keeps the request alive until it ends), so
 * the user doesn't wait for it. Where the runtime can't defer (tests, some dev servers), it runs
 * now and is awaited, as before. For records only: never for the action itself.
 */
export async function afterResponse(task: () => Promise<unknown>) {
  try {
    deferTask(task);
  } catch {
    await task();
  }
}

/**
 * An API route: errors become `{ error: { code, message } }` answers, and an app or keyboard older
 * than `MIN_APP_VERSION` is asked to update (426, `assertAppVersion`) before anything runs.
 * `versionGate: false` for the routes an old build must still reach (`/api/config`).
 */
export function route(name: string, handler: (request: Request) => Promise<Response>, { versionGate = true }: { versionGate?: boolean } = {}) {
  return withSentry(name, async (request) => {
    try {
      if (versionGate) assertAppVersion(request);
      return await handler(request);
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      return Response.json({ error: { code: error.code, message: error.message } }, { status: error.status });
    }
  });
}

/**
 * The biggest request body any route accepts (the largest legitimate one, Apple's attestation, is
 * ~20 KB). Bigger ones are refused before parsing (security review, 2026-11-16).
 */
export const MAX_BODY_BYTES = 64 * 1024;

/** The request body, checked against `schema`. Field names are reported, never the values. */
export async function readBody<T extends z.ZodType>(request: Request, schema: T): Promise<z.output<T>> {
  const declared = Number(request.headers.get('content-length') ?? 0);
  if (declared > MAX_BODY_BYTES) throw new ApiError(413, 'too_large', 'The request is too large.');
  let body: unknown;
  try {
    const text = await request.text();
    if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) throw new ApiError(413, 'too_large', 'The request is too large.');
    body = JSON.parse(text);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(400, 'invalid_json', 'The request body is not valid JSON.');
  }
  const result = schema.safeParse(body);
  if (!result.success) {
    const fields = [...new Set(result.error.issues.map((issue) => issue.path.join('.') || 'body'))].join(', ');
    throw new ApiError(400, 'invalid_request', `Invalid fields: ${fields}`);
  }
  return result.data;
}

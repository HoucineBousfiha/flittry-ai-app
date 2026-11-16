import { deferTask } from 'expo-server';
import type { z } from 'zod';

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

export function route(name: string, handler: (request: Request) => Promise<Response>) {
  return withSentry(name, async (request) => {
    try {
      return await handler(request);
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      return Response.json({ error: { code: error.code, message: error.message } }, { status: error.status });
    }
  });
}

/** The request body, checked against `schema`. Field names are reported, never the values. */
export async function readBody<T extends z.ZodType>(request: Request, schema: T): Promise<z.output<T>> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw new ApiError(400, 'invalid_json', 'The request body is not valid JSON.');
  }
  const result = schema.safeParse(body);
  if (!result.success) {
    const fields = [...new Set(result.error.issues.map((issue) => issue.path.join('.') || 'body'))].join(', ');
    throw new ApiError(400, 'invalid_request', `Invalid fields: ${fields}`);
  }
  return result.data;
}

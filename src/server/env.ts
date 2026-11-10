import { z } from 'zod';

/** An empty line in `.env` counts as not set. */
const optional = z.preprocess((value) => (value === '' ? undefined : value), z.string().optional());

const schema = z.object({
  DATABASE_URL: optional,
  OPENAI_API_KEY: optional,
  CLERK_SECRET_KEY: optional,
  CLERK_WEBHOOK_SIGNING_SECRET: optional,
  /** Optional: only if "enhanced push security" is turned on in the Expo project. */
  EXPO_ACCESS_TOKEN: optional,
  SENTRY_DSN: optional,
  SENTRY_ENVIRONMENT: z.preprocess((value) => value || undefined, z.string().default('development')),
});

let parsed: z.infer<typeof schema> | undefined;

/** Environment for API routes only (secrets). For the app, see `src/lib/env.ts`. */
export function serverEnv() {
  parsed ??= schema.parse(process.env);
  return parsed;
}

/** The value of a setting a feature can't work without. */
export function required(name: 'DATABASE_URL' | 'OPENAI_API_KEY' | 'CLERK_SECRET_KEY' | 'CLERK_WEBHOOK_SIGNING_SECRET'): string {
  const value = serverEnv()[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

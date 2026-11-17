import * as account from './routes/account';
import * as accountLink from './routes/account/link';
import * as accountPassword from './routes/account/password';
import * as attest from './routes/attest';
import * as attestChallenge from './routes/attest/challenge';
import * as config from './routes/config';
import * as guest from './routes/guest';
import * as inngest from './routes/inngest';
import * as moods from './routes/moods';
import * as moodsCheck from './routes/moods/check';
import * as notifications from './routes/notifications';
import * as onboarding from './routes/onboarding';
import * as onboardingGlowUp from './routes/onboarding/glow-up';
import * as onboardingRecap from './routes/onboarding/recap';
import * as plan from './routes/plan';
import * as profile from './routes/profile';
import * as pushTest from './routes/push-test';
import * as pushToken from './routes/push-token';
import * as replies from './routes/replies';
import * as textTools from './routes/text-tools';
import * as translate from './routes/translate';
import * as webhooksClerk from './routes/webhooks/clerk';
import * as webhooksRevenuecat from './routes/webhooks/revenuecat';

export const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const;
export type Method = (typeof METHODS)[number];
type Handler = (request: Request) => Response | Promise<Response>;
type RouteModule = Partial<Record<Method, Handler>> & Record<string, unknown>;

/**
 * Every API route, by path. The handlers live in `src/server/routes/` (one file per path, the same
 * layout the old `src/app/api/**\/*+api.ts` files had) and are served by the single catch-all route
 * `src/app/api/[...path]+api.ts`.
 *
 * Why one route: Expo bundles each `+api.ts` file on its own, each with its own copy of every library
 * (OpenAI, Clerk, Sentry, Inngest, the database…). With 23 files the server was ~159 MB, far past what
 * EAS Hosting (Cloudflare Workers) can start ("Script startup exceeded CPU time limit"). One route =
 * one copy. `router.test.ts` checks every file in `routes/` is listed here.
 */
export const ROUTES: Record<string, RouteModule> = {
  '/api/account': account,
  '/api/account/link': accountLink,
  '/api/account/password': accountPassword,
  '/api/attest': attest,
  '/api/attest/challenge': attestChallenge,
  '/api/config': config,
  '/api/guest': guest,
  '/api/inngest': inngest,
  '/api/moods': moods,
  '/api/moods/check': moodsCheck,
  '/api/notifications': notifications,
  '/api/onboarding': onboarding,
  '/api/onboarding/glow-up': onboardingGlowUp,
  '/api/onboarding/recap': onboardingRecap,
  '/api/plan': plan,
  '/api/profile': profile,
  '/api/push-test': pushTest,
  '/api/push-token': pushToken,
  '/api/replies': replies,
  '/api/text-tools': textTools,
  '/api/translate': translate,
  '/api/webhooks/clerk': webhooksClerk,
  '/api/webhooks/revenuecat': webhooksRevenuecat,
};

const error = (status: number, code: string, message: string, headers?: Record<string, string>) =>
  Response.json({ error: { code, message } }, { status, headers });

/** The HTTP methods a route answers. */
export const methodsOf = (module: RouteModule): Method[] => METHODS.filter((method) => typeof module[method] === 'function');

/** Sends a request to its route's handler: 404 for an unknown path, 405 for a method the route doesn't answer. */
export async function dispatch(request: Request): Promise<Response> {
  const path = new URL(request.url).pathname.replace(/\/+$/, '') || '/';
  const module = ROUTES[path];
  if (!module) return error(404, 'not_found', 'Not found.');
  const handler = module[request.method as Method];
  if (typeof handler !== 'function') return error(405, 'method_not_allowed', 'Method not allowed.', { Allow: methodsOf(module).join(', ') });
  return handler(request);
}

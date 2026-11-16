import * as Sentry from "@sentry/node";
import { deferTask } from "expo-server";

import { serverEnv } from "./env";

/**
 * Sentry for the backend API routes (project: imhcndev/flittry-ai-server).
 *
 * Expo API routes have no single server entry file, so Sentry starts lazily on
 * the first request and every route is wrapped with `withSentry`.
 *
 * Privacy: no request bodies, cookies, IPs, or AI prompt/reply text are sent.
 */
/**
 * Set on `globalThis`, not in this module: in development Expo bundles each API route on its own,
 * so every route (and every reload of one) gets its own copy of this file, all in the same Node
 * process. With a module-level flag each copy called `Sentry.init()` again, and every init adds
 * process and HTTP listeners that are never removed: memory grew until the dev server died
 * ("JavaScript heap out of memory", 2026-11-15).
 */
const STARTED = Symbol.for("flittry.sentry.started");

export function ensureSentry() {
  const process = globalThis as typeof globalThis & { [STARTED]?: boolean };
  if (process[STARTED] || Sentry.isInitialized()) return;
  process[STARTED] = true;

  const { SENTRY_DSN: dsn, SENTRY_ENVIRONMENT: environment } = serverEnv();
  Sentry.init({
    dsn,
    enabled: Boolean(dsn),
    environment,
    tracesSampleRate: environment === "production" ? 0.2 : 1.0,
    // Don't send the machine's hostname/LAN address, and never infer IP or location.
    serverName: "flittry-api",
    initialScope: { user: { ip_address: null } },
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: { request: { allow: ["user-agent", "content-type"] }, response: false },
      httpBodies: [],
      urlQueryParams: false,
      // AI spans keep model, tokens, latency and cost, never message text.
      genAI: { inputs: false, outputs: false },
    },
    beforeSend(event) {
      if (event.request) {
        delete event.request.data;
        delete event.request.cookies;
        delete event.request.query_string;
      }
      return event;
    },
  });
}

type Handler = (request: Request) => Response | Promise<Response>;

/**
 * Wrap an API route handler: one server transaction per request (continuing
 * the app's trace), errors captured, and a generic 500 instead of a crash.
 *
 *   export const POST = withSentry("/api/replies", async (req) => { ... });
 */
export function withSentry(route: string, handler: Handler): Handler {
  return (request) => {
    ensureSentry();
    flushAfterResponse();
    return Sentry.withIsolationScope(() =>
      Sentry.continueTrace(
        {
          sentryTrace: request.headers.get("sentry-trace") ?? undefined,
          baggage: request.headers.get("baggage") ?? undefined,
        },
        () =>
          Sentry.startSpan(
            {
              name: `${request.method} ${route}`,
              op: "http.server",
              forceTransaction: true,
              attributes: { "http.request.method": request.method, "http.route": route },
            },
            async (span) => {
              try {
                const response = await handler(request);
                span.setAttribute("http.response.status_code", response.status);
                return response;
              } catch (error) {
                Sentry.captureException(error);
                span.setStatus({ code: 2, message: "internal_error" });
                span.setAttribute("http.response.status_code", 500);
                return Response.json({ error: { code: "internal_error", message: "Something went wrong." } }, { status: 500 });
              }
            },
          ),
      ),
    );
  };
}

/**
 * On EAS Hosting a request can stop as soon as its response is sent, before Sentry has sent the
 * error or the trace: they would be lost. The flush runs after the response (the user doesn't wait
 * for it) and the host keeps the request alive until it ends (security review, 2026-11-16). Where
 * the runtime can't defer (local development, tests) the server keeps running anyway: nothing to do.
 */
function flushAfterResponse() {
  try {
    deferTask(() => Sentry.flush(2000));
  } catch {
    // Not supported here.
  }
}

export { Sentry };

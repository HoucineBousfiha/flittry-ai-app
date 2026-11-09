import * as Sentry from "@sentry/node";

import { serverEnv } from "./env";

/**
 * Sentry for the backend API routes (project: imhcndev/flittry-ai-server).
 *
 * Expo API routes have no single server entry file, so Sentry starts lazily on
 * the first request and every route is wrapped with `withSentry`.
 *
 * Privacy: no request bodies, cookies, IPs, or AI prompt/reply text are sent.
 */
let started = false;

export function ensureSentry() {
  if (started) return;
  started = true;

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

export { Sentry };

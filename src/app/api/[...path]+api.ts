import { dispatch } from '@/server/router';

/**
 * The only API route file: every `/api/...` request is sent to its handler in `src/server/routes/`
 * by `src/server/router.ts`. One file means one server bundle, small enough for EAS Hosting (the
 * old 23 files made ~159 MB). The addresses the app, the keyboard, Inngest and the webhooks call
 * didn't change.
 */
export const GET = dispatch;
export const POST = dispatch;
export const PUT = dispatch;
export const PATCH = dispatch;
export const DELETE = dispatch;

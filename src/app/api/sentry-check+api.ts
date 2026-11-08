// TEMPORARY: verifies the Sentry backend setup. Delete after verification.
import { withSentry } from "@/server/sentry";

export const GET = withSentry("/api/sentry-check", async () => {
  throw new Error("Flittry Sentry backend check: verification error");
});

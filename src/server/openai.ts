import OpenAI from "openai";

import { required } from "./env";
import { ensureSentry, Sentry } from "./sentry";

ensureSentry();

/**
 * The only OpenAI client the backend should use.
 *
 * Wrapped with Sentry so every call shows up in Sentry's AI Agents views with
 * model, token usage, latency and cost. Prompt and reply text are NOT recorded
 * (Flittry never saves messages).
 *
 * Call `Sentry.setUser({ id })` in the request before AI calls so cost can be
 * broken down per user.
 */
export const openai = Sentry.instrumentOpenAiClient(
  new OpenAI({ apiKey: required("OPENAI_API_KEY") }),
  { recordInputs: false, recordOutputs: false },
);

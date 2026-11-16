import OpenAI from "openai";
import { parseResponse } from "openai/lib/ResponsesParser";

import { required } from "./env";
import { ensureSentry, Sentry } from "./sentry";

/**
 * The model behind every AI feature (mood replies, rewrite, shorten, expand, translate, custom mood
 * previews, the onboarding recap and glow-up). One constant, so it can be swapped (PLAN.md →
 * Decisions → AI model). Fallback if Luna's replies feel flat: `gpt-6.1-terra` for mood replies.
 */
export const AI_MODEL = "gpt-6-luna";

/**
 * The keyboard's mood replies only: Luna's replies read too much like an AI (Houcine, 2026-11-15),
 * so they use the fallback named in PLAN.md → Decisions → AI model (~10× Luna's price). Luna keeps
 * everything else. Swap back here if the cost doesn't hold.
 */
export const REPLIES_MODEL = "gpt-6.1-terra";

/** OpenAI's processing tier: "default", or "priority" (faster answers, a higher price per token). */
export type ServiceTier = "default" | "priority";

/**
 * The keyboard's mood replies: priority (Houcine, 2026-11-16), because the user is watching the
 * keyboard. Same model and replies, measured 5.2 s → 3.8 s on average (writing + moderation).
 * Everything else stays on "default".
 */
export const REPLIES_SERVICE_TIER: ServiceTier = "priority";

/** Thinking off: answers start at once, and it's the cheapest. */
export const AI_REASONING = { effort: "none" } as const;

/** Checks what the model wrote before the app shows it. */
export const MODERATION_MODEL = "omni-moderation-latest";

let client: OpenAI | undefined;
/** Where the process-wide client lives (`getOpenAI`). */
const OPENAI_CLIENT = Symbol.for("flittry.openai.client");

/**
 * The only OpenAI client the backend should use, made on first use (so code that never calls the AI,
 * like tests, doesn't need the key).
 *
 * Wrapped with Sentry so every call shows up in Sentry's AI Agents views with
 * model, token usage, latency and cost. Prompt and reply text are NOT recorded
 * (Flittry never saves messages).
 *
 * Call `Sentry.setUser({ id })` in the request before AI calls so cost can be
 * broken down per user.
 */
export function getOpenAI(): OpenAI {
  if (!client) {
    // One client for the whole process: in development every API route has its own copy of this
    // file (see `ensureSentry`), and each would make (and on reload, leak) its own client.
    const shared = globalThis as typeof globalThis & { [OPENAI_CLIENT]?: OpenAI };
    if (!shared[OPENAI_CLIENT]) {
      ensureSentry();
      const raw = new OpenAI({ apiKey: required("OPENAI_API_KEY") });
      const traced = Sentry.instrumentOpenAiClient(raw, { recordInputs: false, recordOutputs: false });
      // Sentry tracks `responses.create`, not `responses.parse` (which Flittry uses everywhere): the
      // SDK's parse() calls create on the unwrapped client, so every call reached Sentry as a bare
      // HTTP request, without model, tokens or cost (found 2026-11-15). parse() now goes through the
      // tracked create, then reads the JSON exactly like the SDK does (`parseResponse`, the format
      // taken from the request's `text.format`).
      raw.responses.parse = (async (body: Parameters<typeof raw.responses.create>[0], options?: Parameters<typeof raw.responses.create>[1]) =>
        parseResponse((await traced.responses.create({ ...body, stream: false }, options)) as OpenAI.Responses.Response, body as never)) as unknown as typeof raw.responses.parse;
      shared[OPENAI_CLIENT] = traced;
    }
    client = shared[OPENAI_CLIENT];
  }
  return client;
}

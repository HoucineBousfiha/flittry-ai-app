import { useEffect, useState } from 'react';

import { AI_RECAP_KEY } from '@/components/onboarding/answers';
import type { Answers } from '@/components/onboarding/recap';
import { getLanguage } from '@/i18n';
import { getAiConsent, hasAiConsent } from '@/lib/aiConsent';
import { postAi } from '@/lib/backend';
import type { MoodId } from '@/theme';
import { Settings } from '@/lib/settings';

/**
 * What Flittry writes with AI during onboarding, after the AI consent screen (the backend's
 * `src/server/onboardingAi.ts`):
 * - the recap on "This is you, texting" and a tagline per persona card (`requestRecap`, `useRecap`);
 * - the glow-up screen's rewrites (`requestGlowUp`).
 *
 * Nothing is asked without consent. Whatever fails, is offline or comes too late leaves the screen
 * on its own on-device text. The name never leaves the phone: the AI may write `{name}`, filled in
 * here (`fillName`). The recap is kept on the phone (for resuming, and the persona cards) and
 * forgotten with the answers (`resetOnboarding`).
 */

export type Recap = {
  /** One sentence; `**bold**` key phrases; may contain `{name}`. */
  headline: string;
  lines: { chats: string; hardest: string; tricky: string; style: string };
  /** The persona's name made personal ("The 2 AM Overthinker"): the card's big title. */
  personaTitle: string;
  taglines: Record<MoodId, string>;
};

export type MoodRewrites = Record<MoodId, string>;

/** How long "This is you, texting" waits for the AI before showing its own text (the AI takes ~3–3.6 s). */
const RECAP_WAIT_MS = 5000;
/** A request started early (from Texting style) may finish after the screen gave up: it's still kept for the persona cards. */
const REQUEST_MS = 10000;

/** What the backend receives (see `recapBody`). Never the name. */
function recapInput(a: Answers) {
  return {
    appLanguage: getLanguage(),
    gender: a.gender,
    isAdult: a.adult,
    writingLanguages: a.languages,
    hasName: !!a.name.trim(),
    chats: a.chats,
    hardest: a.hardest,
    tricky: a.tricky ?? 'overthink',
    overthinking: a.overthinking,
    textingStyle: a.style,
  };
}

/**
 * The same answers give the same recap: a changed answer asks again. `v` changes when the recap's
 * shape does (v2: the persona title), so a recap saved by an older build is written again.
 */
const keyFor = (input: unknown) => JSON.stringify({ v: 2, input });

type Saved = { key: string; recap: Recap };

/** Read each time (synchronous and cheap), so `resetOnboarding` clearing it takes effect at once. */
function loadSaved(): Saved | null {
  try {
    const raw: unknown = Settings.get(AI_RECAP_KEY);
    return typeof raw === 'string' && raw ? (JSON.parse(raw) as Saved) : null;
  } catch {
    return null;
  }
}

const inflight = new Map<string, Promise<unknown>>();

/** The recap written for these answers, if there is one (and consent still stands). */
export function savedRecap(a: Answers): Recap | null {
  const saved = loadSaved();
  return hasAiConsent() && saved?.key === keyFor(recapInput(a)) ? saved.recap : null;
}

/** One request per key at a time; null on any failure. */
function once<T>(key: string, run: (signal: AbortSignal) => Promise<T>): Promise<T | null> {
  const running = inflight.get(key) as Promise<T | null> | undefined;
  if (running) return running;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_MS);
  const request = run(controller.signal)
    .catch(() => null)
    .finally(() => {
      clearTimeout(timer);
      inflight.delete(key);
    });
  inflight.set(key, request);
  return request;
}

/**
 * Asks for the recap (or returns the one already written for these answers). Safe to call early:
 * Texting style starts it so it's often ready when "This is you, texting" opens.
 */
export function requestRecap(a: Answers): Promise<Recap | null> {
  if (!hasAiConsent()) return Promise.resolve(null);
  const input = recapInput(a);
  const key = keyFor(input);
  const saved = loadSaved();
  if (saved?.key === key) return Promise.resolve(saved.recap);
  return once(`recap:${key}`, async (signal) => {
    const recap = await postAi<Recap>('/api/onboarding/recap', { ...input, aiConsent: getAiConsent() }, signal);
    Settings.set({ [AI_RECAP_KEY]: JSON.stringify({ key, recap } satisfies Saved) });
    return recap;
  });
}

/**
 * The recap for "This is you, texting": `waiting` while the AI writes (up to 5 s), then `done`
 * with the AI's recap, or null for the screen's own text. A late answer never swaps the text shown.
 */
export function useRecap(a: Answers): { waiting: boolean; recap: Recap | null } {
  const [state, setState] = useState(() => {
    const recap = savedRecap(a);
    return { waiting: !recap && hasAiConsent(), recap };
  });

  useEffect(() => {
    if (!state.waiting) return;
    let settled = false;
    const settle = (recap: Recap | null) => {
      if (settled) return;
      settled = true;
      setState({ waiting: false, recap });
    };
    const timer = setTimeout(() => settle(null), RECAP_WAIT_MS);
    requestRecap(a).then(settle);
    return () => {
      settled = true;
      clearTimeout(timer);
    };
    // Once per visit: the answers can't change while the screen is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return state;
}

/** Fills in the name the AI left as `{name}` (the headline only uses it when there is one). */
export const fillName = (text: string, name: string) => text.replaceAll('{name}', name.trim());

const glowUps = new Map<string, MoodRewrites[]>();

/** The glow-up's sample texts rewritten in each mood by the AI, or null (the screen keeps its own). */
export function requestGlowUp(texts: string[], a: Answers): Promise<MoodRewrites[] | null> {
  if (!hasAiConsent()) return Promise.resolve(null);
  const input = { appLanguage: getLanguage(), gender: a.gender, isAdult: a.adult, writingLanguages: a.languages, texts };
  const key = keyFor(input);
  const done = glowUps.get(key);
  if (done) return Promise.resolve(done);
  return once(`glow-up:${key}`, async (signal) => {
    const { rewrites } = await postAi<{ rewrites: MoodRewrites[] }>('/api/onboarding/glow-up', { ...input, aiConsent: getAiConsent() }, signal);
    glowUps.set(key, rewrites);
    return rewrites;
  });
}

/**
 * The recap for the Flittry cards (persona screen, Your Flittry cards): the saved one at once, else
 * asked for (with consent) and filled in when it arrives, however late. Null: the cards' own text.
 */
export function useCardRecap(a: Answers): Recap | null {
  const key = keyFor(recapInput(a));
  const [state, setState] = useState(() => ({ key, recap: savedRecap(a) }));
  const recap = state.key === key ? state.recap : savedRecap(a);

  useEffect(() => {
    if (recap) return;
    let live = true;
    requestRecap(a).then((written) => {
      if (live && written) setState({ key, recap: written });
    });
    return () => {
      live = false;
    };
    // Asked again only when the answers change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, !!recap]);

  return recap;
}

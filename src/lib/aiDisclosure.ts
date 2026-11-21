/**
 * Flittry's AI disclosure (App Store guidelines 5.1.1(i) and 5.1.2(i)): before any personal data
 * goes to a third-party AI service, the user is told what is sent, to whom, and agrees.
 *
 * Shared by the app, the backend and (by hand) the keyboard: no React Native imports here.
 *
 * Bump `AI_CONSENT_VERSION` whenever what we send or who we send it to changes in a way that
 * matters (a new provider, a new kind of data): everyone is asked again. Keep it in step with
 * `AiConsent.version` in `targets/keyboard/SharedStore.swift`, the text in the i18n files
 * (`aiConsent`), the keyboard's (`KeyboardStrings`) and the website's privacy policy (`#ai`).
 */
export const AI_CONSENT_VERSION = 1;

/** Who receives the data. Named in every disclosure. */
export const AI_PROVIDER = 'OpenAI';

/**
 * What the backend may send to the provider, and nothing else (the disclosure lists exactly this):
 * - the message the user pasted or typed for Flittry, and the text they asked to rewrite or translate;
 * - the mood picked, and the user's own mood's traits and note when one is used;
 * - the settings that shape the reply: writing languages, gender (for grammar), texting style, spice level;
 * - with Chat Memory on (Flittry Plus, its own explainer when turned on): the user's recent
 *   conversations as their iPhone keeps them (the messages they pasted, the replies they picked, a
 *   short summary), with each reply request;
 * - during onboarding, the answers (who they text, what's hardest, tricky-text habit, overthinking,
 *   18+, and whether a name was given, never the name), for the recap, card taglines and glow-up.
 * Never: the name, email, account or device identifiers, IP address (the request comes from our
 * server), contacts, or anything typed on the keys.
 */
export const AI_SENT_FIELDS = ['message', 'mood', 'customMood', 'writingLanguages', 'gender', 'textingStyle', 'spiceLevel', 'chatMemory', 'onboardingAnswers'] as const;

/** A decision: agreed or not, to which version of the disclosure, and when (ms, device clock). */
export type AiConsentRecord = { given: boolean; version: number; at: number };

/** Agreed to the current disclosure. */
export const isAiConsentValid = (record: AiConsentRecord | null | undefined) => !!record && record.given && record.version === AI_CONSENT_VERSION;

/** The newest of several decisions (the app's and the keyboard's), or null. */
export function newestAiConsent(...records: (AiConsentRecord | null | undefined)[]): AiConsentRecord | null {
  return records.reduce<AiConsentRecord | null>((best, r) => (r && (!best || r.at > best.at) ? r : best), null);
}

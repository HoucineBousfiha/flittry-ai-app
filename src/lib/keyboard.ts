import { requireOptionalNativeModule } from 'expo';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { getAnswers, getSpiceAt, isOnboardingDone, saveAnswers, subscribeAnswers } from '@/components/onboarding/answers';
import { LANGUAGES, MAX_LANGUAGES } from '@/components/onboarding/languages';
import type { Answers } from '@/components/onboarding/recap';
import { chosenMood } from '@/components/onboarding/recap';
import { getLanguage, subscribeLanguage } from '@/i18n';
import { adoptAiConsentIfNewer, getAiConsent, subscribeAiConsent } from '@/lib/aiConsent';
import type { AiConsentRecord } from '@/lib/aiDisclosure';
import { getCustomMoods, subscribeCustomMoods } from '@/lib/customMoods';
import { adoptSpaceBarIfNewer, getSpaceBarMoods, subscribeSpaceBar, type SpaceBarMoods } from '@/lib/spaceBarMoods';
import { SPICE_LEVELS, type SpiceLevel } from '@/lib/answerOptions';
import { crashReportsOn, subscribeCrashReports } from '@/lib/crashReports';
import { adoptKeyboardChatMemory, getChatMemory, subscribeChatMemory } from '@/lib/chatMemory';
import { getPlan, subscribePlan } from '@/lib/purchases';
import { env } from '@/lib/env';
import { Settings } from '@/lib/settings';

/**
 * The bridge between the app and the Flittry keyboard extension (`modules/flittry-bridge`).
 *
 * Both share an App Group (`group.<bundle id>`, in app.json and the keyboard target):
 * - the app writes the settings the keyboard needs (this file);
 * - the guest token sits in the Keychain under the same group (`src/lib/backend.ts`);
 * - the keyboard reports when it opens and whether it has Full Access.
 * The keyboard reads them in `targets/keyboard/SharedStore.swift`.
 */
type NativeBridge = {
  appGroup: string;
  setSettings(json: string): boolean;
  getSettings(): string | null;
  /** Missing in builds made before it. */
  getKeyboardSpaceBar?(): string | null;
  /** The AI consent decision made in the keyboard (JSON `AiConsentRecord`). Missing in older builds. */
  getKeyboardAiConsent?(): string | null;
  /** Sassy's spice picked in the keyboard (JSON `{ level, at }`). Missing in older builds. */
  getKeyboardSpice?(): string | null;
  getKeyboardEdits?(): string | null;
  /** Chat Memory's saved conversations (JSON), shared with the keyboard. Missing in older builds. */
  getChatMemory?(): string | null;
  setChatMemory?(json: string | null): boolean;
  getStatus(): { added: boolean; fullAccess?: boolean; lastOpenedAt?: number };
};

/** Missing on web (API routes) and in development builds made before the module existed. */
const bridge = requireOptionalNativeModule<NativeBridge>('FlittryBridge');

/** The App Group, also used as the Keychain access group. Null when this build can't share. */
export const SHARED_GROUP: string | null = bridge?.appGroup ?? null;

/** What the keyboard reads. Bump `v` when a field changes meaning. */
export type KeyboardSettings = {
  v: 1;
  appLanguage: string;
  /** Codes, the first is the main one. */
  writingLanguages: string[];
  defaultMood: string;
  adult: boolean;
  /** The texting style (laugh, emojis, length, vibe): shown and changeable in the keyboard's Settings panel. */
  textingStyle: Answers['style'];
  spice: string;
  name: string | null;
  gender: string | null;
  onboardingDone: boolean;
  /** Public Sentry DSN (not a secret), for reports sent from the keyboard. Null without Sentry. */
  sentryDsn: string | null;
  /** Settings → Privacy & data → Crash reports: the keyboard's crash reports follow it. */
  crashReports: boolean;
  environment: 'development' | 'production';
  /**
   * The account's own moods (newest first; empty for guests), for the keyboard's Moods panel:
   * what it shows and picks. Its face is one of the 96 bundled in the keyboard
   * (`scripts/make-keyboard-faces.py`); null: the Flittry mascot it's built on.
   */
  customMoods: { id: string; name: string; mascot: string; face: string | null; locked: boolean }[];
  /** The space bar's moods in order (`src/lib/spaceBarMoods.ts`); null: the default five. */
  spaceBarMoods: SpaceBarMoods | null;
  /**
   * The AI consent decision made in the app (`src/lib/aiConsent.ts`); null: never asked. The
   * keyboard sends nothing to the AI unless the newest decision (this or its own) agreed to the
   * current version.
   */
  aiConsent: AiConsentRecord | null;
  /**
   * Flittry's server, where the keyboard asks for its AI replies (`targets/keyboard/RepliesClient.swift`).
   * In development, the Mac's dev server; null until a production host is set.
   */
  apiUrl: string | null;
  /** When the spice level last changed in the app (ms); the keyboard's own pick wins if newer. */
  spiceAt: number;
  /** Flittry Plus as the app knows it; null until the store or the backend answered. */
  plus: boolean | null;
  /** Chat Memory's switch (`src/lib/chatMemory.ts`); the keyboard's own wins if newer. */
  chatMemory: { on: boolean; at: number };
  /** "Forget my conversations" (ms): the keyboard deletes the conversations saved before. */
  chatMemoryClearedAt: number;
  /** When this was written, in ms. */
  at: number;
};

export function keyboardSettings(): KeyboardSettings {
  const a = getAnswers();
  return {
    v: 1,
    appLanguage: getLanguage(),
    writingLanguages: a.languages.length ? a.languages : [getLanguage()],
    defaultMood: chosenMood(a),
    adult: a.adult,
    spice: a.spice,
    textingStyle: a.style,
    name: a.name || null,
    gender: a.gender,
    onboardingDone: isOnboardingDone(),
    sentryDsn: env.sentryDsn ?? null,
    crashReports: crashReportsOn(),
    environment: __DEV__ ? 'development' : 'production',
    customMoods: getCustomMoods().map(({ id, name, mascot, face, locked }) => ({ id, name, mascot, face, locked })),
    spaceBarMoods: getSpaceBarMoods(),
    aiConsent: getAiConsent(),
    apiUrl: env.apiUrl || null,
    spiceAt: getSpiceAt(),
    plus: getPlan().known ? getPlan().plus : null,
    chatMemory: { on: getChatMemory().on, at: getChatMemory().at },
    chatMemoryClearedAt: getChatMemory().clearedAt,
    at: Date.now(),
  };
}

/** Writes the current settings for the keyboard. False when this build can't share. */
export function shareSettingsWithKeyboard(): boolean {
  if (!bridge) return false;
  try {
    return bridge.setSettings(JSON.stringify(keyboardSettings()));
  } catch {
    return false;
  }
}

/**
 * Keeps the keyboard's copy of the settings up to date: now, whenever an answer or the app language
 * changes, and on each return to the app. Returns a function that stops it.
 */
export function startKeyboardSync({ onSpiceAdopted }: { onSpiceAdopted?: () => void } = {}): () => void {
  if (!bridge) return () => {};
  const stopAnswers = subscribeAnswers(shareSettingsWithKeyboard);
  const stopLanguage = subscribeLanguage(shareSettingsWithKeyboard);
  const stopMoods = subscribeCustomMoods(shareSettingsWithKeyboard);
  const stopSpaceBar = subscribeSpaceBar(shareSettingsWithKeyboard);
  const stopConsent = subscribeAiConsent(shareSettingsWithKeyboard);
  const stopCrashReports = subscribeCrashReports(shareSettingsWithKeyboard);
  const stopChatMemory = subscribeChatMemory(shareSettingsWithKeyboard);
  // Plus known or changed: the keyboard offers Chat Memory (or forgets the conversations).
  let lastPlus = getPlan().known ? getPlan().plus : null;
  const stopPlan = subscribePlan(() => {
    const plus = getPlan().known ? getPlan().plus : null;
    if (plus === lastPlus) return;
    lastPlus = plus;
    shareSettingsWithKeyboard();
  });
  // What changed in the keyboard first: the space bar's order, the AI consent (adopting either
  // shares the settings again).
  const adoptFromKeyboard = () => {
    const consent = adoptAiConsentIfNewer(readKeyboardAiConsent());
    const spice = adoptKeyboardSpiceIfNewer();
    // Writing languages or texting style changed in the keyboard's Settings panel.
    const edits = adoptKeyboardEditsIfNewer();
    if (spice || edits) onSpiceAdopted?.();
    return adoptSpaceBarIfNewer(readKeyboardSpaceBar()) || consent || spice || edits;
  };
  if (!adoptFromKeyboard()) shareSettingsWithKeyboard();
  const appState = AppState.addEventListener('change', (state) => {
    if (state === 'active' && !adoptFromKeyboard()) shareSettingsWithKeyboard();
  });
  return () => {
    stopAnswers();
    stopLanguage();
    stopMoods();
    stopSpaceBar();
    stopConsent();
    stopCrashReports();
    stopChatMemory();
    stopPlan();
    appState.remove();
  };
}

const EDITS_ADOPTED_KEY = 'flittry.keyboardEditsAdopted';

/**
 * Takes the writing languages and texting style changed in the keyboard's Settings panel, once
 * (each change has its time; one already taken isn't taken again, so a later change in the app
 * wins). True when something changed (the settings are then shared again by the change).
 */
function adoptKeyboardEditsIfNewer(): boolean {
  let edits: { writingLanguages?: unknown; textingStyle?: unknown; chatMemory?: unknown; at?: unknown };
  try {
    const json = bridge?.getKeyboardEdits?.();
    if (!json) return false;
    edits = JSON.parse(json);
  } catch {
    return false;
  }
  const at = typeof edits.at === 'number' ? edits.at : 0;
  const adopted = Number(Settings.get(EDITS_ADOPTED_KEY)) || 0;
  if (!at || at <= adopted) return false;
  Settings.set({ [EDITS_ADOPTED_KEY]: at });
  // Chat Memory turned on or off in the keyboard (its change shares the settings again).
  const chatMemory = adoptKeyboardChatMemory(edits.chatMemory, at);
  const patch: Partial<Answers> = {};
  const known = new Set(LANGUAGES.map((l) => l.code));
  if (Array.isArray(edits.writingLanguages)) {
    const codes = edits.writingLanguages.filter((c): c is string => typeof c === 'string' && known.has(c)).slice(0, MAX_LANGUAGES);
    if (codes.length) patch.languages = codes;
  }
  const st = edits.textingStyle as Answers['style'] | undefined;
  if (st && (st.laugh === 'haha' || st.laugh === 'lol') && typeof st.emojis === 'boolean' && (st.length === 'long' || st.length === 'short') && (st.vibe === 'sweet' || st.vibe === 'chaotic')) {
    patch.style = { laugh: st.laugh, emojis: st.emojis, length: st.length, vibe: st.vibe };
  }
  if (!Object.keys(patch).length) return chatMemory;
  saveAnswers(patch);
  return true;
}

/**
 * Takes Sassy's spice picked in the keyboard (the chips in its replies header) when it's newer than
 * the app's, for an adult. True when it changed (the settings were shared again by the change).
 */
function adoptKeyboardSpiceIfNewer(): boolean {
  const picked = readKeyboardSpice();
  const a = getAnswers();
  if (!picked || !a.adult || picked.at <= getSpiceAt()) return false;
  if (picked.level === a.spice) return false;
  saveAnswers({ spice: picked.level }, { spiceAt: picked.at });
  return true;
}

/** Sassy's spice as last picked in the keyboard, or null. */
export function readKeyboardSpice(): { level: SpiceLevel; at: number } | null {
  try {
    const json = bridge?.getKeyboardSpice?.();
    if (!json) return null;
    const r = JSON.parse(json) as { level: unknown; at: unknown };
    return typeof r.at === 'number' && SPICE_LEVELS.includes(r.level as SpiceLevel) ? { level: r.level as SpiceLevel, at: r.at } : null;
  } catch {
    return null;
  }
}

/** Chat Memory's saved conversations as JSON (the keyboard's and the app's), or null. */
export function readSharedChats(): string | null {
  try {
    return bridge?.getChatMemory?.() ?? null;
  } catch {
    return null;
  }
}

/** Saves Chat Memory's conversations for the keyboard and the app. False when this build can't share. */
export function writeSharedChats(json: string | null): boolean {
  try {
    return bridge?.setChatMemory?.(json) ?? false;
  } catch {
    return false;
  }
}

/** The space bar's moods as last changed in the keyboard, or null. */
export function readKeyboardSpaceBar(): SpaceBarMoods | null {
  try {
    const json = bridge?.getKeyboardSpaceBar?.();
    return json ? (JSON.parse(json) as SpaceBarMoods) : null;
  } catch {
    return null;
  }
}

/** The AI consent decision as last made in the keyboard, or null. */
export function readKeyboardAiConsent(): AiConsentRecord | null {
  try {
    const json = bridge?.getKeyboardAiConsent?.();
    if (!json) return null;
    const r = JSON.parse(json) as AiConsentRecord;
    return typeof r.given === 'boolean' && typeof r.version === 'number' && typeof r.at === 'number' ? r : null;
  } catch {
    return null;
  }
}

export type KeyboardStatus = {
  /** False when this build has no bridge: the status is unknown, not "off". */
  known: boolean;
  /** The Flittry keyboard is added in iOS Settings → Keyboards. */
  added: boolean;
  /**
   * What the keyboard last reported: true once it opened with Full Access. Null when unknown
   * (never opened with Full Access). It can stay true for a while after the user turns Full Access
   * off, because the keyboard can't write to the App Group without it.
   */
  fullAccess: boolean | null;
  /** When the keyboard last opened with Full Access, in ms. */
  lastOpenedAt: number | null;
};

const UNKNOWN: KeyboardStatus = { known: false, added: false, fullAccess: null, lastOpenedAt: null };

export function getKeyboardStatus(): KeyboardStatus {
  if (!bridge) return UNKNOWN;
  try {
    const s = bridge.getStatus();
    return { known: true, added: s.added, fullAccess: s.fullAccess ?? null, lastOpenedAt: s.lastOpenedAt ?? null };
  } catch {
    return UNKNOWN;
  }
}

const sameStatus = (a: KeyboardStatus, b: KeyboardStatus) =>
  a.known === b.known && a.added === b.added && a.fullAccess === b.fullAccess && a.lastOpenedAt === b.lastOpenedAt;

/**
 * The keyboard's status, read again each time the user comes back to the app (for example from
 * iOS Settings after adding the keyboard). With `poll`, also every second while on screen, to see
 * the keyboard open inside the app (a cheap synchronous read).
 */
export function useKeyboardStatus({ poll = false }: { poll?: boolean } = {}): KeyboardStatus {
  const [status, setStatus] = useState(getKeyboardStatus);
  useEffect(() => {
    const update = () => {
      const next = getKeyboardStatus();
      setStatus((prev) => (sameStatus(prev, next) ? prev : next));
    };
    update();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') update();
    });
    const timer = poll && bridge ? setInterval(update, 1000) : undefined;
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, [poll]);
  return status;
}

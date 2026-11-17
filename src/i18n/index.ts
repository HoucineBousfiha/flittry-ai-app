import { reloadAppAsync } from 'expo';
import { getLocales } from 'expo-localization';
import { useSyncExternalStore } from 'react';
import { I18nManager } from 'react-native';

import { ar } from './ar';
import { en, type Strings } from './en';
import { fr } from './fr';
import { Settings } from '@/lib/settings';

export type AppLanguage = 'en' | 'fr' | 'ar';

/** The languages the app is translated into, each written in its own language. */
export const APP_LANGUAGES: { code: AppLanguage; native: string }[] = [
  { code: 'en', native: 'English' },
  { code: 'fr', native: 'Français' },
  { code: 'ar', native: 'العربية' },
];

const DICTIONARIES: Record<AppLanguage, Strings> = { en, fr, ar };

/** Saved with iOS `Settings`: read synchronously, so the very first frame is in the right language. */
const LANGUAGE_KEY = 'flittry.appLanguage';
const SKIP_SPLASH_KEY = 'flittry.skipSplash';
const REOPEN_SETTINGS_KEY = 'flittry.reopenSettings';

const isAppLanguage = (code: unknown): code is AppLanguage => code === 'en' || code === 'fr' || code === 'ar';

/** The saved choice, else the first supported language in the device's list, else English. */
function startingLanguage(): AppLanguage {
  const saved: unknown = Settings.get(LANGUAGE_KEY);
  if (isAppLanguage(saved)) return saved;
  return getLocales().map((l) => l.languageCode).find(isAppLanguage) ?? 'en';
}

let language = startingLanguage();
const listeners = new Set<() => void>();

/**
 * Fixed for this launch: moving to or from Arabic restarts the app, because the layout direction
 * and the fonts are only applied at startup.
 */
export const isArabicLaunch = language === 'ar';
export const isRTL = I18nManager.isRTL;
/** Multiply a horizontal offset by this: React Native mirrors `left`/`right` in RTL, not transforms. */
export const DIR = isRTL ? -1 : 1;
/** For TextInput: unlike Text, it isn't told the layout direction, so it needs its side set. */
export const INPUT_ALIGN = isRTL ? 'right' : 'left';

/** Whether switching to `next` needs the app to restart. */
export const needsRestart = (next: AppLanguage) => (next === 'ar') !== isArabicLaunch;

/** Changes the app language and remembers it. */
export async function setLanguage(next: AppLanguage, options?: { reopenSettings?: boolean }) {
  if (next === language) return;
  Settings.set({ [LANGUAGE_KEY]: next });
  if (needsRestart(next)) {
    const rtl = next === 'ar';
    I18nManager.allowRTL(rtl);
    I18nManager.forceRTL(rtl);
    Settings.set({ [SKIP_SPLASH_KEY]: 1, [REOPEN_SETTINGS_KEY]: options?.reopenSettings ? 1 : 0 });
    await reloadAppAsync('App language changed');
    return;
  }
  language = next;
  listeners.forEach((l) => l());
}

/** True once after a restart caused by a language change, so the splash video doesn't replay. */
export function consumeSplashSkip(): boolean {
  if (!Settings.get(SKIP_SPLASH_KEY)) return false;
  Settings.set({ [SKIP_SPLASH_KEY]: 0 });
  return true;
}

/** True once after a language restart started from Settings, to go back there. */
export function consumeReopenSettings(): boolean {
  if (!Settings.get(REOPEN_SETTINGS_KEY)) return false;
  Settings.set({ [REOPEN_SETTINGS_KEY]: 0 });
  return true;
}

/** Calls `listener` when the app language changes (without a restart). */
export function subscribeLanguage(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const getLanguage = () => language;

/** The text of the current app language, outside components (notifications). */
export const getStrings = (): Strings => DICTIONARIES[language];

/** The current app language; re-renders when it changes. */
export function useLanguage(): AppLanguage {
  return useSyncExternalStore(subscribeLanguage, () => language);
}

/** The text of the current app language; re-renders when it changes. */
export function useT(): Strings {
  return DICTIONARIES[useLanguage()];
}

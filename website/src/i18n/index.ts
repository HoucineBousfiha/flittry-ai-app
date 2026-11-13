import { ar } from './ar';
import { en, type Dict } from './en';
import { fr } from './fr';

export type Lang = 'en' | 'fr' | 'ar';
export const LANGS: Lang[] = ['en', 'fr', 'ar'];
/** French keeps its punctuation on the same line as the word before it ("soir ?", "« mot »"). */
export const frenchSpaces = (text: string) => text.replace(/ ([?!:;»])/g, '\u202f$1').replace(/« /g, '«\u202f');
const deep = <T,>(value: T, fn: (s: string) => string): T =>
  (typeof value === 'string' ? fn(value) : Array.isArray(value) ? value.map((v) => deep(v, fn)) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, deep(v, fn)])) : value) as T;

export const DICT: Record<Lang, Dict> = { en, fr: deep(fr, frenchSpaces), ar };
export type { Dict };

/** English lives at the root; French under /fr, Arabic under /ar. */
export const base = (lang: Lang) => (lang === 'en' ? '' : `/${lang}`);
/** The address of a page in a language: href('fr', '/about') → "/fr/about". */
export const href = (lang: Lang, path: string) => `${base(lang)}${path}` || '/';

/** For getStaticPaths: one copy of the page per language. */
export const langPaths = () => LANGS.map((lang) => ({ params: { lang: lang === 'en' ? undefined : lang }, props: { lang } }));

/** Fills "{name}" places in a sentence. */
export const fill = (text: string, values: Record<string, string>) => text.replace(/\{(\w+)\}/g, (_, k) => values[k] ?? '');

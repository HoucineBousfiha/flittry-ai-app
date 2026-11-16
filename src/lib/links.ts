import Constants from 'expo-constants';
import * as WebBrowser from 'expo-web-browser';
import { Linking } from 'react-native';

import { getLanguage } from '@/i18n';
import { env } from '@/lib/env';

/** Pages of the Flittry website (`website/src/pages`) the app links to. */
export type WebPage = 'terms' | 'privacy' | 'support' | 'contact' | 'follow';

const OVERRIDES: Record<WebPage, string> = {
  terms: env.termsUrl,
  privacy: env.privacyUrl,
  support: env.supportUrl,
  contact: '',
  follow: '',
};

/** A website page in the app's language: English at `/terms`, French at `/fr/terms`, Arabic at `/ar/terms`. */
export function webPageUrl(page: WebPage): string {
  if (OVERRIDES[page]) return OVERRIDES[page];
  const lang = getLanguage();
  return `${env.websiteUrl}${lang === 'en' ? '' : `/${lang}`}/${page}/`;
}

/** Opens a website page in the in-app browser (Safari view), so the user stays in Flittry. `section`: a heading's id (e.g. `ai`). */
export function openWebPage(page: WebPage, section?: string) {
  WebBrowser.openBrowserAsync(webPageUrl(page) + (section ? `#${section}` : '')).catch(() => {});
}

/** "Contact us": the support email with the app version and language filled in, or the website's Contact page. */
export async function contactSupport() {
  if (env.supportEmail) {
    const subject = encodeURIComponent('Flittry');
    const body = encodeURIComponent(`\n\n—\nFlittry ${Constants.expoConfig?.version ?? ''} · ${getLanguage()}`);
    const mail = `mailto:${env.supportEmail}?subject=${subject}&body=${body}`;
    if (await Linking.canOpenURL(mail).catch(() => false)) {
      await Linking.openURL(mail).catch(() => {});
      return;
    }
  }
  openWebPage('contact');
}

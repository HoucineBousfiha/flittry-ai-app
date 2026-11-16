import * as StoreReview from 'expo-store-review';
import { router, type Href } from 'expo-router';
import { ActionSheetIOS, Alert, Linking, Share } from 'react-native';

import { getStrings } from '@/i18n';
import { env } from '@/lib/env';
import { contactSupport, openWebPage } from '@/lib/links';
import { getPlan, manageSubscription, restore } from '@/lib/purchases';
import { track } from '@/lib/analytics';

/**
 * What the standard Settings rows do. To change a row, change its body here; the screen doesn't change.
 */

/** Restore purchases, with the same answers as the paywall's Restore. */
async function restorePurchases() {
  const s = getStrings().paywall;
  const result = await restore();
  track('restore_done', { result });
  if (result === 'restored') router.push('/plus-activated');
  else if (result === 'nothing') Alert.alert(s.nothingTitle, s.nothingBody);
  else Alert.alert(s.failedTitle, s.unavailableBody);
}

/** Flittry's social accounts that are set (the Follow row only shows when there's at least one). */
export const SOCIAL_LINKS = [
  { name: 'Instagram', url: env.instagramUrl },
  { name: 'TikTok', url: env.tiktokUrl },
  { name: 'X', url: env.xUrl },
].filter((link) => link.url);

/** Where Flittry can be found: its App Store page once it's live, else the website. */
const flittryUrl = () => env.appStoreUrl || env.websiteUrl;

export const settingsActions = {
  // Flittry Plus (RevenueCat, `src/lib/purchases.ts`).
  /** The paywall, for a free user; the App Store's subscription page for a subscriber. */
  openPlus: () => (getPlan().plus ? manageSubscription() : router.push({ pathname: '/paywall', params: { from: 'settings' } } as Href)),
  /** Required by Apple for apps with subscriptions. */
  restorePurchases,
  /** The App Store's subscription page (change plan, cancel). */
  manageSubscription,

  // Privacy & data
  /** The in-app summary of what happens to the user's data, with a link to the full policy. */
  openPrivacyInfo: () => router.push('/privacy-info' as Href),

  // Help
  /** The website's Help and support page, in the app language. */
  openHelpCenter: () => openWebPage('support'),
  /** Email support (EXPO_PUBLIC_SUPPORT_EMAIL) with the app version and language, else the website's Contact page. */
  contactUs: () => void contactSupport(),

  // About Flittry
  /**
   * Rate: the App Store's review page once Flittry is live (always opens); before that, Apple's
   * rating prompt (iOS decides whether to show it, at most 3 times a year), else a thank-you note.
   */
  rateApp: async () => {
    if (env.appStoreUrl) {
      Linking.openURL(`${env.appStoreUrl}?action=write-review`).catch(() => {});
      return;
    }
    if (await StoreReview.isAvailableAsync().catch(() => false)) {
      StoreReview.requestReview().catch(() => {});
      return;
    }
    Alert.alert(getStrings().settings.rate, getStrings().settings.rateUnavailable);
  },
  /** The share sheet: a line in the app language and Flittry's link. */
  shareApp: () => {
    const s = getStrings().settings;
    const url = flittryUrl();
    // iOS shows the link as a preview card when it's passed separately.
    Share.share({ message: s.shareMessage, url }).catch(() => {});
  },
  /** Flittry's social accounts: the one set, or a choice when there are several. */
  followUs: () => {
    if (SOCIAL_LINKS.length === 1) {
      Linking.openURL(SOCIAL_LINKS[0].url).catch(() => {});
      return;
    }
    const s = getStrings();
    ActionSheetIOS.showActionSheetWithOptions(
      { title: s.settings.follow, options: [...SOCIAL_LINKS.map((l) => l.name), s.common.close], cancelButtonIndex: SOCIAL_LINKS.length },
      (index) => {
        const link = SOCIAL_LINKS[index];
        if (link) Linking.openURL(link.url).catch(() => {});
      },
    );
  },
  /** The website's Terms of use, in the app language, in an in-app browser. */
  openTerms: () => openWebPage('terms'),
  /** The website's Privacy policy, in the app language, in an in-app browser. */
  openPrivacyPolicy: () => openWebPage('privacy'),
};

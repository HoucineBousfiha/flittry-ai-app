import { Alert } from 'react-native';

import { getStrings } from '@/i18n';
import { contactSupport, openWebPage } from '@/lib/links';

/**
 * What the standard Settings rows do. Static for now: each shows "Coming soon" until its feature
 * exists. To make a row work, replace its body here; the screen doesn't change.
 */
function comingSoon() {
  const s = getStrings().settings;
  Alert.alert(s.comingSoonTitle, s.comingSoonBody);
}

export const settingsActions = {
  // Flittry Plus (M8, RevenueCat)
  /** The paywall, for a free user; the plan's details for a subscriber. */
  openPlus: comingSoon,
  /** Required by Apple for apps with subscriptions: RevenueCat's restorePurchases(). */
  restorePurchases: comingSoon,
  /** iOS subscriptions page: Linking.openURL('itms-apps://apps.apple.com/account/subscriptions'). */
  manageSubscription: comingSoon,

  // Privacy & data (M6, M10)
  /** The in-app privacy screen ("Learn more" wording). */
  openPrivacyInfo: comingSoon,
  /** Analytics opt-out (PostHog, M10). */
  openDataSharing: comingSoon,

  // Help
  /** The website's Help and support page, in the app language. */
  openHelpCenter: () => openWebPage('support'),
  /** Email support (EXPO_PUBLIC_SUPPORT_EMAIL) with the app version and language, else the website's Contact page. */
  contactUs: () => void contactSupport(),

  // About Flittry
  /** App Store review page (expo-store-review, or the write-review URL). */
  rateApp: comingSoon,
  /** Share sheet with the App Store link and a line in the app language. */
  shareApp: comingSoon,
  /** Flittry's social accounts. */
  followUs: comingSoon,
  /** The website's Terms of use, in the app language, in an in-app browser. */
  openTerms: () => openWebPage('terms'),
  /** The website's Privacy policy, in the app language, in an in-app browser. */
  openPrivacyPolicy: () => openWebPage('privacy'),
  /** Open-source licenses of the libraries Flittry uses. */
  openLicenses: comingSoon,
};

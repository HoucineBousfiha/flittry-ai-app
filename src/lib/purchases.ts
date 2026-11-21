import { router } from 'expo-router';
import { useSyncExternalStore } from 'react';
import { AppState, Linking, Platform } from 'react-native';
import Purchases, { LOG_LEVEL, type CustomerInfo, type PurchasesPackage } from 'react-native-purchases';

import { attestDevice } from '@/lib/appAttest';
import { fetchPlan } from '@/lib/backend';
import { env } from '@/lib/env';
import { setTrialEnd } from '@/lib/notifications';
import { PLUS_ENTITLEMENT, WEEKLY_PRICE, YEARLY_PRICE } from '@/lib/plans';
import { Sentry } from '@/lib/sentry';
import { identifyAnalytics } from '@/lib/analytics';

/** A payment problem for Sentry (never a cancel: that's the user's choice). */
function report(step: string, error: unknown) {
  Sentry.captureException(error, { tags: { area: 'payments', step } });
}

/**
 * Flittry Plus in the app (RevenueCat). The RevenueCat customer is Flittry's user id (from
 * `GET /api/plan`), so a purchase belongs to this user, and to their account once they sign in; it
 * follows the id when it changes (sign-in joins an account, sign-out starts a new guest).
 *
 * Plus is on when the store says so (at once, right after buying) or the backend does (it checks
 * RevenueCat for every AI request: the real gate). The backend also says how many uses are left.
 */

export type PlanId = 'yearly' | 'weekly';

type State = {
  /** Flittry Plus is on. */
  plus: boolean;
  /** Known yet (the backend or the store answered). Before that, nothing is locked. */
  known: boolean;
  /** AI uses left today, and the day's limit (3 free, 50 with Plus). Null until the backend answers. */
  left: number | null;
  limit: number | null;
  /** RevenueCat's packages for the paywall (the `default` offering). */
  packages: Partial<Record<PlanId, PurchasesPackage>>;
};

let state: State = { plus: false, known: false, left: null, limit: null, packages: {} };
let serverPlus = false;
let storePlus = false;
const listeners = new Set<() => void>();

function set(patch: Partial<State>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** The plan, live (re-renders when it changes). */
export function usePlan() {
  return useSyncExternalStore(subscribe, () => state);
}
export const getPlan = () => state;
/** Called on each change of the plan (the keyboard's copy of the settings follows Plus). */
export const subscribePlan = subscribe;

const enabled = () => Platform.OS === 'ios' && !!env.revenueCatKey;

/** The RevenueCat customer this phone is logged in as (null: not configured yet). */
let customer: string | null = null;

function onCustomerInfo(info: CustomerInfo) {
  const plusInfo = info.entitlements.active[PLUS_ENTITLEMENT];
  storePlus = !!plusInfo;
  // The trial reminder follows the store: a trial that will renew gets one 48 hours before it ends;
  // cancelled, converted or no trial, none (also right after a restore or on a new iPhone).
  setTrialEnd(plusInfo?.periodType === 'TRIAL' && plusInfo.willRenew ? (plusInfo.expirationDateMillis ?? null) : null);
  set({ plus: storePlus || serverPlus, known: true });
}

async function loadPackages() {
  try {
    const offering = (await Purchases.getOfferings()).current;
    if (!offering) return;
    set({ packages: { yearly: offering.annual ?? undefined, weekly: offering.weekly ?? undefined } });
  } catch (error) {
    // Offline: the paywall shows the fallback prices and tries again when opened.
    report('offerings', error);
  }
}

/**
 * RevenueCat's own logs: warnings and errors only (its DEBUG lines flood the console), and a
 * cancelled purchase isn't an error: the SDK logs it as one, which showed a red error in
 * development each time someone closed the store sheet.
 */
function quietLogs() {
  Purchases.setLogLevel(LOG_LEVEL.WARN).catch(() => {});
  Purchases.setLogHandler((level, message) => {
    if (level === LOG_LEVEL.ERROR && /cancel/i.test(message)) return console.log(`[RevenueCat] ${message}`);
    if (level === LOG_LEVEL.ERROR) return console.error(`[RevenueCat] ${message}`);
    if (level === LOG_LEVEL.WARN) return console.warn(`[RevenueCat] ${message}`);
    console.log(`[RevenueCat] ${message}`);
  });
}

/** Logs RevenueCat in as this Flittry user (configures it the first time). */
async function identify(userId: string) {
  if (!enabled() || customer === userId) return;
  try {
    if (!customer) {
      quietLogs();
      Purchases.configure({ apiKey: env.revenueCatKey, appUserID: userId });
      Purchases.addCustomerInfoUpdateListener(onCustomerInfo);
      customer = userId;
      loadPackages();
    } else {
      const { customerInfo } = await Purchases.logIn(userId);
      customer = userId;
      onCustomerInfo(customerInfo);
    }
    onCustomerInfo(await Purchases.getCustomerInfo());
  } catch (error) {
    // Tried again at the next refresh.
    report('identify', error);
  }
}

/**
 * Asks the backend for the plan (and RevenueCat at once with `fresh`, after a purchase), then logs
 * RevenueCat in as the user. Called at launch, when the app comes back, after a sign-in or sign-out,
 * and after a purchase or restore. Never throws.
 */
export async function refreshPlan(fresh = false) {
  const plan = await fetchPlan(fresh);
  if (!plan) return;
  serverPlus = plan.plus;
  identifyAnalytics(plan.userId);
  set({ plus: serverPlus || storePlus, known: true, left: plan.left, limit: plan.limit });
  await identify(plan.userId);
}

/** At launch: the plan now, and again each time the app comes back to the front. */
export function startPlanSync() {
  refreshPlan();
  // Proves to the server this is the real app on a real iPhone (once; free replies may need it).
  attestDevice();
  const sub = AppState.addEventListener('change', (s) => {
    if (s === 'active') refreshPlan();
  });
  return () => sub.remove();
}

/** The paywall's prices: the store's (localized) once loaded, else the US fallback. */
export function paywallPrices(packages: State['packages']) {
  const yearly = packages.yearly?.product;
  const weekly = packages.weekly?.product;
  const money = (n: number) => `$${n.toFixed(2)}`;
  const yearlyPrice = yearly?.price ?? YEARLY_PRICE;
  const weeklyPrice = weekly?.price ?? WEEKLY_PRICE;
  return {
    yearly: yearly?.priceString ?? money(YEARLY_PRICE),
    weekly: weekly?.priceString ?? money(WEEKLY_PRICE),
    yearlyPerMonth: yearly?.pricePerMonthString ?? money(Math.floor((YEARLY_PRICE / 12) * 100) / 100),
    /** Yearly against paying weekly for a full year (same currency only). */
    saving: !yearly || !weekly || yearly.currencyCode === weekly.currencyCode ? Math.floor((1 - yearlyPrice / (weeklyPrice * 52)) * 100) : null,
  };
}

/**
 * Buys a plan. `done`: Plus is on; `cancelled`: the user closed the store sheet; `unavailable`:
 * purchases are off or the plans didn't load (offline); `failed`: the store refused.
 */
export async function purchase(plan: PlanId): Promise<'done' | 'cancelled' | 'unavailable' | 'failed'> {
  if (!enabled() || !customer) return 'unavailable';
  if (!state.packages[plan]) await loadPackages();
  const pkg = state.packages[plan];
  if (!pkg) return 'unavailable';
  Sentry.addBreadcrumb({ category: 'payments', message: `purchase ${plan}` });
  try {
    const { customerInfo } = await Purchases.purchasePackage(pkg);
    onCustomerInfo(customerInfo);
    refreshPlan(true);
    if (!storePlus) report('purchase', new Error('Purchase finished without the plus entitlement'));
    return storePlus ? 'done' : 'failed';
  } catch (error) {
    if ((error as { userCancelled?: boolean | null }).userCancelled) return 'cancelled';
    report('purchase', error);
    return 'failed';
  }
}

/** Restore purchases (an App Store requirement). `restored`: Plus is back; `nothing`: no active plan on this Apple ID. */
export async function restore(): Promise<'restored' | 'nothing' | 'unavailable' | 'failed'> {
  if (!enabled() || !customer) return 'unavailable';
  try {
    onCustomerInfo(await Purchases.restorePurchases());
    await refreshPlan(true);
    return storePlus ? 'restored' : 'nothing';
  } catch (error) {
    report('restore', error);
    return 'failed';
  }
}

/** The App Store's subscription page (change plan, cancel). */
export async function manageSubscription() {
  try {
    if (enabled() && customer) return await Purchases.showManageSubscriptions();
  } catch {
    // Falls back to the App Store page.
  }
  await Linking.openURL('itms-apps://apps.apple.com/account/subscriptions').catch(() => {});
}

/**
 * The mood creator (create, or edit `id`): your own moods are a Plus feature, so a free user goes
 * straight to the paywall. Never through the creator first: it opened empty and redirected, which
 * showed a blank screen between two transitions. While the plan isn't known (offline), the creator.
 */
export function openMoodCreator(id?: string) {
  if (state.known && !state.plus) return router.push({ pathname: '/paywall', params: { from: 'mood' } });
  router.push(id ? { pathname: '/mood/new', params: { id } } : '/mood/new');
}

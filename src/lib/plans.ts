/**
 * Flittry Plus: prices and limits (Houcine, 2026-11-15; the price simulation is in PLAN.md →
 * Decisions → Plans and limits). Weekly and Yearly only (no Monthly); the 7-day trial is on Yearly.
 * Shared by the app and the server.
 */

/** Fallback prices in US dollars, shown only until RevenueCat gives the real, localized ones. */
export const YEARLY_PRICE = 19.99;
export const WEEKLY_PRICE = 0.99;

/** RevenueCat's entitlement that both plans unlock (Product catalog → Entitlements). */
export const PLUS_ENTITLEMENT = 'plus';

/** Free: replies only, this many a day (successful ones, the user's local day). */
export const FREE_REPLIES_PER_DAY = 3;

/** Plus fair use: AI generations a day, every tool counted (replies, Translate, Rewrite, Shorten, Expand). */
export const PLUS_DAILY_CAP = 50;

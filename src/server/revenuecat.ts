import { PLUS_ENTITLEMENT } from '../lib/plans';

import { serverEnv } from './env';

/** What RevenueCat says about one customer's Flittry Plus. */
export type PlusState = {
  active: boolean;
  /** When access ends (ms); null when it doesn't (or there's no access). */
  expiresAt: number | null;
  /** The store product behind it (`flittry_plus_yearly`, `flittry_plus_weekly`), when known. */
  productId: string | null;
  /** `trialing`, `active`, `expired`… (RevenueCat's subscription status), else `none`. */
  status: string;
  /** It renews at the end of the period (false once the user cancelled). Null when unknown. */
  willRenew: boolean | null;
};

const NONE: PlusState = { active: false, expiresAt: null, productId: null, status: 'none', willRenew: null };

/** Whether the server can ask RevenueCat (a V2 secret key and the project id in `.env`). */
export function revenueCatReady() {
  const env = serverEnv();
  return !!(env.REVENUECAT_SECRET_API_KEY && env.REVENUECAT_PROJECT_ID);
}

async function get(path: string): Promise<{ status: number; body: any }> {
  const env = serverEnv();
  const response = await fetch(`https://api.revenuecat.com/v2/projects/${env.REVENUECAT_PROJECT_ID}${path}`, {
    headers: { Authorization: `Bearer ${env.REVENUECAT_SECRET_API_KEY}` },
    signal: AbortSignal.timeout(5000),
  });
  return { status: response.status, body: await response.json().catch(() => null) };
}

/** The id RevenueCat gave the `plus` entitlement (looked up once). */
let entitlementId: Promise<string | null> | null = null;
function plusEntitlementId() {
  entitlementId ??= get('/entitlements?limit=50')
    .then(({ status, body }) => {
      if (status !== 200) throw new Error(`RevenueCat entitlements: ${status}`);
      return (body.items as { id: string; lookup_key: string }[]).find((e) => e.lookup_key === PLUS_ENTITLEMENT)?.id ?? null;
    })
    .catch((error) => {
      entitlementId = null;
      throw error;
    });
  return entitlementId;
}

/**
 * The customer's Plus as RevenueCat has it now (the customer id is Flittry's user id: the app logs
 * in to RevenueCat with it). A customer RevenueCat doesn't know has no Plus. Throws when RevenueCat
 * can't answer (not set up, down, or the key may not read customers).
 */
export async function fetchPlus(userId: string): Promise<PlusState> {
  if (!revenueCatReady()) throw new Error('RevenueCat is not set up (REVENUECAT_SECRET_API_KEY, REVENUECAT_PROJECT_ID)');
  const customer = encodeURIComponent(userId);
  const [plusId, entitlements] = await Promise.all([plusEntitlementId(), get(`/customers/${customer}/active_entitlements?limit=20`)]);
  if (entitlements.status === 404) return NONE;
  if (entitlements.status !== 200) throw new Error(`RevenueCat active entitlements: ${entitlements.status}`);
  const plus = (entitlements.body.items as { entitlement_id: string; expires_at: number | null }[]).find((e) => e.entitlement_id === plusId);
  if (!plus) return NONE;

  // Which plan, and whether it's the trial: best effort (Plus is known either way).
  let productId: string | null = null;
  let status = 'active';
  let willRenew: boolean | null = null;
  try {
    const subs = await get(`/customers/${customer}/subscriptions?limit=20`);
    const current = (subs.body?.items as { gives_access: boolean; status: string; product_id: string; current_period_ends_at: number | null; auto_renewal_status?: string }[] | undefined)
      ?.filter((s) => s.gives_access)
      .sort((a, b) => (b.current_period_ends_at ?? 0) - (a.current_period_ends_at ?? 0))[0];
    if (current) {
      status = current.status;
      willRenew = current.auto_renewal_status ? current.auto_renewal_status === 'will_renew' || current.auto_renewal_status === 'will_change_product' : null;
      const product = await get(`/products/${encodeURIComponent(current.product_id)}`);
      productId = product.body?.store_identifier ?? null;
    }
  } catch {
    // Unknown plan: still Plus.
  }
  return { active: true, expiresAt: plus.expires_at ?? null, productId, status, willRenew };
}

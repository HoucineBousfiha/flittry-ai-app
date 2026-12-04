import { eq } from 'drizzle-orm';
import { describe, expect, it, vi } from 'vitest';

import { POST as createGuest } from '@/server/routes/guest';
import { POST as postWebhook } from '@/server/routes/webhooks/revenuecat';

import { sendLinkedPlusEmail, sendSubscriptionEmail } from './actions';
import { emailKindOf, renderSubscriptionEmail, type SubscriptionDetails } from './emails/subscription';
import { subscriptions, users } from './schema';
import { getDb } from './testDb';
import { sent } from './testInngest';

vi.mock('./db', () => import('./testDb'));
vi.mock('./inngest/client', () => import('./testInngest'));

const env = vi.hoisted(() => ({ REVENUECAT_WEBHOOK_AUTH: 'Bearer hook-secret', RESEND_API_KEY: 're_test_key' as string | undefined }));
vi.mock('./env', async (importOriginal) => {
  const real = await importOriginal<typeof import('./env')>();
  return { ...real, serverEnv: () => ({ ...real.serverEnv(), ...env }) };
});

const details = (over: Partial<SubscriptionDetails> = {}): SubscriptionDetails => ({
  productId: 'flittry_plus_yearly',
  price: 19.99,
  currency: 'USD',
  trial: false,
  purchasedAt: Date.UTC(2026, 10, 16, 12),
  expiresAt: Date.UTC(2027, 10, 16, 12),
  transactionId: '2000000123456789',
  sandbox: false,
  ...over,
});

async function newUser(email: string | null, appLanguage = 'en') {
  const { userId } = (await (await createGuest(new Request('http://test/api/guest', { method: 'POST' }))).json()) as { userId: string };
  await getDb().update(users).set({ email, appLanguage }).where(eq(users.id, userId));
  return userId;
}

describe('which email for which RevenueCat event', () => {
  it('maps every subscription moment', () => {
    const now = Date.now();
    expect(emailKindOf({ type: 'INITIAL_PURCHASE' })).toBe('started');
    expect(emailKindOf({ type: 'RENEWAL' })).toBe('renewed');
    expect(emailKindOf({ type: 'CANCELLATION', expiration_at_ms: now + 86_400_000 }, now)).toBe('cancelled');
    expect(emailKindOf({ type: 'CANCELLATION', cancel_reason: 'CUSTOMER_SUPPORT', expiration_at_ms: now + 86_400_000 }, now)).toBe('ended');
    expect(emailKindOf({ type: 'UNCANCELLATION' })).toBe('resumed');
    expect(emailKindOf({ type: 'EXPIRATION' })).toBe('ended');
    expect(emailKindOf({ type: 'TRANSFER' })).toBe('restored');
    expect(emailKindOf({ type: 'PRODUCT_CHANGE' })).toBe('changed');
    expect(emailKindOf({ type: 'BILLING_ISSUE' })).toBe('payment_failed');
    expect(emailKindOf({ type: 'TEST' })).toBeNull();
  });
});

describe('the emails', () => {
  it('a renewal receipt: plan, amount in the currency paid, date, next renewal, order number', () => {
    const email = renderSubscriptionEmail('renewed', details({ price: 199, currency: 'MAD' }), { appLanguage: 'en', timeZone: 'UTC' });
    expect(email.subject).toBe('Your Flittry Plus receipt');
    expect(email.text).toContain('Flittry Plus · Yearly');
    expect(email.text).toMatch(/MAD\s?199\.00/);
    expect(email.text).toContain('Next renewal: November 16, 2027');
    expect(email.text).toContain('Order number: 2000000123456789');
    expect(email.text).toContain('Billed by Apple');
  });

  it('a trial start says it’s free and when the trial ends', () => {
    const email = renderSubscriptionEmail('started', details({ trial: true, expiresAt: Date.UTC(2026, 10, 23, 12) }), { appLanguage: 'en', timeZone: 'UTC' });
    expect(email.text).toContain('Free during the trial');
    expect(email.text).toContain('Free trial ends: November 23, 2026');
  });

  it('in French and in Arabic (right to left); a test purchase looks like a real one (no [Test])', () => {
    const fr = renderSubscriptionEmail('cancelled', details({ sandbox: true }), { appLanguage: 'fr', timeZone: 'Europe/Paris' });
    expect(fr.subject).toBe('Ton Flittry Plus ne sera pas renouvelé');
    expect(fr.text).toContain('Plus se termine le');
    const ar = renderSubscriptionEmail('renewed', details(), { appLanguage: 'ar', timeZone: 'Africa/Casablanca' });
    expect(ar.html).toContain('dir="rtl"');
    expect(ar.subject).toBe('إيصال Flittry Plus الخاص بك');
  });

  it('production look: logo from ImageKit, preview line, Manage subscription button, footer links in the language', () => {
    const fr = renderSubscriptionEmail('renewed', details(), { appLanguage: 'fr', timeZone: 'UTC' });
    expect(fr.html).toContain('/flittry/brand/wordmark-3d.png');
    expect(fr.html).toContain('href="https://apps.apple.com/account/subscriptions"');
    expect(fr.html).toContain('Gérer l’abonnement');
    expect(fr.html).toContain('https://flittry.com/fr/privacy/');
    expect(fr.html).toContain('Tu reçois cet e-mail parce que tu as Flittry Plus');
    const failed = renderSubscriptionEmail('payment_failed', details(), { appLanguage: 'en', timeZone: 'UTC' });
    expect(failed.html).toContain('href="https://apps.apple.com/account/billing"');
    expect(renderSubscriptionEmail('ended', details(), { appLanguage: 'en', timeZone: 'UTC' }).html).not.toContain('apps.apple.com');
  });

  it('never puts raw text in the HTML (escaped)', () => {
    const email = renderSubscriptionEmail('renewed', details({ transactionId: '<script>x</script>' }), { appLanguage: 'en', timeZone: null });
    expect(email.html).not.toContain('<script>');
  });
});

describe('sending (send-subscription-email)', () => {
  it('sends with Resend, once per RevenueCat event (Idempotency-Key)', async () => {
    const userId = await newUser('maya@example.com', 'fr');
    const send = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => new Response('{"id":"e1"}', { status: 200 }));
    expect(await sendSubscriptionEmail(userId, 'renewed', details(), 'evt-42', send as typeof fetch)).toMatchObject({ sent: true, lang: 'fr' });
    const [url, init] = send.mock.calls[0];
    expect(url).toBe('https://api.resend.com/emails');
    expect((init!.headers as Record<string, string>)['Idempotency-Key']).toBe('rc-mail-evt-42');
    const body = JSON.parse(init!.body as string);
    expect(body).toMatchObject({ from: 'Flittry <hello@flittry.com>', to: ['maya@example.com'], subject: 'Ton reçu Flittry Plus' });
  });

  it('skips guests (no email), and retries when Resend fails', async () => {
    const guest = await newUser(null);
    const send = vi.fn(async () => new Response('', { status: 500 }));
    expect(await sendSubscriptionEmail(guest, 'renewed', details(), 'evt-1', send as unknown as typeof fetch)).toMatchObject({ sent: false, reason: 'no_email' });
    expect(send).not.toHaveBeenCalled();
    const userId = await newUser('a@example.com');
    await expect(sendSubscriptionEmail(userId, 'renewed', details(), 'evt-2', send as unknown as typeof fetch)).rejects.toThrow();
  });
});

describe('the webhook hands each moment to the email run', () => {
  it('a renewal queues the receipt with its details, once per event', async () => {
    const userId = crypto.randomUUID();
    const before = sent.length;
    const response = await postWebhook(
      new Request('http://test/api/webhooks/revenuecat', {
        method: 'POST',
        headers: { Authorization: 'Bearer hook-secret' },
        body: JSON.stringify({ event: { id: 'evt-renew-1', type: 'RENEWAL', app_user_id: userId, product_id: 'flittry_plus_weekly', price_in_purchased_currency: 0.99, currency: 'USD', period_type: 'NORMAL', purchased_at_ms: 1, expiration_at_ms: 2, transaction_id: 't1', environment: 'SANDBOX', store: 'TEST_STORE' } }),
      }),
    );
    expect(response.status).toBe(200);
    const mail = sent.slice(before).find((e) => e.name === 'flittry/subscription.email-requested') as { id?: string; data: Record<string, unknown> } | undefined;
    expect(mail).toMatchObject({ id: 'rc-mail-evt-renew-1', data: { userId, kind: 'renewed', details: { productId: 'flittry_plus_weekly', price: 0.99, currency: 'USD', sandbox: true } } });
  });
});

describe('first sign-in with Plus active: "your receipts will come here"', () => {
  const ok = () => vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => new Response('{"id":"e2"}', { status: 200 }));
  async function account(clerkUserId: string, plus: boolean) {
    const userId = await newUser(`${clerkUserId}@example.com`);
    await getDb().update(users).set({ clerkUserId }).where(eq(users.id, userId));
    if (plus) await getDb().insert(subscriptions).values({ userId, status: 'active', productId: 'flittry_plus_weekly', expiresAt: new Date(Date.UTC(2036, 10, 23, 12)) }); // far ahead: a fixed date in the past failed the test once it went by
    return userId;
  }

  it('sends the welcome email with the plan and next renewal, once per account', async () => {
    const userId = await account('user_linked_plus', true);
    const send = ok();
    expect(await sendLinkedPlusEmail('user_linked_plus', send as typeof fetch)).toMatchObject({ sent: true });
    const [, init] = send.mock.calls[0];
    expect((init!.headers as Record<string, string>)['Idempotency-Key']).toBe(`rc-mail-link-${userId}`);
    const body = JSON.parse(init!.body as string);
    expect(body.subject).toBe('Your Flittry Plus receipts will come here 💜');
    expect(body.text).toContain('Flittry Plus · Weekly');
    expect(body.text).toContain('Next renewal: November 23, 2036');
  });

  it('nothing without active Plus', async () => {
    await account('user_linked_free', false);
    const send = ok();
    expect(await sendLinkedPlusEmail('user_linked_free', send as typeof fetch)).toMatchObject({ sent: false, reason: 'no_plus' });
    expect(send).not.toHaveBeenCalled();
  });
});

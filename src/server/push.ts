import { eq, inArray } from 'drizzle-orm';

import { getDb } from './db';
import { serverEnv } from './env';
import { pushTokens, users } from './schema';

const SEND_URL = 'https://exp.host/--/api/v2/push/send';
const RECEIPTS_URL = 'https://exp.host/--/api/v2/push/getReceipts';
/** Expo's limits per request. */
const SEND_BATCH = 100;
const RECEIPT_BATCH = 1000;
const ATTEMPTS = 3;

/** An Expo push token, as the app receives it from `getExpoPushTokenAsync`. */
export const PUSH_TOKEN = /^Expo(nent)?PushToken\[[^\]\s]+\]$/;

export type PushContent = { title: string; body: string; data?: Record<string, unknown> };

export type PushMessage = PushContent & {
  to: string;
  sound?: 'default' | null;
  /** Seconds the push service keeps trying to deliver it. */
  ttl?: number;
  priority?: 'default' | 'normal' | 'high';
  interruptionLevel?: 'passive' | 'active' | 'time-sensitive';
};

type Ticket = { status: 'ok'; id: string } | { status: 'error'; message: string; details?: { error?: string } };
export type SentTicket = { token: string; ticket: Ticket };

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** One call to the Expo push service, retried on rate limits and server errors. */
async function postToExpo(url: string, body: unknown) {
  const token = serverEnv().EXPO_ACCESS_TOKEN;
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Accept-Encoding': 'gzip, deflate',
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
    });
    if (response.ok) return (await response.json()) as { data: unknown; errors?: unknown };
    const retry = response.status === 429 || response.status >= 500;
    if (!retry || attempt >= ATTEMPTS) throw new Error(`Expo push service: ${response.status}`);
    await wait(500 * 2 ** (attempt - 1));
  }
}

/** Forgets tokens that no longer reach a device (app deleted, notifications reset). */
export async function removeTokens(tokens: string[]) {
  if (tokens.length) await getDb().delete(pushTokens).where(inArray(pushTokens.token, tokens));
}

/** Sends the messages in batches. Tokens Expo reports as gone are removed at once. */
export async function sendPush(messages: PushMessage[]): Promise<SentTicket[]> {
  const results: SentTicket[] = [];
  for (let i = 0; i < messages.length; i += SEND_BATCH) {
    const batch = messages.slice(i, i + SEND_BATCH).map((m) => ({ sound: 'default' as const, ...m }));
    const { data } = await postToExpo(SEND_URL, batch);
    (data as Ticket[]).forEach((ticket, j) => results.push({ token: batch[j].to, ticket }));
  }
  await removeTokens(results.filter((r) => r.ticket.status === 'error' && r.ticket.details?.error === 'DeviceNotRegistered').map((r) => r.token));
  return results;
}

/**
 * Delivery results, available about 15 minutes after sending. Pass the tickets from `sendPush`;
 * tokens whose delivery failed with DeviceNotRegistered are removed.
 */
export async function checkReceipts(sent: SentTicket[]) {
  const byId = new Map(sent.flatMap(({ token, ticket }) => (ticket.status === 'ok' ? [[ticket.id, token] as const] : [])));
  const ids = [...byId.keys()];
  const receipts: Record<string, Ticket> = {};
  for (let i = 0; i < ids.length; i += RECEIPT_BATCH) {
    const { data } = await postToExpo(RECEIPTS_URL, { ids: ids.slice(i, i + RECEIPT_BATCH) });
    Object.assign(receipts, data);
  }
  const gone = Object.entries(receipts).flatMap(([id, r]) => (r.status === 'error' && r.details?.error === 'DeviceNotRegistered' ? [byId.get(id)!] : []));
  await removeTokens(gone);
  return receipts;
}

/** Sends a notification to every device of a user, in the user's app language. */
export async function notifyUser(userId: string, content: Record<string, PushContent>, options: Omit<PushMessage, 'to' | keyof PushContent> = {}) {
  const db = getDb();
  const [user] = await db.select({ appLanguage: users.appLanguage }).from(users).where(eq(users.id, userId)).limit(1);
  if (!user) return [];
  const tokens = await db.select({ token: pushTokens.token }).from(pushTokens).where(eq(pushTokens.userId, userId));
  const text = content[user.appLanguage] ?? content.en;
  return sendPush(tokens.map(({ token }) => ({ to: token, ...options, ...text })));
}

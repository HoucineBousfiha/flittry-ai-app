import { getChatMemory } from '@/lib/chatMemory';
import { readSharedChats, writeSharedChats } from '@/lib/keyboard';
import { getPlan } from '@/lib/purchases';

/**
 * Chat Memory's conversations in the app (the Write sheet), the same ones the keyboard keeps: one
 * list in the App Group (`flittry.chatMemory`), so a chat started in the keyboard continues in the
 * app and the other way round. The rules are the keyboard's (`targets/keyboard/ChatMemory.swift`):
 * keep both in step. Plain functions on values, tested in `chatMemoryStore.test.ts`.
 */
export type ChatTurn = { who: 'them' | 'me'; text: string; at: number };
export type SavedChat = { id: string; summary: string; turns: ChatTurn[]; updatedAt: number };
export type SentChat = { summary: string; turns: { who: 'them' | 'me'; text: string; ago: number }[] };
/** What goes with a reply request, and the ids of its conversations (the server's `index` is into them). */
export type Payload = { chats: SentChat[]; known: boolean; ids: string[] };

export const MAX_CHATS = 5;
/** A conversation without a new message for this long is forgotten (ms). */
export const EXPIRY_MS = 48 * 3600 * 1000;
const KEPT_TURNS = 20;
const SENT_TURNS = 10;
const TURN_MAX = 600;
const SUMMARY_MAX = 500;
export const TOTAL_MAX = 8500;
const AGO_MAX = 7 * 24 * 3600;

const clip = (text: string) => Array.from(text.trim()).slice(0, TURN_MAX).join('');

/** Still remembered: not quiet for 48 h, and not before "Forget my conversations". */
export function alive(chats: SavedChat[], now: number, clearedAt = 0) {
  return chats.filter((c) => now - c.updatedAt < EXPIRY_MS && c.updatedAt > clearedAt);
}

/** Keeps the whole under `TOTAL_MAX` characters: the oldest turns of the quietest conversations go first. */
export function fit(chats: SentChat[]): SentChat[] {
  const result = chats.map((c) => ({ ...c, turns: [...c.turns] }));
  const total = () => result.reduce((sum, c) => sum + c.summary.length + c.turns.reduce((t, turn) => t + turn.text.length, 0), 0);
  let index = result.length - 1;
  while (total() > TOTAL_MAX && index >= 0) {
    if (result[index].turns.length > (index === 0 ? 1 : 0)) result[index].turns.shift();
    else index -= 1;
  }
  return result;
}

function sent(chat: SavedChat, now: number): SentChat {
  return {
    summary: Array.from(chat.summary).slice(0, SUMMARY_MAX).join(''),
    turns: chat.turns.slice(-SENT_TURNS).map((t) => ({ who: t.who, text: clip(t.text), ago: Math.min(AGO_MAX, Math.max(0, Math.floor((now - t.at) / 1000))) })),
  };
}

/**
 * The conversations to send for `message`: only its own (before it) when it was already matched
 * (`matchedId`), else every saved one, most recent first.
 */
export function payload(chats: SavedChat[], message: string, matchedId: string | null, now: number): Payload {
  const live = alive(chats, now).sort((a, b) => b.updatedAt - a.updatedAt);
  const matched = matchedId ? live.find((c) => c.id === matchedId) : undefined;
  if (matched) {
    const text = clip(message);
    const cut = matched.turns.map((t) => t.who === 'them' && t.text === text).lastIndexOf(true);
    const before = { ...matched, turns: matched.turns.slice(0, cut >= 0 ? cut : matched.turns.length) };
    return { chats: fit([sent(before, now)]), known: true, ids: [matched.id] };
  }
  const picked = live.slice(0, MAX_CHATS);
  return { chats: fit(picked.map((c) => sent(c, now))), known: false, ids: picked.map((c) => c.id) };
}

/** The server's answer: adds the message to its conversation (or a new one) with the new summary. */
export function record(message: string, index: number, summary: string, p: Payload, chats: SavedChat[], now: number, newId: string = randomId()): { chats: SavedChat[]; chatId: string } {
  const list = alive(chats, now).map((c) => ({ ...c, turns: [...c.turns] }));
  const text = clip(message);
  const written = Array.from(summary.trim()).slice(0, SUMMARY_MAX).join('');
  const at = index >= 0 && index < p.ids.length ? list.findIndex((c) => c.id === p.ids[index]) : -1;
  if (at >= 0) {
    const chat = list[at];
    if (written) chat.summary = written;
    if (!p.known) chat.turns = [...chat.turns, { who: 'them' as const, text, at: now }].slice(-KEPT_TURNS);
    chat.updatedAt = now;
    return { chats: list, chatId: chat.id };
  }
  const chat: SavedChat = { id: newId, summary: written, turns: [{ who: 'them', text, at: now }], updatedAt: now };
  let next = [...list, chat];
  if (next.length > MAX_CHATS) next = next.sort((a, b) => b.updatedAt - a.updatedAt).slice(0, MAX_CHATS);
  return { chats: next, chatId: chat.id };
}

/** The user picked (copied) `reply` for `message`: the "me" turn right after it (a later pick replaces it). */
export function picked(reply: string, message: string, chatId: string, chats: SavedChat[], now: number): SavedChat[] {
  const list = alive(chats, now).map((c) => ({ ...c, turns: [...c.turns] }));
  const chat = list.find((c) => c.id === chatId);
  if (!chat) return list;
  const text = clip(message);
  const them = chat.turns.map((t) => t.who === 'them' && t.text === text).lastIndexOf(true);
  if (them < 0) return list;
  const turn: ChatTurn = { who: 'me', text: clip(reply), at: now };
  if (chat.turns[them + 1]?.who === 'me') chat.turns[them + 1] = turn;
  else chat.turns.splice(them + 1, 0, turn);
  chat.turns = chat.turns.slice(-KEPT_TURNS);
  chat.updatedAt = now;
  return list;
}

/** The `memory` field of `POST /api/replies`. */
export const memoryBody = (p: Payload) => ({ chats: p.chats, ...(p.known ? { known: true } : {}) });

function randomId() {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

// --- Storage (App Group, shared with the keyboard) ----------------------------------------------

/** On, and Plus (or not known yet: the server decides). */
export function chatMemoryActive() {
  const plan = getPlan();
  return getChatMemory().on && (!plan.known || plan.plus);
}

function isChat(value: unknown): value is SavedChat {
  const c = value as SavedChat;
  return !!c && typeof c.id === 'string' && typeof c.summary === 'string' && typeof c.updatedAt === 'number' && Array.isArray(c.turns);
}

/** The saved conversations still remembered (none when it's off, or Plus ended: they're deleted). */
export function loadChats(now = Date.now()): SavedChat[] {
  const json = readSharedChats();
  if (!json) return [];
  if (!chatMemoryActive()) {
    writeSharedChats(null);
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(json);
    return Array.isArray(parsed) ? alive(parsed.filter(isChat), now, getChatMemory().clearedAt) : [];
  } catch {
    return [];
  }
}

export function saveChats(chats: SavedChat[]) {
  writeSharedChats(chats.length ? JSON.stringify(chats) : null);
}

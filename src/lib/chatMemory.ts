import { useSyncExternalStore } from 'react';

import { Settings } from '@/lib/settings';

/**
 * Chat Memory (Flittry Plus, `PLAN.md` → M13): the keyboard quietly keeps a copy of each
 * conversation (the messages pasted, the replies picked, a short summary) so the next replies
 * follow the chat. The conversations live only in the App Group on this iPhone
 * (`targets/keyboard/ChatMemory.swift`); the server keeps nothing.
 *
 * This file is the app's side of the switch, shared with the keyboard (`keyboardSettings`):
 * - `on` and when it was set: the keyboard's own Settings panel has the same switch; the newest
 *   wins (the app adopts the keyboard's with its edits, `adoptKeyboardChatMemory`);
 * - `clearedAt`: "Forget my conversations", sign-out and deleting one's data: the keyboard deletes
 *   every conversation saved before it. Turning it off or Plus ending deletes them too.
 */
const ON_KEY = 'flittry.chatMemory';
const AT_KEY = 'flittry.chatMemoryAt';
const CLEARED_KEY = 'flittry.chatMemoryClearedAt';

type State = { on: boolean; at: number; clearedAt: number };

let state: State = {
  on: Settings.get(ON_KEY) === 1,
  at: Number(Settings.get(AT_KEY)) || 0,
  clearedAt: Number(Settings.get(CLEARED_KEY)) || 0,
};
const listeners = new Set<() => void>();

function set(patch: Partial<State>) {
  state = { ...state, ...patch };
  Settings.set({ [ON_KEY]: state.on ? 1 : 0, [AT_KEY]: state.at, [CLEARED_KEY]: state.clearedAt });
  listeners.forEach((l) => l());
}

export const getChatMemory = () => state;

/** Turns Chat Memory on or off (off also forgets the conversations). */
export function setChatMemory(on: boolean, at = Date.now()) {
  if (on === state.on) return;
  set(on ? { on, at } : { on, at, clearedAt: at });
}

/** "Forget my conversations" (also on sign-out and when the data is deleted). */
export function forgetChatMemory() {
  set({ clearedAt: Date.now() });
}

/**
 * The switch as last changed in the keyboard's Settings panel (sent with its edits), when newer
 * than the app's. True when it changed.
 */
export function adoptKeyboardChatMemory(on: unknown, at: number): boolean {
  if (typeof on !== 'boolean' || at <= state.at || on === state.on) return false;
  set(on ? { on, at } : { on, at, clearedAt: at });
  return true;
}

export function subscribeChatMemory(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useChatMemory(): State {
  return useSyncExternalStore(subscribeChatMemory, () => state);
}

const UNLOCKED_SHOWN_KEY = 'flittry.chatMemoryUnlockedShown';

/** The "Unlocked with Plus" screen was shown (once, after Subscription activated). */
export const chatMemoryUnlockedShown = () => Settings.get(UNLOCKED_SHOWN_KEY) === 1;
export const markChatMemoryUnlockedShown = () => Settings.set({ [UNLOCKED_SHOWN_KEY]: 1 });

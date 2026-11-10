import { useSyncExternalStore } from 'react';

import { deleteNotifications, fetchNotifications, readNotifications, type InboxNotification } from '@/lib/backend';

/**
 * The notifications inbox in the app: the list, shared by the Notifications screen and the red dot
 * on Home's bell. Changes show at once (optimistic) and are sent to the backend (Inngest); if one
 * doesn't reach it, the list is loaded again so it never lies for long.
 */
type InboxState = {
  items: InboxNotification[];
  /** `loading` only before the first answer; later loads refresh in place. */
  status: 'idle' | 'loading' | 'ready' | 'error';
};

let state: InboxState = { items: [], status: 'idle' };
const listeners = new Set<() => void>();

function set(next: Partial<InboxState>) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

let loading: Promise<void> | null = null;

/** Loads the inbox from the backend (one load at a time). */
export function loadInbox() {
  loading ??= (async () => {
    if (state.status !== 'ready') set({ status: 'loading' });
    try {
      set({ items: await fetchNotifications(), status: 'ready' });
    } catch {
      // Keep what's shown; only an empty first load becomes an error.
      if (state.status !== 'ready') set({ status: 'error' });
    }
  })().finally(() => {
    loading = null;
  });
  return loading;
}

/** Marks one notification read, or all of them. */
export async function markRead(id?: string) {
  const now = new Date().toISOString();
  if (!state.items.some((n) => !n.readAt && (!id || n.id === id))) return;
  set({ items: state.items.map((n) => (!n.readAt && (!id || n.id === id) ? { ...n, readAt: now } : n)) });
  if (!(await readNotifications(id))) loadInbox();
}

/** Deletes one notification, or all of them. */
export async function remove(id?: string) {
  set({ items: id ? state.items.filter((n) => n.id !== id) : [] });
  if (!(await deleteNotifications(id))) loadInbox();
}

export function useInbox(): InboxState {
  return useSyncExternalStore(subscribe, () => state);
}

/** How many notifications are unread (the red dot on the bell). */
export function useUnreadCount(): number {
  return useSyncExternalStore(subscribe, () => state.items.reduce((n, item) => n + (item.readAt ? 0 : 1), 0));
}

/** The notification's text in the app language, else English, else any. */
export function inboxText(item: InboxNotification, language: string) {
  return item.content[language] ?? item.content.en ?? Object.values(item.content)[0] ?? { title: '', body: '' };
}

import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/keyboard', () => ({ readSharedChats: () => null, writeSharedChats: () => true }));
vi.mock('@/lib/purchases', () => ({ getPlan: () => ({ known: true, plus: true }) }));
vi.mock('@/lib/chatMemory', () => ({ getChatMemory: () => ({ on: true, at: 0, clearedAt: 0 }) }));

const { alive, fit, memoryBody, payload, picked, record, TOTAL_MAX } = await import('./chatMemoryStore');
type SavedChat = import('./chatMemoryStore').SavedChat;

const H = 3_600_000;
const now = 1000 * H;

describe('Chat Memory in the app (same rules as the keyboard)', () => {
  it('starts a conversation, records the pick (a later pick replaces it) and keeps an already matched message put', () => {
    let chats: SavedChat[] = [];
    let p = payload(chats, 'drinks this week?', null, now);
    expect(p).toEqual({ chats: [], known: false, ids: [] });
    let r = record('drinks this week?', -1, 'Hinge match', p, chats, now, 'A');
    chats = r.chats;
    expect(r.chatId).toBe('A');
    chats = picked('only if u pick the place', 'drinks this week?', 'A', chats, now + 1000);
    chats = picked('say less', 'drinks this week?', 'A', chats, now + 2000);
    expect(chats[0].turns.map((t) => [t.who, t.text])).toEqual([['them', 'drinks this week?'], ['me', 'say less']]);

    p = payload(chats, 'drinks this week?', 'A', now + 3000);
    expect(p.known).toBe(true);
    expect(p.chats[0].turns).toEqual([]);
    r = record('drinks this week?', 0, 'Hinge match v2', p, chats, now + 3000);
    expect(r.chats[0].turns).toHaveLength(2);
    expect(r.chats[0].summary).toBe('Hinge match v2');
    expect(memoryBody(p)).toEqual({ chats: p.chats, known: true });
  });

  it('sends the most recent first, with how long ago in seconds, and continues the one the server picks', () => {
    let chats = record('drinks?', -1, 'Hinge', payload([], 'drinks?', null, now), [], now, 'A').chats;
    chats = record('wach ghadi tji?', -1, 'Mom', payload(chats, 'wach ghadi tji?', null, now + 60_000), chats, now + 60_000, 'B').chats;
    const p = payload(chats, 'ok what time?', null, now + 120_000);
    expect(p.ids).toEqual(['B', 'A']);
    expect(p.chats[1].turns[0].ago).toBe(120);
    const r = record('ok what time?', 1, 'Hinge, fixing time', p, chats, now + 120_000);
    expect(r.chatId).toBe('A');
    expect(r.chats.find((c) => c.id === 'A')!.turns).toHaveLength(2);
    // An index the payload doesn't have: a new conversation.
    expect(record('yo', 9, '', p, chats, now + 130_000, 'C').chatId).toBe('C');
  });

  it('keeps 5 conversations (the quietest goes), forgets after 48 h or a Forget, and stays under the size limit', () => {
    let chats: SavedChat[] = [];
    for (let i = 0; i < 6; i++) chats = record(`m${i}`, -1, '', payload(chats, `m${i}`, null, now + i), chats, now + i, `N${i}`).chats;
    expect(chats.map((c) => c.id).sort()).toEqual(['N1', 'N2', 'N3', 'N4', 'N5']);
    expect(alive(chats, now + 49 * H)).toEqual([]);
    expect(alive(chats, now + 10, now + 100)).toEqual([]);
    const turn = { who: 'them' as const, text: 'x'.repeat(600), ago: 1 };
    const big = Array.from({ length: 5 }, () => ({ summary: 's'.repeat(400), turns: Array.from({ length: 10 }, () => turn) }));
    const fitted = fit(big);
    const total = fitted.reduce((sum, c) => sum + c.summary.length + c.turns.reduce((t, x) => t + x.text.length, 0), 0);
    expect(total).toBeLessThanOrEqual(TOTAL_MAX);
    expect(fitted[0].turns.length).toBeGreaterThanOrEqual(fitted[4].turns.length);
  });
});

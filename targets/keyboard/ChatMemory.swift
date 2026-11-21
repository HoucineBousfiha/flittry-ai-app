import Foundation

/// Chat Memory (Flittry Plus, `PLAN.md` → M13): Flittry quietly keeps a copy of each conversation
/// the user gets replies for, so the next replies follow the chat (its stage, its names and plans,
/// what the user already said). Fully invisible once turned on: no indicator, no "new chat" button.
/// The server's AI decides whether a pasted message continues a saved conversation or starts one
/// (`thread` in `src/server/replies.ts`), and starts fresh when unsure.
///
/// What a conversation holds: "them" turns (messages the user pasted) and "me" turns (the reply
/// they picked: probably what they sent), plus a short summary the server writes. Kept **only on
/// this iPhone**, in the App Group (Full Access, which the AI needs anyway); the server keeps
/// nothing. Up to 5 conversations, each forgotten after 48 hours without a new message. Typed text
/// is never recorded.
///
/// The logic is plain Swift on values (no UIKit, no storage), so it can be tested on the Mac.
struct ChatTurn: Codable, Equatable {
    /// "them" or "me".
    var who: String
    var text: String
    /// When (ms).
    var at: Double
}

struct SavedChat: Codable, Equatable {
    var id: String
    var summary: String
    var turns: [ChatTurn]
    /// The last message or pick (ms).
    var updatedAt: Double
}

/// The Chat Memory switch: on or off, and when it was set (ms). The app's and the keyboard's; the
/// newest wins.
struct ChatMemoryChoice: Codable, Equatable {
    var on: Bool
    var at: Double
}

enum ChatMemory {
    static let maxChats = 5
    /// A conversation without a new message for this long is forgotten (ms).
    static let expiry: Double = 48 * 3600 * 1000
    /// Turns kept per conversation on the phone, and sent per conversation (the newest).
    static let keptTurns = 20
    static let sentTurns = 10
    /// The server's limits (`chatMemory` in `src/server/replies.ts`), a little under.
    static let turnMax = 600
    static let summaryMax = 500
    static let totalMax = 8500

    // MARK: - What is sent

    /// The `memory` field of a reply request, and the ids of the conversations in it (in order, so
    /// the server's `index` finds the right one).
    struct Payload: Equatable {
        var chats: [SentChat]
        var known: Bool
        var ids: [String]
    }

    struct SentChat: Equatable {
        var summary: String
        var turns: [(who: String, text: String, ago: Int)]

        static func == (a: SentChat, b: SentChat) -> Bool {
            a.summary == b.summary && a.turns.count == b.turns.count && zip(a.turns, b.turns).allSatisfy { $0.who == $1.who && $0.text == $1.text && $0.ago == $1.ago }
        }
    }

    /// The conversations to send with a request for `message`. When the message was already matched
    /// to a conversation (`matchedId`: the same paste asked again in another mood, or "Write new
    /// replies"), only that one, up to just before that message, with `known`. Else every saved
    /// one, the most recent first, so the server picks (none yet: an empty list, so the server
    /// still writes the first summary).
    static func payload(chats: [SavedChat], message: String, matchedId: String?, now: Double) -> Payload {
        let live = alive(chats, now: now).sorted { $0.updatedAt > $1.updatedAt }
        if let matchedId, let chat = live.first(where: { $0.id == matchedId }) {
            // The turns before this message (it's the last "them" with this text).
            let cut = chat.turns.lastIndex { $0.who == "them" && $0.text == clip(message) } ?? chat.turns.count
            let before = SavedChat(id: chat.id, summary: chat.summary, turns: Array(chat.turns[..<cut]), updatedAt: chat.updatedAt)
            return Payload(chats: fit([sent(before, now: now)]), known: true, ids: [chat.id])
        }
        let picked = Array(live.prefix(maxChats))
        return Payload(chats: fit(picked.map { sent($0, now: now) }), known: false, ids: picked.map(\.id))
    }

    private static func sent(_ chat: SavedChat, now: Double) -> SentChat {
        SentChat(
            summary: String(chat.summary.prefix(summaryMax)),
            turns: chat.turns.suffix(sentTurns).map { ($0.who, String($0.text.prefix(turnMax)), max(0, Int((now - $0.at) / 1000))) }
        )
    }

    /// Keeps the whole under `totalMax` characters: the oldest turns of the least recent
    /// conversations go first (the most recent conversation is first in the list).
    static func fit(_ chats: [SentChat]) -> [SentChat] {
        var result = chats
        func total() -> Int { result.reduce(0) { $0 + $1.summary.count + $1.turns.reduce(0) { $0 + $1.text.count } } }
        var index = result.count - 1
        while total() > totalMax, index >= 0 {
            if result[index].turns.count > (index == 0 ? 1 : 0) {
                result[index].turns.removeFirst()
            } else {
                index -= 1
            }
        }
        return result
    }

    // MARK: - What comes back

    /// The server's answer for `message`: `index` in the payload's conversations (-1: a new one) and
    /// the conversation's new summary. Adds the message to that conversation (unless it was already
    /// there: `known`) and returns the conversations to save and the one the message belongs to.
    static func record(message: String, index: Int, summary: String, payload: Payload, chats: [SavedChat], now: Double, newId: String = UUID().uuidString) -> (chats: [SavedChat], chatId: String) {
        var list = alive(chats, now: now)
        let text = clip(message)
        let summary = String(summary.trimmingCharacters(in: .whitespacesAndNewlines).prefix(summaryMax))
        if index >= 0, index < payload.ids.count, let at = list.firstIndex(where: { $0.id == payload.ids[index] }) {
            if !summary.isEmpty { list[at].summary = summary }
            if !payload.known {
                list[at].turns.append(ChatTurn(who: "them", text: text, at: now))
                list[at].turns = Array(list[at].turns.suffix(keptTurns))
            }
            list[at].updatedAt = now
            return (list, list[at].id)
        }
        let chat = SavedChat(id: newId, summary: summary, turns: [ChatTurn(who: "them", text: text, at: now)], updatedAt: now)
        list.append(chat)
        // Over 5: the one quiet the longest goes.
        if list.count > maxChats {
            list.sort { $0.updatedAt > $1.updatedAt }
            list = Array(list.prefix(maxChats))
        }
        return (list, chat.id)
    }

    /// The user picked `reply` for `message` in conversation `chatId`: it becomes the "me" turn right
    /// after that message (a later pick for the same message replaces it: one reply is sent).
    static func picked(reply: String, message: String, chatId: String, chats: [SavedChat], now: Double) -> [SavedChat] {
        var list = alive(chats, now: now)
        guard let at = list.firstIndex(where: { $0.id == chatId }),
              let them = list[at].turns.lastIndex(where: { $0.who == "them" && $0.text == clip(message) }) else { return list }
        let turn = ChatTurn(who: "me", text: clip(reply), at: now)
        let next = them + 1
        if next < list[at].turns.count, list[at].turns[next].who == "me" {
            list[at].turns[next] = turn
        } else {
            list[at].turns.insert(turn, at: next)
        }
        list[at].turns = Array(list[at].turns.suffix(keptTurns))
        list[at].updatedAt = now
        return list
    }

    /// The conversations still remembered: not quiet for 48 h, and not before "Forget my
    /// conversations" (`clearedAt`, ms).
    static func alive(_ chats: [SavedChat], now: Double, clearedAt: Double = 0) -> [SavedChat] {
        chats.filter { now - $0.updatedAt < expiry && $0.updatedAt > clearedAt }
    }

    private static func clip(_ text: String) -> String {
        String(text.trimmingCharacters(in: .whitespacesAndNewlines).prefix(turnMax))
    }

    /// The JSON the server expects (`memory` on `POST /api/replies`).
    static func json(_ payload: Payload) -> [String: Any] {
        var body: [String: Any] = [
            "chats": payload.chats.map { chat in
                ["summary": chat.summary, "turns": chat.turns.map { ["who": $0.who, "text": $0.text, "ago": min($0.ago, 7 * 24 * 3600)] as [String: Any] }] as [String: Any]
            },
        ]
        if payload.known { body["known"] = true }
        return body
    }
}

// MARK: - Storage (App Group)

extension ChatMemory {
    private static let chatsKey = "flittry.chatMemory"

    private static var defaults: UserDefaults? {
        guard FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: SharedStore.appGroup) != nil else { return nil }
        return UserDefaults(suiteName: SharedStore.appGroup)
    }

    /// The newest switch: the app's (its settings) or the keyboard's own (its Settings panel, saved
    /// with the keyboard's edits, which the app adopts when it opens).
    static func choice(settings: SharedSettings?) -> ChatMemoryChoice? {
        let edits = SharedStore.keyboardEdits()
        let own = edits.flatMap { e in e.chatMemory.map { ChatMemoryChoice(on: $0, at: e.at) } }
        return [own, settings?.chatMemory].compactMap { $0 }.max { $0.at < $1.at }
    }

    /// On, with Plus (the app's word; unknown in an older app: the server decides), and the App
    /// Group readable (Full Access).
    static func isOn(settings: SharedSettings?, hasFullAccess: Bool) -> Bool {
        hasFullAccess && settings?.plus != false && choice(settings: settings)?.on == true
    }

    static func saveChoice(_ on: Bool, settings: SharedSettings?) {
        SharedStore.saveEdits(chatMemory: on, settings: settings)
        if !on { erase() }
    }

    /// The saved conversations still remembered. Turned off, Plus ended or "Forget my
    /// conversations" in the app: they're deleted here.
    static func load(settings: SharedSettings?, hasFullAccess: Bool) -> [SavedChat] {
        guard let defaults, let json = defaults.string(forKey: chatsKey), let data = json.data(using: .utf8),
              let chats = try? JSONDecoder().decode([SavedChat].self, from: data) else { return [] }
        let off = choice(settings: settings)?.on != true || settings?.plus == false
        if off {
            erase()
            return []
        }
        let now = Date().timeIntervalSince1970 * 1000
        let kept = alive(chats, now: now, clearedAt: settings?.chatMemoryClearedAt ?? 0)
        if kept.count != chats.count { save(kept) }
        return kept
    }

    static func save(_ chats: [SavedChat]) {
        guard let defaults else { return }
        if chats.isEmpty { defaults.removeObject(forKey: chatsKey); return }
        guard let data = try? JSONEncoder().encode(chats), let json = String(data: data, encoding: .utf8) else { return }
        defaults.set(json, forKey: chatsKey)
    }

    static func erase() {
        defaults?.removeObject(forKey: chatsKey)
    }
}

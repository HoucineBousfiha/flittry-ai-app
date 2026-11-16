import Foundation

/// One emoji of the list (`Emoji.json`, made by scripts/make-emoji-data.mjs).
struct EmojiItem {
    let emoji: String
    /// [English, French, Arabic] names, for VoiceOver.
    let names: [String]
    /// Names and keywords in the three languages, folded (see `EmojiData.fold`).
    let search: String
    /// The five skin tones, light to dark; empty when the emoji has none (or iOS can't draw them).
    let tones: [String]
    /// Two people (handshake, kiss, couple, holding hands): the 25 versions with a tone each,
    /// person 1's tone × 5 + person 2's; empty otherwise (or when iOS can't draw them).
    var pairs: [String] = []
}

struct EmojiCategory {
    /// recents, people, nature, food, activity, travel, objects, symbols, flags
    let id: String
    var items: [EmojiItem]
}

/// The emoji list, recents and skin-tone choices. Drawn by iOS's own emoji font, so they look
/// exactly like Apple's keyboard; nothing here is an image.
final class EmojiData {
    static let shared = EmojiData()

    /// Loaded on first use (when the emoji keyboard first opens), off the main thread.
    private(set) var categories: [EmojiCategory] = []
    private var byEmoji: [String: EmojiItem] = [:]
    private(set) var isLoaded = false
    private var loading = false
    private var waiting: [() -> Void] = []

    private let defaults = UserDefaults.standard
    private static let recentsKey = "flittry.emojiRecents"
    private static let tonesKey = "flittry.emojiTones"
    private static let maxRecents = 30

    /// Frees the list (iOS memory warning, while the emoji keyboard isn't showing): ~1,900 emojis
    /// with their names in three languages. It loads again the next time the emoji keyboard opens.
    func unload() {
        guard isLoaded, !loading else { return }
        categories = []
        byEmoji = [:]
        isLoaded = false
    }

    /// Calls `done` on the main thread once the list is ready.
    func load(_ done: @escaping () -> Void) {
        if isLoaded { return done() }
        waiting.append(done)
        guard !loading else { return }
        loading = true
        DispatchQueue.global(qos: .userInitiated).async {
            let categories = Self.read()
            DispatchQueue.main.async {
                self.categories = categories
                for category in categories {
                    for item in category.items {
                        self.byEmoji[item.emoji] = item
                        // A two-tone version (🫱🏻‍🫲🏿) leads back to its emoji (🤝), for Frequently Used.
                        for pair in item.pairs where self.byEmoji[pair] == nil { self.byEmoji[pair] = item }
                    }
                }
                self.isLoaded = true
                self.loading = false
                self.waiting.forEach { $0() }
                self.waiting.removeAll()
            }
        }
    }

    private static func read() -> [EmojiCategory] {
        guard let url = Bundle.main.url(forResource: "Emoji", withExtension: "json"),
              let data = try? Data(contentsOf: url),
              let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let categories = json["categories"] as? [[String: Any]] else { return [] }
        let newest = newestEmojiVersion
        return categories.compactMap { category in
            guard let id = category["id"] as? String, let rows = category["emojis"] as? [[Any]] else { return nil }
            let items: [EmojiItem] = rows.compactMap { row in
                guard row.count >= 4, let emoji = row[0] as? String, let version = (row[1] as? NSNumber)?.doubleValue,
                      version <= newest, let names = row[2] as? [String], let search = row[3] as? String else { return nil }
                var tones: [String] = []
                if row.count >= 6, let list = row[4] as? [String], let toneVersion = (row[5] as? NSNumber)?.doubleValue, toneVersion <= newest {
                    tones = list
                }
                var pairs: [String] = []
                if !tones.isEmpty, row.count >= 8, let list = row[6] as? [String], list.count == 25,
                   let pairVersion = (row[7] as? NSNumber)?.doubleValue, pairVersion <= newest {
                    pairs = list
                }
                return EmojiItem(emoji: emoji, names: names, search: search, tones: tones, pairs: pairs)
            }
            return EmojiCategory(id: id, items: items)
        }
    }

    /// The newest Emoji version this iOS can draw (Apple adds each one in a spring x.4 update).
    /// Newer emojis are left out, so the user never sees an empty box.
    static var newestEmojiVersion: Double {
        if #available(iOS 27.4, *) { return 18.0 }
        if #available(iOS 26.4, *) { return 17.0 }
        if #available(iOS 18.4, *) { return 16.0 }
        if #available(iOS 17.4, *) { return 15.1 }
        return 15.0
    }

    // MARK: Recents

    /// Most recent first. Stored in the keyboard only (never sent anywhere).
    var recents: [String] {
        (defaults.stringArray(forKey: Self.recentsKey) ?? []).filter { byEmoji[base(of: $0)] != nil || !isLoaded }
    }

    func addRecent(_ emoji: String) {
        var list = defaults.stringArray(forKey: Self.recentsKey) ?? []
        list.removeAll { $0 == emoji }
        list.insert(emoji, at: 0)
        defaults.set(Array(list.prefix(Self.maxRecents)), forKey: Self.recentsKey)
    }

    // MARK: Skin tones

    /// The tone the user last picked for this emoji (Apple remembers it per emoji).
    func preferred(_ item: EmojiItem) -> String {
        guard !item.tones.isEmpty, let saved = (defaults.dictionary(forKey: Self.tonesKey) as? [String: String])?[item.emoji] else { return item.emoji }
        return saved
    }

    func setPreferred(_ emoji: String, for item: EmojiItem) {
        var saved = (defaults.dictionary(forKey: Self.tonesKey) as? [String: String]) ?? [:]
        saved[item.emoji] = emoji == item.emoji ? nil : emoji
        defaults.set(saved, forKey: Self.tonesKey)
    }

    func item(for emoji: String) -> EmojiItem? { byEmoji[base(of: emoji)] }

    /// The emoji without its skin tone (as listed).
    private func base(of emoji: String) -> String {
        if byEmoji[emoji] != nil { return emoji }
        let tones: Set<Unicode.Scalar> = ["\u{1F3FB}", "\u{1F3FC}", "\u{1F3FD}", "\u{1F3FE}", "\u{1F3FF}"]
        var scalars = String.UnicodeScalarView()
        scalars.append(contentsOf: emoji.unicodeScalars.filter { !tones.contains($0) })
        let plain = String(scalars)
        if byEmoji[plain] != nil { return plain }
        // Some bases are listed with U+FE0F (🕵️) while their toned versions are not (🕵🏻).
        return byEmoji.keys.first { $0.unicodeScalars.filter { $0 != "\u{FE0F}" }.elementsEqual(plain.unicodeScalars.filter { $0 != "\u{FE0F}" }) } ?? emoji
    }

    // MARK: Search

    /// Emojis whose names or keywords (English, French or Arabic) contain every word typed.
    /// Names that start with the query come first.
    func search(_ query: String, limit: Int = 60) -> [EmojiItem] {
        let words = Self.fold(query).split(separator: " ").map(String.init)
        guard !words.isEmpty else { return [] }
        let whole = words.joined(separator: " ")
        var first: [EmojiItem] = []
        var rest: [EmojiItem] = []
        for category in categories {
            for item in category.items where words.allSatisfy({ item.search.contains($0) }) {
                let startsWith = item.search.hasPrefix(whole) || item.search.contains("|" + whole)
                if startsWith { first.append(item) } else { rest.append(item) }
            }
        }
        return Array((first + rest).prefix(limit))
    }

    /// Lowercase, no accents or Arabic vowel marks, unified Arabic letters, plain spaces and
    /// apostrophes. Same as `fold` in scripts/make-emoji-data.mjs.
    static func fold(_ text: String) -> String {
        var s = text.lowercased().folding(options: [.diacriticInsensitive], locale: nil)
        s = String(String.UnicodeScalarView(s.unicodeScalars.filter { !(0x064B...0x065F).contains($0.value) && $0.value != 0x0670 && $0.value != 0x0640 }))
        for (from, to) in [("أ", "ا"), ("إ", "ا"), ("آ", "ا"), ("ٱ", "ا"), ("ى", "ي"), ("ة", "ه"), ("’", "'"), ("‘", "'"), ("`", "'")] {
            s = s.replacingOccurrences(of: from, with: to)
        }
        return s.split(whereSeparator: { $0.isWhitespace }).joined(separator: " ")
    }
}

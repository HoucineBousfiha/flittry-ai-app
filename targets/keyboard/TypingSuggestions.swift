import Foundation

/// The suggestions bar's plain logic (no UIKit, tested on the Mac with `npm run test:keyboard`):
/// which word is being typed, which three suggestions to show and in what order, and how to put
/// one in. The words themselves come from Apple's spell checker and the user's own words
/// (`Suggester` in SuggestionBar.swift). Decided with Houcine (2026-11-16): a suggestion is never
/// applied on its own, only when tapped, so slang, Darija and Arabizi are never "fixed" away.
enum TypingSuggestions {
    struct Suggestion: Equatable {
        enum Kind: Equatable {
            /// What the user typed, kept as is (shown in quotes when it isn't a known word).
            case typed
            /// The likely spelling of a word the checker doesn't know (highlighted).
            case fix
            /// A longer word that starts with what's typed, or the user's own shortcut.
            case completion
        }

        let text: String
        let kind: Kind
        /// Shown in the middle, highlighted: the best guess.
        var highlighted = false
    }

    /// The word right before the cursor: letters and digits of any script, with apostrophes and
    /// hyphens inside it ("don't", "aujourd'hui", "c-a-d"). Nil after a space or punctuation.
    static func currentWord(before text: String) -> String? {
        var word: [Character] = []
        for character in text.reversed() {
            if character.isLetter || character.isNumber || character.unicodeScalars.allSatisfy({ CharacterSet.nonBaseCharacters.contains($0) }) {
                word.append(character)
            } else if (character == "'" || character == "’" || character == "-"), !word.isEmpty {
                word.append(character)
            } else {
                break
            }
        }
        // A trailing apostrophe or hyphen ("rock-") isn't part of the word yet.
        while let last = word.last, last == "'" || last == "’" || last == "-" { word.removeLast() }
        let result = String(word.reversed())
        return result.isEmpty ? nil : result
    }

    /// Copies the typed word's capitals onto a suggestion: "Hello" → "Hello", "HELLO" → "HELLO".
    static func matchCase(_ suggestion: String, like typed: String) -> String {
        let letters = typed.filter(\.isLetter)
        guard !letters.isEmpty else { return suggestion }
        if letters.count > 1, letters.allSatisfy({ $0.isUppercase }) { return suggestion.uppercased() }
        if let first = letters.first, first.isUppercase, let s = suggestion.first, s.isLowercase {
            return s.uppercased() + suggestion.dropFirst()
        }
        return suggestion
    }

    /// The three suggestions, Apple's way (mirrored in Arabic by the bar):
    /// - a word the checker doesn't know: [“typed”] [fix, highlighted] [next fix or completion];
    /// - a known word, or one still being typed: [typed] [best completion] [next completion].
    /// The user's own shortcut ("omw" → "On my way!") comes first among the others. Duplicates and
    /// suggestions equal to the typed word are left out. Empty when there's nothing worth showing.
    static func pick(typed: String, misspelled: Bool, fixes: [String], completions: [String], shortcut: String? = nil) -> [Suggestion] {
        var others: [Suggestion] = []
        var seen: Set<String> = [typed.lowercased()]
        func add(_ text: String, _ kind: Suggestion.Kind) {
            let shown = kind == .completion && shortcut == text ? text : matchCase(text, like: typed)
            let key = shown.lowercased()
            guard !shown.isEmpty, !seen.contains(key) else { return }
            seen.insert(key)
            others.append(Suggestion(text: shown, kind: kind))
        }
        if let shortcut { add(shortcut, .completion) }
        if misspelled { fixes.forEach { add($0, .fix) } }
        completions.forEach { add($0, .completion) }
        guard !others.isEmpty else { return [] }
        var middle = others.removeFirst()
        // Highlighted: a fix of an unknown word, or the user's shortcut.
        middle.highlighted = middle.kind == .fix || (shortcut != nil && middle.text == shortcut)
        var result = [Suggestion(text: typed, kind: .typed), middle]
        if let third = others.first { result.append(third) }
        return result
    }

    /// Auto-correct (a switch in the keyboard's Settings panel, off by default; Houcine,
    /// 2026-11-16): the fix put in when a space is typed, only the highlighted fix of a word the
    /// checker doesn't know (never a completion, never the user's shortcut, never a Darija or
    /// Arabizi word: those are known, see `LocalWords`).
    static func autocorrection(in suggestions: [Suggestion]) -> Suggestion? {
        suggestions.first { $0.kind == .fix && $0.highlighted }
    }

    /// Delete right after an auto-correct puts the typed word back: how many characters to delete
    /// (the fix and its space) and what to type instead (the word as typed, the space gone, as a
    /// delete would). Nil when the text no longer ends with that fix.
    static func undo(before text: String, original: String, replacement: String) -> (delete: Int, insert: String)? {
        guard text.hasSuffix(replacement + " ") else { return nil }
        return (replacement.count + 1, original)
    }

    /// Putting a suggestion in: how many characters to delete before the cursor (the typed word),
    /// and what to type instead (the suggestion and a space).
    static func replacement(for word: String, with suggestion: Suggestion) -> (delete: Int, insert: String) {
        (word.count, suggestion.text + " ")
    }
}

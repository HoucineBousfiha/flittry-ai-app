import UIKit

/// Finds the words for the suggestions bar: Apple's spell checker (`UITextChecker`) in the active
/// keyboard language, plus the user's own words (`UILexicon`: contact names and text shortcuts).
/// Nothing is bundled and nothing leaves the iPhone. The order is decided by `TypingSuggestions`.
final class Suggester {
    private let checker = UITextChecker()
    /// The user's text shortcuts ("omw" → "On my way!"), by what they type, lowercased.
    private var shortcuts: [String: String] = [:]
    /// Words the user has (contact names): never shown as misspelled.
    private var ownWords: Set<String> = []
    private lazy var available = UITextChecker.availableLanguages

    func setLexicon(_ lexicon: UILexicon) {
        var shortcuts: [String: String] = [:]
        var own: Set<String> = []
        for entry in lexicon.entries {
            let typed = entry.userInput.lowercased()
            if entry.userInput == entry.documentText {
                own.insert(typed)
            } else if !typed.isEmpty {
                shortcuts[typed] = entry.documentText
            }
        }
        self.shortcuts = shortcuts
        ownWords = own
    }

    /// The checker's language for a keyboard layout ("pt-BR" → "pt_BR", "fr" → "fr_FR"…). Nil when
    /// iOS has no spell checker for it: only the user's shortcuts are suggested then.
    private func language(for code: String) -> String? {
        let wanted = code.replacingOccurrences(of: "-", with: "_")
        if available.contains(wanted) { return wanted }
        let base = String(wanted.prefix { $0 != "_" })
        return available.first { $0 == base || $0.hasPrefix(base + "_") }
    }

    func suggestions(for word: String, languageCode: String) -> [TypingSuggestions.Suggestion] {
        let shortcut = shortcuts[word.lowercased()]
        guard let language = language(for: languageCode) else {
            return TypingSuggestions.pick(typed: word, misspelled: false, fixes: [], completions: [], shortcut: shortcut)
        }
        let range = NSRange(location: 0, length: (word as NSString).length)
        let unknown = checker.rangeOfMisspelledWord(in: word, range: range, startingAt: 0, wrap: false, language: language).location != NSNotFound
        // The user's own words and Darija / Arabizi (`LocalWords`) are never "fixed".
        let misspelled = unknown && !ownWords.contains(word.lowercased()) && !LocalWords.isLocal(word)
        let fixes = misspelled ? Array((checker.guesses(forWordRange: range, in: word, language: language) ?? []).prefix(3)) : []
        // Completions only once a few letters are in: one or two letters suggest too much at random.
        let completions = word.count >= 2 ? Array((checker.completions(forPartialWordRange: range, in: word, language: language) ?? []).prefix(3)) : []
        return TypingSuggestions.pick(typed: word, misspelled: misspelled, fixes: fixes, completions: completions, shortcut: shortcut)
    }
}

/// The row of three suggestions, in the paste field's place while a word is being typed (decided
/// with Houcine, 2026-11-16: same keyboard height). The typed word on the side (in quotes when it
/// isn't a known word), the best guess in the middle (highlighted when it's a fix), another on the
/// other side. Tap to put one in; nothing changes without a tap. Mirrored in Arabic.
final class SuggestionBar: UIView {
    var onPick: ((TypingSuggestions.Suggestion) -> Void)?
    /// VoiceOver hint on each suggestion ("Replaces the word you're typing").
    var hint = ""

    private var items: [TypingSuggestions.Suggestion] = []
    private let buttons = (0..<3).map { _ in SoftButton(cornerRadius: 12) }
    private let dividers = (0..<2).map { _ in UIView() }
    private var theme = KeyboardTheme.light
    private var isRTL = false

    override init(frame: CGRect) {
        super.init(frame: frame)
        isAccessibilityElement = false
        accessibilityContainerType = .semanticGroup
        for (i, button) in buttons.enumerated() {
            button.titleLabel?.font = .flittry(16, .medium)
            button.titleLabel?.lineBreakMode = .byTruncatingMiddle
            button.titleLabel?.adjustsFontSizeToFitWidth = true
            button.titleLabel?.minimumScaleFactor = 0.75
            button.surface.showsShadow = false
            button.addAction(UIAction { [weak self] _ in self?.tapped(i) }, for: .touchUpInside)
            addSubview(button)
        }
        dividers.forEach { addSubview($0) }
        isHidden = true
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    func apply(theme: KeyboardTheme) {
        self.theme = theme
        dividers.forEach { $0.backgroundColor = theme.ink.withAlphaComponent(0.12) }
        show(items, rtl: isRTL)
    }

    /// The suggestions to show (`TypingSuggestions.pick`: 0, 2 or 3 of them).
    func show(_ items: [TypingSuggestions.Suggestion], rtl: Bool) {
        self.items = items
        isRTL = rtl
        let hasFix = items.contains { $0.kind == .fix }
        for (i, button) in buttons.enumerated() {
            guard i < items.count else {
                button.isHidden = true
                continue
            }
            let item = items[i]
            button.isHidden = false
            // The typed word in quotes when the checker doesn't know it, like Apple's bar.
            let title = item.kind == .typed && hasFix ? "“\(item.text)”" : item.text
            button.setTitle(title, for: .normal)
            button.accessibilityLabel = item.text
            button.accessibilityHint = hint
            // Only the highlighted one has a surface; the others are plain text on the keyboard.
            button.style = .letter(theme)
            button.surface.alpha = item.highlighted ? 1 : 0
            button.setTitleColor(theme.ink, for: .normal)
            button.titleLabel?.font = .flittry(16, item.highlighted ? .semibold : .medium)
        }
        dividers.forEach { $0.isHidden = items.count < 3 }
        setNeedsLayout()
    }

    private func tapped(_ index: Int) {
        guard index < items.count else { return }
        onPick?(items[index])
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        let count = max(1, items.count)
        let width = bounds.width / CGFloat(count == 2 ? 2 : 3)
        // Typed on the leading side, the best guess next (in the middle with three), then the
        // other; mirrored in Arabic.
        let count3 = min(items.count, 3)
        for index in 0..<count3 {
            let visual = isRTL ? (count3 - 1 - index) : index
            buttons[index].frame = CGRect(x: CGFloat(visual) * width, y: 0, width: width, height: bounds.height).insetBy(dx: 3, dy: 2)
        }
        for (i, divider) in dividers.enumerated() {
            divider.frame = CGRect(x: width * CGFloat(i + 1) - 0.5, y: bounds.height * 0.25, width: 1, height: bounds.height * 0.5)
        }
    }
}

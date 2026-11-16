import UIKit

/// The input view. It lets the keys play the iPhone's own click, which iOS only plays when the
/// user turned keyboard sounds on (and the keyboard has Full Access), like Apple's keyboard.
final class FlittryInputView: UIInputView, UIInputViewAudioFeedback {
    var enableInputClicksWhenVisible: Bool { true }
}

/// Entry point of the Flittry keyboard extension (NSExtensionPrincipalClass in Info.plist).
/// Typing only for now: the AI panel and moods come later (M5).
final class KeyboardViewController: UIInputViewController {
    private let keyboardView = KeyboardView()
    /// Apple's spell checker and the user's own words, for the suggestions bar.
    private let suggester = Suggester()
    private var heightConstraint: NSLayoutConstraint?
    private var clipboardTimer: Timer?
    /// The last key typed was a space (for "double space types a period").
    private var lastWasSpace = false
    /// The theme last given to the keys: they're only repainted when it changes.
    private var isDarkTheme: Bool?
    /// Suggestions are worked out once per burst of changes, right after the key press.
    private var suggestionsQueued = false
    /// The last auto-correct (the word as typed and its fix): a delete right after puts it back.
    private var lastAutocorrect: (original: String, replacement: String)?
    /// Words put back by the user after an auto-correct: not corrected again while the keyboard is up.
    private var keptWords: Set<String> = []

    override func viewDidLoad() {
        super.viewDidLoad()
        // Crash reports first, so a crash while setting up is caught too.
        CrashReporter.install()
        let input = FlittryInputView(frame: .zero, inputViewStyle: .keyboard)
        input.allowsSelfSizing = true
        inputView = input

        keyboardView.translatesAutoresizingMaskIntoConstraints = false
        keyboardView.delegate = self
        input.addSubview(keyboardView)
        NSLayoutConstraint.activate([
            keyboardView.leadingAnchor.constraint(equalTo: input.leadingAnchor),
            keyboardView.trailingAnchor.constraint(equalTo: input.trailingAnchor),
            keyboardView.topAnchor.constraint(equalTo: input.topAnchor),
            keyboardView.bottomAnchor.constraint(equalTo: input.bottomAnchor),
        ])
        let height = input.heightAnchor.constraint(equalToConstant: KeyboardView.height(landscape: false, rows: keyboardView.keyRows))
        height.priority = UILayoutPriority(999)
        height.isActive = true
        heightConstraint = height
        // The user's own words (contact names, text shortcuts), for the suggestions.
        requestSupplementaryLexicon { [weak self] lexicon in self?.suggester.setLexicon(lexicon) }
    }

    override func viewWillAppear(_ animated: Bool) {
        super.viewWillAppear(animated)
        // The app's settings and the status the app shows (both need Full Access, an iOS rule).
        keyboardView.sharedSettings = SharedStore.settings()
        SharedStore.reportOpened(hasFullAccess: hasFullAccess)
        let settings = keyboardView.sharedSettings
        CrashReporter.sendPending(dsn: settings?.sentryDsn, environment: settings?.environment, enabled: settings?.crashReports != false, hasFullAccess: hasFullAccess)
        refresh()
        keyboardView.hasFullAccess = hasFullAccess
        keyboardView.checkClipboard()
        // The user can copy a message in the chat while the keyboard stays up, and iOS sends a
        // keyboard no notice of that: a light check each second (changeCount only).
        clipboardTimer?.invalidate()
        clipboardTimer = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in
            self?.keyboardView.checkClipboard()
        }
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        // iOS's edge gestures (Control Center, going Home) hold touches near the screen's edges back
        // for a moment, so the side keys (q, a, p, l) and the bottom row felt late or missed a fast
        // tap. Apple's keyboard isn't held back, and neither is Flittry's.
        view.window?.gestureRecognizers?.forEach { $0.delaysTouchesBegan = false }
    }

    override func didReceiveMemoryWarning() {
        super.didReceiveMemoryWarning()
        // Let go of what can be rebuilt first, so iOS doesn't close the keyboard (it's switched back
        // to Apple's). Keyboards get far less memory than apps.
        let screen = keyboardView.screenName
        let freed = keyboardView.releaseMemory()
        let settings = keyboardView.sharedSettings
        CrashReporter.memoryWarning(dsn: settings?.sentryDsn, environment: settings?.environment, enabled: settings?.crashReports != false, hasFullAccess: hasFullAccess, screen: screen, freed: freed)
    }

    override func viewWillLayoutSubviews() {
        super.viewWillLayoutSubviews()
        heightConstraint?.constant = KeyboardView.height(landscape: isLandscape, searching: keyboardView.isSearching, rows: keyboardView.keyRows)
        keyboardView.showsGlobe = needsInputModeSwitchKey
    }

    override func viewWillDisappear(_ animated: Bool) {
        super.viewWillDisappear(animated)
        keyboardView.endEmojiSearch()
        // Replies kept for the pasted message live only while the keyboard is up.
        keyboardView.forgetReplies()
        lastAutocorrect = nil
        keptWords.removeAll()
        clipboardTimer?.invalidate()
        clipboardTimer = nil
    }

    private var isLandscape: Bool {
        view.bounds.width > (view.window?.windowScene?.screen.bounds.height ?? UIScreen.main.bounds.height)
    }

    override func textDidChange(_ textInput: UITextInput?) {
        super.textDidChange(textInput)
        refresh()
    }

    override func traitCollectionDidChange(_ previous: UITraitCollection?) {
        super.traitCollectionDidChange(previous)
        refresh()
    }

    /// Theme, return key label and automatic capitals, from the text field being typed in.
    private func refresh() {
        let proxy = textDocumentProxy
        let dark: Bool
        switch (SharedStore.appearance, proxy.keyboardAppearance ?? .default) {
        // Picked in the keyboard's Settings panel.
        case ("light", _): dark = false
        case ("dark", _): dark = true
        // "Device": the text field's appearance, else the iPhone's.
        case (_, .dark): dark = true
        case (_, .light): dark = false
        default: dark = traitCollection.userInterfaceStyle == .dark
        }
        // Every key is repainted when the theme is set: only when it really changes (this runs on
        // every key typed).
        if isDarkTheme != dark {
            isDarkTheme = dark
            keyboardView.theme = dark ? .dark : .light
        }
        keyboardView.returnTitle = Self.returnTitle(for: proxy.returnKeyType ?? .default)
        keyboardView.returnSymbol = Self.returnSymbol(for: proxy.returnKeyType ?? .default)
        // Capitals at once (the next key typed needs them).
        keyboardView.setAutoShift(shouldCapitalize())
        scheduleSuggestions()
    }

    /// Apple's spell checker takes a few milliseconds: it runs just after the key press is done
    /// (the letter is already in), once for a burst of changes (a key typed also sends
    /// `textDidChange`), so typing never waits on it.
    private func scheduleSuggestions() {
        guard !suggestionsQueued else { return }
        suggestionsQueued = true
        DispatchQueue.main.async { [weak self] in
            guard let self else { return }
            self.suggestionsQueued = false
            self.updateSuggestions()
        }
    }

    /// Suggestions for the word before the cursor, unless the text field turns spell checking off
    /// (email, links, codes) or the cursor is inside a word.
    private func updateSuggestions() {
        guard let word = checkedWord() else {
            keyboardView.suggestions = []
            return
        }
        keyboardView.suggestions = suggester.suggestions(for: word, languageCode: keyboardView.languageCode)
    }

    /// The word before the cursor, when the text field allows spell checking (not email, links,
    /// codes) and the cursor isn't inside a word; nil otherwise.
    private func checkedWord() -> String? {
        let proxy = textDocumentProxy
        let noChecking: Set<UIKeyboardType> = [.URL, .emailAddress, .numberPad, .phonePad, .decimalPad, .asciiCapableNumberPad, .namePhonePad, .webSearch]
        let after = proxy.documentContextAfterInput ?? ""
        guard proxy.autocorrectionType != .no, proxy.spellCheckingType != .no,
              !noChecking.contains(proxy.keyboardType ?? .default),
              after.first.map({ !($0.isLetter || $0.isNumber) }) ?? true else { return nil }
        return TypingSuggestions.currentWord(before: proxy.documentContextBeforeInput ?? "")
    }

    /// Auto-correct on space (when it's on): the word just typed is replaced by its highlighted fix
    /// and a space. Worked out now for the word really before the cursor (the bar may lag a key).
    private func autocorrectOnSpace() -> Bool {
        guard SharedStore.autocorrect, let word = checkedWord(), !keptWords.contains(word.lowercased()),
              let fix = TypingSuggestions.autocorrection(in: suggester.suggestions(for: word, languageCode: keyboardView.languageCode)) else { return false }
        let (delete, insert) = TypingSuggestions.replacement(for: word, with: fix)
        for _ in 0..<delete { textDocumentProxy.deleteBackward() }
        textDocumentProxy.insertText(insert)
        lastAutocorrect = (word, fix.text)
        return true
    }

    /// Whether the next letter starts a sentence or a word, as the text field asks.
    private func shouldCapitalize() -> Bool {
        let before = textDocumentProxy.documentContextBeforeInput ?? ""
        switch textDocumentProxy.autocapitalizationType ?? .sentences {
        case .none:
            return false
        case .allCharacters:
            return true
        case .words:
            return before.isEmpty || before.last?.isWhitespace == true
        case .sentences:
            let trimmed = before.replacingOccurrences(of: " ", with: "")
            if before.isEmpty || before.hasSuffix("\n") { return true }
            guard before.hasSuffix(" "), let last = trimmed.last else { return trimmed.isEmpty }
            return ".!?".contains(last)
        @unknown default:
            return false
        }
    }

    /// Icons for the common return keys; the others ("go", "join"…) keep their word.
    private static func returnSymbol(for type: UIReturnKeyType) -> String? {
        switch type {
        case .default: return "return"
        case .send: return "paperplane.fill"
        case .google, .search, .yahoo: return "magnifyingglass"
        case .next, .continue: return "arrow.right"
        case .done: return "checkmark"
        default: return nil
        }
    }

    private static func returnTitle(for type: UIReturnKeyType) -> String {
        switch type {
        case .go: return "go"
        case .google, .search, .yahoo: return "search"
        case .join: return "join"
        case .next: return "next"
        case .route: return "route"
        case .send: return "send"
        case .done: return "done"
        case .emergencyCall: return "Emergency"
        case .continue: return "continue"
        default: return "return"
        }
    }
}

extension KeyboardViewController: KeyboardViewDelegate {
    func keyboardView(_ view: KeyboardView, insert text: String) {
        lastWasSpace = false
        lastAutocorrect = nil
        textDocumentProxy.insertText(text)
        refresh()
    }

    func keyboardViewSpace(_ view: KeyboardView) {
        lastAutocorrect = nil
        if autocorrectOnSpace() {
            lastWasSpace = true
            refresh()
            return
        }
        // Double space after a word types ". ", like Apple's keyboard.
        let before = textDocumentProxy.documentContextBeforeInput ?? ""
        if lastWasSpace, before.hasSuffix(" "), let previous = before.dropLast().last, previous.isLetter || previous.isNumber {
            textDocumentProxy.deleteBackward()
            textDocumentProxy.insertText(". ")
            lastWasSpace = false
        } else {
            textDocumentProxy.insertText(" ")
            lastWasSpace = true
        }
        refresh()
    }

    func keyboardViewDelete(_ view: KeyboardView) {
        lastWasSpace = false
        // Right after an auto-correct: the word comes back as typed, and stays (not corrected again).
        if let last = lastAutocorrect,
           let undo = TypingSuggestions.undo(before: textDocumentProxy.documentContextBeforeInput ?? "", original: last.original, replacement: last.replacement) {
            lastAutocorrect = nil
            keptWords.insert(last.original.lowercased())
            for _ in 0..<undo.delete { textDocumentProxy.deleteBackward() }
            textDocumentProxy.insertText(undo.insert)
            refresh()
            return
        }
        lastAutocorrect = nil
        textDocumentProxy.deleteBackward()
        refresh()
    }

    /// Deletes back to the start of the previous word (held delete, after a moment).
    func keyboardViewDeleteWord(_ view: KeyboardView) {
        lastWasSpace = false
        lastAutocorrect = nil
        let before = textDocumentProxy.documentContextBeforeInput ?? ""
        guard !before.isEmpty else { return }
        let trailingSpaces = before.reversed().prefix { $0.isWhitespace }.count
        let word = before.dropLast(trailingSpaces).reversed().prefix { !$0.isWhitespace }.count
        for _ in 0..<max(1, trailingSpaces + word) { textDocumentProxy.deleteBackward() }
        refresh()
    }

    func keyboardViewReturn(_ view: KeyboardView) {
        lastWasSpace = false
        textDocumentProxy.insertText("\n")
        refresh()
    }

    func keyboardViewNextKeyboard(_ view: KeyboardView) {
        advanceToNextInputMode()
    }

    func keyboardViewSettingsChanged(_ view: KeyboardView) {
        refresh()
    }

    /// A suggestion tapped: the typed word goes, the suggestion and a space come in.
    func keyboardView(_ view: KeyboardView, replaceCurrentWordWith suggestion: TypingSuggestions.Suggestion) {
        lastAutocorrect = nil
        guard let word = TypingSuggestions.currentWord(before: textDocumentProxy.documentContextBeforeInput ?? "") else { return }
        let (delete, insert) = TypingSuggestions.replacement(for: word, with: suggestion)
        for _ in 0..<delete { textDocumentProxy.deleteBackward() }
        textDocumentProxy.insertText(insert)
        // Like a typed space: a second space types ". ".
        lastWasSpace = true
        refresh()
    }

    func keyboardViewTextBefore(_ view: KeyboardView) -> String? {
        textDocumentProxy.documentContextBeforeInput
    }

    func keyboardViewMessage(_ view: KeyboardView) -> String {
        let proxy = textDocumentProxy
        return (proxy.documentContextBeforeInput ?? "") + (proxy.selectedText ?? "") + (proxy.documentContextAfterInput ?? "")
    }

    /// Keyboards can't select all: move the cursor to the end of what iOS shows us, delete it
    /// character by character, then type the new text. Only what `keyboardViewMessage` read is
    /// touched (iOS may hide text far from the cursor in long notes).
    func keyboardView(_ view: KeyboardView, replaceMessageWith text: String) {
        let proxy = textDocumentProxy
        let after = proxy.documentContextAfterInput ?? ""
        let selected = proxy.selectedText ?? ""
        if !selected.isEmpty { proxy.deleteBackward() }
        if !after.isEmpty { proxy.adjustTextPosition(byCharacterOffset: after.count) }
        // iOS updates the context after the cursor moves: read the text before it on the next turn.
        DispatchQueue.main.async {
            let before = proxy.documentContextBeforeInput ?? ""
            for _ in 0..<before.count { proxy.deleteBackward() }
            proxy.insertText(text)
        }
    }

    func keyboardViewHeightDidChange(_ view: KeyboardView) {
        heightConstraint?.constant = KeyboardView.height(landscape: isLandscape, searching: view.isSearching, rows: view.keyRows)
    }
}

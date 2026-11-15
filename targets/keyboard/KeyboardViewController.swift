import UIKit

/// The input view. No key click sound: Flittry gives haptic feedback only.
final class FlittryInputView: UIInputView {}

/// Entry point of the Flittry keyboard extension (NSExtensionPrincipalClass in Info.plist).
/// Typing only for now: the AI panel and moods come later (M5).
final class KeyboardViewController: UIInputViewController {
    private let keyboardView = KeyboardView()
    private var heightConstraint: NSLayoutConstraint?
    private var clipboardTimer: Timer?
    /// The last key typed was a space (for "double space types a period").
    private var lastWasSpace = false

    override func viewDidLoad() {
        super.viewDidLoad()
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
    }

    override func viewWillAppear(_ animated: Bool) {
        super.viewWillAppear(animated)
        // The app's settings and the status the app shows (both need Full Access, an iOS rule).
        keyboardView.sharedSettings = SharedStore.settings()
        SharedStore.reportOpened(hasFullAccess: hasFullAccess)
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

    override func viewWillLayoutSubviews() {
        super.viewWillLayoutSubviews()
        heightConstraint?.constant = KeyboardView.height(landscape: isLandscape, searching: keyboardView.isSearching, rows: keyboardView.keyRows)
        keyboardView.showsGlobe = needsInputModeSwitchKey
    }

    override func viewWillDisappear(_ animated: Bool) {
        super.viewWillDisappear(animated)
        keyboardView.endEmojiSearch()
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
        switch proxy.keyboardAppearance ?? .default {
        case .dark: dark = true
        case .light: dark = false
        default: dark = traitCollection.userInterfaceStyle == .dark
        }
        keyboardView.theme = dark ? .dark : .light
        keyboardView.returnTitle = Self.returnTitle(for: proxy.returnKeyType ?? .default)
        keyboardView.returnSymbol = Self.returnSymbol(for: proxy.returnKeyType ?? .default)
        keyboardView.setAutoShift(shouldCapitalize())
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
        textDocumentProxy.insertText(text)
        refresh()
    }

    func keyboardViewSpace(_ view: KeyboardView) {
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
        textDocumentProxy.deleteBackward()
        refresh()
    }

    /// Deletes back to the start of the previous word (held delete, after a moment).
    func keyboardViewDeleteWord(_ view: KeyboardView) {
        lastWasSpace = false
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

    /// iOS gives keyboards no API to open an app, and `UIApplication.shared` can't be used in an
    /// extension. Like other keyboards, we find the UIApplication in the responder chain and call
    /// its `open(_:options:completionHandler:)` by selector. The app routes the link
    /// (`src/app/+native-intent.tsx`).
    func keyboardView(_ view: KeyboardView, openApp path: String) -> Bool {
        guard let url = URL(string: "flittryaiapp://\(path)") else { return false }
        let selector = NSSelectorFromString("openURL:options:completionHandler:")
        var responder: UIResponder? = self
        while let current = responder {
            if let app = current as? UIApplication, app.responds(to: selector) {
                typealias Open = @convention(c) (AnyObject, Selector, NSURL, NSDictionary, AnyObject?) -> Void
                let open = unsafeBitCast(app.method(for: selector), to: Open.self)
                open(app, selector, url as NSURL, NSDictionary(), nil)
                return true
            }
            responder = current.next
        }
        return false
    }
}

import UIKit

/// The keyboard's Settings panel (the Settings tile in the options grid), in the keys' place like
/// the Moods panel. A keyboard may not open the app (App Store 4.4.1), so the settings people need
/// while typing are here: the keyboard's appearance, Chat Memory (Plus, right under it), the
/// writing languages, the texting style, auto-correct; a
/// line says the rest is in the Flittry app (no button). Decided with Houcine, 2026-11-16.
///
/// Changes apply at once in the keyboard. The appearance stays in the keyboard's own storage; the
/// languages and style also reach the app (and the replies) with Full Access, else the panel says
/// they stay in the keyboard.
final class KeyboardSettingsPanel: UIView {
    var onClose: (() -> Void)?
    /// "device", "light" or "dark".
    var onAppearance: ((String) -> Void)?
    /// The writing languages, in order (1 to 3 codes).
    var onLanguages: (([String]) -> Void)?
    var onStyle: ((TextingStyleChoice) -> Void)?
    /// Auto-correct turned on or off.
    var onAutocorrect: ((Bool) -> Void)?
    /// A short note to show (the 4th language).
    var onNote: ((String) -> Void)?
    /// Chat Memory turned on or off (only offered with Plus and Full Access).
    var onChatMemory: ((Bool) -> Void)?
    /// "Forget my conversations".
    var onForgetChats: (() -> Void)?

    static let appearances = ["device", "light", "dark"]
    /// Every language the keyboard can type, by name.
    private let layoutCodes = KeyboardLayout.all.values.sorted { $0.name.localizedCompare($1.name) == .orderedAscending }.map(\.code)

    private let title = UILabel()
    private let close = SoftButton()
    private let scroll = UIScrollView()
    private let appearanceLabel = UILabel()
    private let languagesLabel = UILabel()
    private let languagesHint = UILabel()
    private let styleLabel = UILabel()
    private let autocorrectLabel = UILabel()
    private let autocorrectHint = UILabel()
    private let autocorrectButtons = (0..<2).map { _ in SoftButton(cornerRadius: 12) }
    private var autocorrect = false
    private let chatMemoryLabel = UILabel()
    private let chatMemoryHint = UILabel()
    private let chatMemoryButtons = (0..<2).map { _ in SoftButton(cornerRadius: 12) }
    private let forgetButton = SoftButton(cornerRadius: 12)
    private var chatMemory = false
    /// How many conversations are remembered (shown under the switch while it's on).
    private var chatCount = 0
    private let chatCountLabel = UILabel()
    /// Plus as the app knows it (nil: unknown, the switch is offered and the server decides).
    private var plus: Bool?
    private let localNote = UILabel()
    private let footer = UILabel()
    private let appearanceButtons = (0..<3).map { _ in SoftButton(cornerRadius: 12) }
    private var languageButtons: [SoftButton] = []
    private let styleButtons = (0..<4).map { _ in (0..<2).map { _ in SoftButton(cornerRadius: 12) } }

    private var appearance = "device"
    private var languages: [String] = []
    private var style = TextingStyleChoice.standard
    private var hasFullAccess = true
    private var theme = KeyboardTheme.light
    private var strings = KeyboardStrings.en
    private var isRTL = false

    override init(frame: CGRect) {
        super.init(frame: frame)
        title.font = .flittry(16, .bold)
        title.accessibilityTraits = .header
        close.setImage(UIImage(systemName: "keyboard.chevron.compact.down", withConfiguration: UIImage.SymbolConfiguration(pointSize: 15, weight: .semibold)), for: .normal)
        close.addAction(UIAction { [weak self] _ in self?.onClose?() }, for: .touchUpInside)
        for label in [appearanceLabel, languagesLabel, styleLabel, autocorrectLabel, chatMemoryLabel] {
            label.font = .flittry(11, .heavy)
            label.accessibilityTraits = .header
        }
        for label in [languagesHint, localNote, footer, autocorrectHint, chatMemoryHint] {
            label.font = .flittry(12, .medium)
            label.numberOfLines = 0
        }
        footer.textAlignment = .center
        scroll.showsVerticalScrollIndicator = false
        scroll.delaysContentTouches = false
        [appearanceLabel, languagesLabel, languagesHint, styleLabel, autocorrectLabel, autocorrectHint, chatMemoryLabel, chatMemoryHint, localNote, footer].forEach { scroll.addSubview($0) }
        for (i, button) in chatMemoryButtons.enumerated() {
            button.titleLabel?.font = .flittry(14, .semibold)
            button.titleLabel?.adjustsFontSizeToFitWidth = true
            button.titleLabel?.minimumScaleFactor = 0.75
            button.addAction(UIAction { [weak self] _ in self?.pickChatMemory(i == 1) }, for: .touchUpInside)
            scroll.addSubview(button)
        }
        chatCountLabel.font = .flittry(13, .bold)
        scroll.addSubview(chatCountLabel)
        forgetButton.titleLabel?.font = .flittry(14, .semibold)
        forgetButton.titleLabel?.adjustsFontSizeToFitWidth = true
        forgetButton.titleLabel?.minimumScaleFactor = 0.75
        forgetButton.addAction(UIAction { [weak self] _ in self?.forgetChats() }, for: .touchUpInside)
        scroll.addSubview(forgetButton)
        for (i, button) in autocorrectButtons.enumerated() {
            button.titleLabel?.font = .flittry(14, .semibold)
            button.titleLabel?.adjustsFontSizeToFitWidth = true
            button.titleLabel?.minimumScaleFactor = 0.75
            button.addAction(UIAction { [weak self] _ in self?.pickAutocorrect(i == 1) }, for: .touchUpInside)
            scroll.addSubview(button)
        }

        for (i, button) in appearanceButtons.enumerated() {
            button.titleLabel?.font = .flittry(14, .semibold)
            button.addAction(UIAction { [weak self] _ in self?.pickAppearance(i) }, for: .touchUpInside)
            scroll.addSubview(button)
        }
        languageButtons = layoutCodes.map { code in
            let button = SoftButton(cornerRadius: nil)
            button.titleLabel?.font = .flittry(14, .semibold)
            button.setTitle(KeyboardLayout.all[code]?.name ?? code, for: .normal)
            button.addAction(UIAction { [weak self] _ in self?.toggleLanguage(code) }, for: .touchUpInside)
            scroll.addSubview(button)
            return button
        }
        for (pair, buttons) in styleButtons.enumerated() {
            for (option, button) in buttons.enumerated() {
                button.titleLabel?.font = .flittry(14, .semibold)
                button.titleLabel?.adjustsFontSizeToFitWidth = true
                button.titleLabel?.minimumScaleFactor = 0.75
                button.addAction(UIAction { [weak self] _ in self?.pickStyle(pair: pair, option: option) }, for: .touchUpInside)
                scroll.addSubview(button)
            }
        }
        [title, close, scroll].forEach { addSubview($0) }
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    func show(appearance: String, languages: [String], style: TextingStyleChoice, autocorrect: Bool, chatMemory: Bool, chatCount: Int, plus: Bool?, hasFullAccess: Bool, strings: KeyboardStrings) {
        self.appearance = appearance
        self.chatMemory = chatMemory
        self.chatCount = chatCount
        self.plus = plus
        self.autocorrect = autocorrect
        self.languages = languages
        self.style = style
        self.hasFullAccess = hasFullAccess
        self.strings = strings
        isRTL = strings.isRTL
        semanticContentAttribute = isRTL ? .forceRightToLeft : .forceLeftToRight
        let alignment: NSTextAlignment = isRTL ? .right : .left
        [title, appearanceLabel, languagesLabel, languagesHint, styleLabel, autocorrectLabel, autocorrectHint, chatMemoryLabel, chatMemoryHint, localNote].forEach { $0.textAlignment = alignment }
        chatMemoryLabel.text = "\(strings.chatMemoryTitle.uppercased())  👑"
        chatMemoryHint.text = strings.chatMemoryHint
        for (i, button) in chatMemoryButtons.enumerated() { button.setTitle(strings.chatMemoryModes[safe: i] ?? "", for: .normal) }
        forgetButton.setTitle(strings.chatMemoryForget, for: .normal)
        chatCountLabel.textAlignment = alignment
        updateCount()
        title.text = strings.settingsTitle
        close.accessibilityLabel = strings.backToKeys
        appearanceLabel.text = strings.keyboardAppearance.uppercased()
        languagesLabel.text = strings.writingLanguagesTitle.uppercased()
        languagesHint.text = strings.writingLanguagesHint
        styleLabel.text = strings.textingStyleTitle.uppercased()
        autocorrectLabel.text = strings.autocorrectTitle.uppercased()
        autocorrectHint.text = strings.autocorrectHint
        for (i, button) in autocorrectButtons.enumerated() { button.setTitle(strings.autocorrectModes[safe: i] ?? "", for: .normal) }
        localNote.text = strings.settingsLocalOnly
        localNote.isHidden = hasFullAccess
        footer.text = strings.allSettingsInApp
        for (i, button) in appearanceButtons.enumerated() { button.setTitle(strings.appearanceModes[safe: i] ?? "", for: .normal) }
        for (pair, buttons) in styleButtons.enumerated() {
            for (option, button) in buttons.enumerated() { button.setTitle(strings.stylePairs[safe: pair]?[safe: option] ?? "", for: .normal) }
        }
        paint()
        setNeedsLayout()
    }

    func apply(theme: KeyboardTheme) {
        self.theme = theme
        title.textColor = theme.ink
        close.style = .function(theme)
        [appearanceLabel, languagesLabel, styleLabel, autocorrectLabel, chatMemoryLabel].forEach { $0.textColor = theme.ink.withAlphaComponent(0.5) }
        [languagesHint, localNote, footer, autocorrectHint, chatMemoryHint].forEach { $0.textColor = theme.ink.withAlphaComponent(0.6) }
        chatCountLabel.textColor = theme.accent
        paint()
    }

    /// Selected choices in Flittry's indigo, the others as plain keys.
    private func paint() {
        func set(_ button: SoftButton, on: Bool) {
            button.style = on ? .primary(theme) : .letter(theme)
            button.setTitleColor(on ? theme.onPrimary : theme.ink, for: .normal)
            button.accessibilityTraits = on ? [.button, .selected] : .button
        }
        for (i, button) in appearanceButtons.enumerated() { set(button, on: Self.appearances[i] == appearance) }
        for (i, button) in autocorrectButtons.enumerated() { set(button, on: (i == 1) == autocorrect) }
        for (i, button) in chatMemoryButtons.enumerated() { set(button, on: (i == 1) == chatMemory) }
        set(forgetButton, on: false)
        forgetButton.isHidden = !chatMemory
        for (i, button) in languageButtons.enumerated() { set(button, on: languages.contains(layoutCodes[i])) }
        let picked = [style.laugh == "haha" ? 0 : 1, style.emojis ? 0 : 1, style.length == "long" ? 0 : 1, style.vibe == "sweet" ? 0 : 1]
        for (pair, buttons) in styleButtons.enumerated() {
            for (option, button) in buttons.enumerated() { set(button, on: picked[pair] == option) }
        }
    }

    private func pickAppearance(_ index: Int) {
        let mode = Self.appearances[index]
        guard mode != appearance else { return }
        UISelectionFeedbackGenerator().selectionChanged()
        appearance = mode
        paint()
        onAppearance?(mode)
    }

    private func pickAutocorrect(_ on: Bool) {
        guard on != autocorrect else { return }
        UISelectionFeedbackGenerator().selectionChanged()
        autocorrect = on
        paint()
        onAutocorrect?(on)
    }

    /// Chat Memory: Plus and Full Access first (a keyboard can't open the app, so a note says where).
    private func pickChatMemory(_ on: Bool) {
        guard on != chatMemory else { return }
        if on, plus == false {
            UINotificationFeedbackGenerator().notificationOccurred(.warning)
            onNote?(strings.chatMemoryPlusOnly)
            return
        }
        if on, !hasFullAccess {
            UINotificationFeedbackGenerator().notificationOccurred(.warning)
            onNote?(strings.chatMemoryNeedsFullAccess)
            return
        }
        UISelectionFeedbackGenerator().selectionChanged()
        chatMemory = on
        if !on { chatCount = 0 }
        updateCount()
        paint()
        setNeedsLayout()
        onChatMemory?(on)
    }

    /// "Remembering 3 conversations" with 🧠, while Chat Memory is on.
    private func updateCount() {
        chatCountLabel.text = "🧠  " + strings.chatMemoryCount(chatCount)
        chatCountLabel.isHidden = !chatMemory
    }

    private func forgetChats() {
        UINotificationFeedbackGenerator().notificationOccurred(.success)
        chatCount = 0
        updateCount()
        onForgetChats?()
        onNote?(strings.chatMemoryForgotten)
    }

    private func toggleLanguage(_ code: String) {
        var next = languages
        if let index = next.firstIndex(of: code) {
            // At least one language stays.
            guard next.count > 1 else { return }
            next.remove(at: index)
        } else {
            guard next.count < 3 else {
                UINotificationFeedbackGenerator().notificationOccurred(.warning)
                onNote?(strings.maxLanguages)
                return
            }
            next.append(code)
        }
        UISelectionFeedbackGenerator().selectionChanged()
        languages = next
        paint()
        onLanguages?(next)
    }

    private func pickStyle(pair: Int, option: Int) {
        var next = style
        switch pair {
        case 0: next.laugh = option == 0 ? "haha" : "lol"
        case 1: next.emojis = option == 0
        case 2: next.length = option == 0 ? "long" : "short"
        default: next.vibe = option == 0 ? "sweet" : "chaotic"
        }
        guard next != style else { return }
        UISelectionFeedbackGenerator().selectionChanged()
        style = next
        paint()
        onStyle?(next)
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        let side: CGFloat = 12
        let header: CGFloat = 34
        var titleFrame = CGRect(x: side, y: 2, width: bounds.width - side * 2 - 38, height: 30)
        var closeFrame = CGRect(x: bounds.width - side - 30, y: 2, width: 30, height: 30)
        if isRTL {
            titleFrame.origin.x = bounds.width - titleFrame.maxX
            closeFrame.origin.x = bounds.width - closeFrame.maxX
        }
        title.frame = titleFrame
        close.frame = closeFrame
        scroll.frame = CGRect(x: 0, y: header, width: bounds.width, height: bounds.height - header)

        let width = bounds.width - side * 2
        var y: CGFloat = 4
        func place(_ view: UIView, height: CGFloat, gap: CGFloat = 6) {
            view.frame = CGRect(x: side, y: y, width: width, height: height)
            y += height + gap
        }
        func mirrored(_ frame: CGRect) -> CGRect {
            isRTL ? CGRect(x: bounds.width - frame.maxX, y: frame.minY, width: frame.width, height: frame.height) : frame
        }
        // Appearance: three side by side.
        place(appearanceLabel, height: 14)
        let third = (width - 12) / 3
        for (i, button) in appearanceButtons.enumerated() {
            button.frame = mirrored(CGRect(x: side + CGFloat(i) * (third + 6), y: y, width: third, height: 36))
        }
        y += 36 + 14
        // Chat Memory (Plus), right under the appearance: Off / On, what it does, and Forget my
        // conversations while on.
        let half = (width - 6) / 2
        place(chatMemoryLabel, height: 14)
        for (i, button) in chatMemoryButtons.enumerated() {
            button.frame = mirrored(CGRect(x: side + CGFloat(i) * (half + 6), y: y, width: half, height: 34))
        }
        y += 34 + 6
        place(chatMemoryHint, height: chatMemoryHint.sizeThatFits(CGSize(width: width, height: .greatestFiniteMagnitude)).height, gap: chatMemory ? 8 : 14)
        if chatMemory {
            place(chatCountLabel, height: 18, gap: 6)
            place(forgetButton, height: 34, gap: 14)
        }
        // Writing languages: chips that wrap.
        place(languagesLabel, height: 14, gap: 2)
        place(languagesHint, height: languagesHint.sizeThatFits(CGSize(width: width, height: .greatestFiniteMagnitude)).height)
        var x = side
        for button in languageButtons {
            let w = min(width, (button.titleLabel?.intrinsicContentSize.width ?? 60) + 26)
            if x + w > side + width { x = side; y += 32 + 6 }
            button.frame = mirrored(CGRect(x: x, y: y, width: w, height: 32))
            x += w + 6
        }
        y += 32 + 14
        // Texting style: four this-or-that rows.
        place(styleLabel, height: 14)
        for buttons in styleButtons {
            for (option, button) in buttons.enumerated() {
                button.frame = mirrored(CGRect(x: side + CGFloat(option) * (half + 6), y: y, width: half, height: 34))
            }
            y += 34 + 6
        }
        y += 8
        // Auto-correct: Off / On, and what it does.
        place(autocorrectLabel, height: 14)
        for (i, button) in autocorrectButtons.enumerated() {
            button.frame = mirrored(CGRect(x: side + CGFloat(i) * (half + 6), y: y, width: half, height: 34))
        }
        y += 34 + 6
        place(autocorrectHint, height: autocorrectHint.sizeThatFits(CGSize(width: width, height: .greatestFiniteMagnitude)).height, gap: 14)
        if !localNote.isHidden { place(localNote, height: localNote.sizeThatFits(CGSize(width: width, height: .greatestFiniteMagnitude)).height, gap: 8) }
        place(footer, height: footer.sizeThatFits(CGSize(width: width, height: .greatestFiniteMagnitude)).height, gap: 12)
        scroll.contentSize = CGSize(width: bounds.width, height: y)
    }
}

private extension Array {
    subscript(safe index: Int) -> Element? { indices.contains(index) ? self[index] : nil }
}

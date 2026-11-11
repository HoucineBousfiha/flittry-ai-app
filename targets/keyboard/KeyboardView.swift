import UIKit

protocol KeyboardViewDelegate: AnyObject {
    func keyboardView(_ view: KeyboardView, insert text: String)
    func keyboardViewSpace(_ view: KeyboardView)
    func keyboardViewDelete(_ view: KeyboardView)
    func keyboardViewDeleteWord(_ view: KeyboardView)
    func keyboardViewReturn(_ view: KeyboardView)
    /// The globe key (only on iPhones where iOS doesn't show one under the keyboard).
    func keyboardViewNextKeyboard(_ view: KeyboardView)
    /// Emoji search opened or closed: the keyboard is taller while searching.
    func keyboardViewHeightDidChange(_ view: KeyboardView)
    /// The text just before the cursor (Korean syllables are rebuilt from it).
    func keyboardViewTextBefore(_ view: KeyboardView) -> String?
}

enum KeyKind: Equatable {
    case character(String)
    case shift, delete, space, returnKey
    /// Switches to a page: 123, #+= or ABC.
    case page(KeyboardPage)
    /// Shown instead of the emoji key on iPhones that need it.
    case globe
    /// Opens the emoji keyboard (or, while searching emojis, goes back to it).
    case emoji
    /// Switches to the next of the user's writing languages (shown with 2 or 3 of them).
    case language
}

enum KeyboardPage: Equatable {
    case letters, numbers, symbols
}

/// What the keyboard shows: the keys, the emoji keyboard, or the keys typing an emoji search.
enum KeyboardMode {
    case typing, emoji, emojiSearch
}

private enum ShiftState {
    case off, once, locked
}

/// Long-press alternatives, as on Apple's keyboard.
private let accents: [String: [String]] = [
    "a": ["à", "á", "â", "ä", "æ", "ã", "å", "ā"],
    "c": ["ç", "ć", "č"],
    "e": ["è", "é", "ê", "ë", "ē", "ė", "ę"],
    "i": ["î", "ï", "í", "ī", "į", "ì"],
    "l": ["ł"],
    "n": ["ñ", "ń"],
    "o": ["ô", "ö", "ò", "ó", "œ", "ø", "ō", "õ"],
    "s": ["ß", "ś", "š"],
    "u": ["û", "ü", "ù", "ú", "ū"],
    "y": ["ÿ"],
    "z": ["ž", "ź", "ż"],
    "-": ["–", "—", "•"],
    "/": ["\\"],
    "$": ["€", "£", "¥", "₩", "₽", "¢"],
    "&": ["§"],
    ".": ["…"],
    "?": ["¿"],
    "!": ["¡"],
    "'": ["’", "‘", "`"],
    "\"": ["“", "”", "„", "«", "»"],
    "0": ["°"],
    "%": ["‰"],
]

/// The keys, laid out by hand to Apple's proportions, and one touch handler for the whole keyboard:
/// a tap in a gap still hits the nearest key, and several fingers can type at once.
final class KeyboardView: UIView {
    weak var delegate: KeyboardViewDelegate?

    var theme = KeyboardTheme.light { didSet { applyTheme() } }
    var returnTitle = "return" { didSet { if returnTitle != oldValue { applyTheme() } } }
    var returnIsProminent = false { didSet { if returnIsProminent != oldValue { applyTheme() } } }
    var showsGlobe = false { didSet { if showsGlobe != oldValue { rebuild() } } }

    private var page = KeyboardPage.letters

    /// The user's writing languages that can be typed, and the one in use.
    private(set) var languages: [KeyboardLayout] = KeyboardLayout.forWritingLanguages(nil)
    private(set) var layout = KeyboardLayout.forWritingLanguages(nil)[0]
    private var hangul = HangulComposer()
    /// The language's name, shown on the space bar for a moment after switching.
    private var spaceFlash: String?
    private var flashTimer: Timer?
    private static let languageKey = "flittry.keyboardLanguage"
    /// Rows of keys, letters plus the bottom row: 5 for Thai, else 4.
    var keyRows: Int { max(4, layout.rows.count + 1) }
    private var shift = ShiftState.off
    private var lastShiftTap = Date.distantPast

    private(set) var mode = KeyboardMode.typing
    private let emojiPanel = EmojiPanelView()
    private let searchBar = EmojiSearchBarView()
    private let searchResults = EmojiResultsView()
    private var searchQuery = ""
    var isSearching: Bool { mode == .emojiSearch }
    private var strings: KeyboardStrings { KeyboardStrings.current(appLanguage: sharedSettings?.appLanguage) }

    private var keys: [KeyKind] = []
    private var keyViews: [KeyView] = []
    private let background = CAGradientLayer()
    private let popup = KeyPopupView()
    private let accentsView = AccentsView()
    /// Above the keys: where the user pastes the message they got (M5 writes the replies).
    private let pasteBar = PasteBar()
    /// Takes the place of the keys while the replies show.
    private let repliesPanel = RepliesPanel()
    private(set) var showingReplies = false

    /// Which key each finger is on.
    private var touchKeys: [ObjectIdentifier: Int] = [:]
    private var deleteTimer: Timer?
    private var deleteCount = 0
    private var accentTimer: Timer?
    private var accentTouch: ObjectIdentifier?
    private let haptics = UIImpactFeedbackGenerator(style: .light)

    // Mood slider: hold the space bar (or slide on it), then slide between the moods.
    private let blur = UIVisualEffectView(effect: nil)
    private var blurAnimator: UIViewPropertyAnimator?
    private let moodBar = MoodBarView()
    private let moodName = UILabel()
    private var moodMode = false
    private var spaceTouch: ObjectIdentifier?
    private var spaceStartX: CGFloat = 0
    private var moodAtStart = Mood.center
    private var holdTimer: Timer?
    private let tick = UISelectionFeedbackGenerator()
    private static let moodStep: CGFloat = 44
    private static let holdDelay: TimeInterval = 0.3
    private static let moodKey = "flittry.keyboardMood"
    /// The app's settings (nil without Full Access, or before the app has shared them).
    var sharedSettings: SharedSettings? {
        didSet {
            updateSpaceMascot(animated: false)
            emojiPanel.strings = strings
            applyPasteBarText()
            updateLanguages()
        }
    }
    /// The keyboard opens on the last mood used, else the default mood picked in the app.
    private var currentMood: Int {
        get {
            if let saved = UserDefaults.standard.object(forKey: Self.moodKey) as? Int {
                return min(max(saved, 0), Mood.allCases.count - 1)
            }
            let picked = sharedSettings?.defaultMood.flatMap(Mood.init(rawValue:))
            return picked.flatMap { Mood.allCases.firstIndex(of: $0) } ?? Mood.center
        }
        set { UserDefaults.standard.set(newValue, forKey: Self.moodKey) }
    }

    // Apple's iPhone keyboard proportions, in points.
    private struct Metrics {
        /// The strip above the keys, like Apple's suggestion bar. Empty for now (it will hold the
        /// AI and mood tools); it also gives the top row's letter bubbles room to show above the key.
        var bar: CGFloat
        let keyHeight: CGFloat
        let rowGap: CGFloat
        let keyGap: CGFloat = 6
        let side: CGFloat = 3
        let top: CGFloat
        let bottom: CGFloat
        static let portrait = Metrics(bar: 48, keyHeight: 42, rowGap: 12, top: 8, bottom: 4)
        static let landscape = Metrics(bar: 36, keyHeight: 32, rowGap: 6, top: 5, bottom: 3)
        /// Rows of keys (5 for Thai's four letter rows).
        var rows = 4
        /// Where the first row of keys starts.
        var keysTop: CGFloat { bar + top }
        var height: CGFloat { keysTop + keyHeight * CGFloat(rows) + rowGap * CGFloat(rows - 1) + bottom }
    }

    /// Emoji search, like Apple's: the search field at the top, a row of big results under it,
    /// then the letter keys. The keyboard grows by the difference with the normal top strip.
    private struct SearchMetrics {
        let fieldTop: CGFloat
        let fieldHeight: CGFloat
        let gap: CGFloat
        let resultsHeight: CGFloat
        var total: CGFloat { fieldTop + fieldHeight + gap + resultsHeight }
        static let portrait = SearchMetrics(fieldTop: 8, fieldHeight: 40, gap: 2, resultsHeight: 48)
        static let landscape = SearchMetrics(fieldTop: 5, fieldHeight: 30, gap: 1, resultsHeight: 36)
    }

    private static func searchRow(landscape: Bool) -> CGFloat {
        (landscape ? SearchMetrics.landscape : SearchMetrics.portrait).total - (landscape ? Metrics.landscape : Metrics.portrait).bar
    }

    private var metrics: Metrics {
        let landscape = bounds.width > 500
        var m = landscape ? Metrics.landscape : Metrics.portrait
        m.rows = keyRows
        if mode == .emojiSearch { m.bar += Self.searchRow(landscape: landscape) }
        return m
    }

    static func height(landscape: Bool, searching: Bool = false, rows: Int = 4) -> CGFloat {
        var m = landscape ? Metrics.landscape : Metrics.portrait
        m.rows = rows
        return m.height + (searching ? searchRow(landscape: landscape) : 0)
    }

    override init(frame: CGRect) {
        super.init(frame: frame)
        layer.addSublayer(background)
        isMultipleTouchEnabled = true
        popup.isHidden = true
        accentsView.isHidden = true
        blur.isUserInteractionEnabled = false
        blur.alpha = 0
        moodBar.alpha = 0
        moodName.alpha = 0
        moodName.textAlignment = .center
        moodName.font = UIFont.systemFont(ofSize: 20, weight: .bold).rounded
        // A light blur, like the onboarding demo: the keys stay faintly visible behind the moods.
        let animator = UIViewPropertyAnimator(duration: 1, curve: .linear) { [blur] in blur.effect = UIBlurEffect(style: .regular) }
        animator.pausesOnCompletion = true
        animator.fractionComplete = 0.22
        blurAnimator = animator
        emojiPanel.delegate = self
        emojiPanel.isHidden = true
        searchBar.isHidden = true
        searchResults.isHidden = true
        // ✕ clears the search, as on Apple's keyboard (✓ or the emoji key goes back to the emojis).
        searchBar.onClear = { [weak self] in self?.updateSearch("") }
        searchResults.onPick = { [weak self] emoji in
            guard let self else { return }
            UIDevice.current.playInputClick()
            EmojiData.shared.addRecent(emoji)
            self.delegate?.keyboardView(self, insert: emoji)
        }
        pasteBar.onPaste = { [weak self] in
            guard let self else { return }
            UIDevice.current.playInputClick()
            self.haptics.impactOccurred(intensity: 0.5)
            self.pasteBar.message = self.strings.demoMessage
        }
        pasteBar.onClear = { [weak self] in
            self?.pasteBar.message = nil
            self?.showReplies(false)
        }
        pasteBar.onGenerate = { [weak self] in self?.showReplies(true) }
        repliesPanel.onClose = { [weak self] in self?.showReplies(false) }
        repliesPanel.onReport = { [weak self] reason, content, done in
            guard let self else { return }
            let settings = self.sharedSettings
            let report = ReportSender.Report(
                reason: reason,
                content: content,
                mood: Mood.allCases[self.currentMood].rawValue,
                appLanguage: self.strings.code,
                demo: true
            )
            ReportSender.send(report, dsn: settings?.sentryDsn, environment: settings?.environment, done: done)
        }
        repliesPanel.onPick = { [weak self] reply in
            guard let self else { return }
            UIDevice.current.playInputClick()
            self.haptics.impactOccurred(intensity: 0.6)
            self.delegate?.keyboardView(self, insert: reply)
            // The reply is in the chat: back to the keys, ready for the next message.
            self.pasteBar.message = nil
            self.showReplies(false)
        }
        applyPasteBarText()
        updateLanguages()
        rebuild()
    }

    /// Shows the replies in place of the keys (Flittry "writes" in the mood picked on the space
    /// bar), or goes back to the keys.
    private func showReplies(_ on: Bool) {
        if on {
            guard mode == .typing else { return }
            if moodMode { stopMoodMode() }
            cancelAccents()
            popup.isHidden = true
            haptics.impactOccurred(intensity: 0.6)
            let mood = Mood.allCases[currentMood]
            let s = strings
            repliesPanel.strings = s
            repliesPanel.show(
                mood: mood,
                moodName: mood.name(in: sharedSettings?.appLanguage),
                writing: s.writing,
                replies: DemoReplies.replies(mood: mood, language: s.code),
                rtl: s.isRTL,
                closeLabel: s.backToKeys
            )
        } else {
            repliesPanel.stop()
        }
        guard on != showingReplies else { return }
        showingReplies = on
        touchKeys.removeAll()
        stopDeleteRepeat()
        let reduce = UIAccessibility.isReduceMotionEnabled
        repliesPanel.isHidden = false
        repliesPanel.alpha = on ? 0 : 1
        UIView.animate(withDuration: reduce ? 0 : 0.2) {
            self.repliesPanel.alpha = on ? 1 : 0
            self.keyViews.forEach { $0.alpha = on ? 0 : 1 }
        } completion: { _ in
            self.repliesPanel.isHidden = !self.showingReplies
            self.keyViews.forEach { $0.isHidden = self.mode == .emoji || self.showingReplies; $0.alpha = 1 }
        }
    }

    /// The field's hint and direction follow the app language (Arabic: right to left).
    private func applyPasteBarText() {
        pasteBar.placeholder = strings.pastePlaceholder
        pasteBar.clearLabel = strings.clear
        pasteBar.generateLabel = strings.generate
        pasteBar.isRTL = strings.isRTL
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    deinit {
        blurAnimator?.stopAnimation(true)
    }

    // MARK: Keys

    private func rows() -> [[KeyKind]] {
        let chars: [String]
        switch page {
        case .letters: chars = shift != .off ? (layout.shiftedRows ?? layout.rows) : layout.rows
        case .numbers: chars = ["1234567890", "-/:;()$&@\"", ".,?!'"]
        case .symbols: chars = ["[]{}#%^*+=", "_\\|~<>€£¥•", ".,?!'"]
        }
        let row = { (text: String) in KeyboardLayout.keys(text).map { KeyKind.character($0) } }
        // The last letter row gets shift (or #+= / 123) on the left, and delete on the right.
        let lastLeft: [KeyKind] = page == .letters ? (layout.hasShift ? [.shift] : []) : [.page(page == .numbers ? .symbols : .numbers)]
        let bottomLeft: KeyKind = .page(page == .letters ? .numbers : .letters)
        // iPhones with a Home button also need the globe key; the language key only with 2+ languages.
        let bottom: [KeyKind] = [bottomLeft] + (showsGlobe ? [.globe] : []) + (languages.count > 1 ? [.language] : []) + [.emoji, .space, .returnKey]
        return chars.dropLast().map(row) + [lastLeft + row(chars.last ?? "") + [.delete], bottom]
    }

    private func rebuild() {
        keyViews.forEach { $0.removeFromSuperview() }
        keys = rows().flatMap { $0 }
        keyViews = keys.map { _ in KeyView() }
        keyViews.forEach { addSubview($0); $0.isHidden = mode == .emoji }
        // Above the keys: the emoji search, the blur, the space bar again, the mood bar and its
        // name, the emoji keyboard (covers everything), then the popups.
        [pasteBar, searchResults, searchBar, blur, moodBar, moodName, emojiPanel, repliesPanel, popup, accentsView].forEach { addSubview($0) }
        pasteBar.isHidden = mode != .typing
        repliesPanel.isHidden = !showingReplies
        keyViews.forEach { $0.isHidden = $0.isHidden || showingReplies }
        if let space = keys.firstIndex(of: .space) { insertSubview(keyViews[space], aboveSubview: blur) }
        touchKeys.removeAll()
        stopDeleteRepeat()
        cancelAccents()
        if moodMode { stopMoodMode() }
        spaceTouch = nil
        holdTimer?.invalidate()
        applyTheme()
        setNeedsLayout()
    }

    private func title(for kind: KeyKind) -> String? {
        switch kind {
        case .character(let c): return characterText(c)
        case .language: return layout.label
        case .returnKey: return mode == .emojiSearch ? nil : returnTitle
        case .page(.letters): return "ABC"
        case .page(.numbers): return "123"
        case .page(.symbols): return "#+="
        default: return nil
        }
    }

    /// What a letter key types: the shift layer already holds its own letters; otherwise capitals.
    private func characterText(_ c: String) -> String {
        layout.shiftedRows != nil || shift == .off || page != .letters ? c : layout.upper(c)
    }

    private func symbol(for kind: KeyKind) -> String? {
        switch kind {
        case .shift: return shift == .locked ? "capslock.fill" : shift == .once ? "shift.fill" : "shift"
        case .delete: return "delete.left"
        case .globe: return "globe"
        case .emoji: return "face.smiling"
        case .returnKey: return mode == .emojiSearch ? "checkmark" : nil
        default: return nil
        }
    }

    private func isFunctionKey(_ kind: KeyKind) -> Bool {
        switch kind {
        case .character, .space: return false
        case .returnKey: return !returnIsProminent
        default: return true
        }
    }

    private func applyTheme() {
        background.colors = [theme.backgroundTop.cgColor, theme.backgroundBottom.cgColor]
        popup.apply(theme: theme)
        pasteBar.apply(theme: theme)
        repliesPanel.apply(theme: theme)
        accentsView.apply(theme: theme)
        moodBar.apply(theme: theme)
        moodName.textColor = theme.ink
        emojiPanel.theme = theme
        searchBar.apply(theme: theme)
        searchResults.apply(theme: theme)
        for (i, kind) in keys.enumerated() {
            // While searching emojis the return key is Apple's blue ✓.
            let prominent = kind == .returnKey && (returnIsProminent || mode == .emojiSearch)
            let isCharacter: Bool = { if case .character = kind { return true } else { return false } }()
            keyViews[i].configure(
                title: kind == .space ? spaceFlash : title(for: kind),
                symbol: symbol(for: kind),
                arrow: kind == .space && mode == .typing && spaceFlash == nil,
                isCharacter: isCharacter,
                color: prominent ? theme.accent : isFunctionKey(kind) ? theme.functionKey : theme.key,
                pressedColor: prominent ? theme.accent.withAlphaComponent(0.8) : isFunctionKey(kind) ? theme.functionKeyPressed : theme.keyPressed,
                ink: prominent ? theme.onAccent : theme.ink,
                accent: theme.accent,
                shadow: theme.keyShadow
            )
            keyViews[i].accessibilityLabel = accessibilityName(for: kind)
        }
        updateSpaceMascot(animated: false)
    }

    /// Shows the mood in use as a faint mascot behind the space bar (the one being picked while
    /// sliding), so the user always knows which mood Flittry writes in.
    private func updateSpaceMascot(animated: Bool) {
        guard let space = keys.firstIndex(of: .space) else { return }
        let index = moodMode ? moodBar.selected : currentMood
        let mood = Mood.allCases[index]
        // A plain space bar while searching emojis, like Apple's.
        let image = mode == .typing ? UIImage(named: "mascot-\(mood.rawValue)") : nil
        keyViews[space].setMascot(image, alpha: theme.spaceMascotAlpha, animated: animated)
        keyViews[space].accessibilityValue = mood.name(in: sharedSettings?.appLanguage)
    }

    private func accessibilityName(for kind: KeyKind) -> String {
        switch kind {
        case .character(let c): return characterText(c)
        case .language: return layout.name
        case .shift: return "shift"
        case .delete: return "delete"
        case .space: return "space"
        case .returnKey: return mode == .emojiSearch ? strings.done : returnTitle
        case .page(let p): return p == .letters ? "letters" : p == .numbers ? "numbers" : "symbols"
        case .globe: return "next keyboard"
        case .emoji: return "emoji"
        }
    }

    // MARK: Layout (Apple's proportions)

    override func layoutSubviews() {
        super.layoutSubviews()
        background.frame = bounds
        blur.frame = bounds
        emojiPanel.frame = bounds
        let strip = metrics
        pasteBar.frame = CGRect(x: strip.side + 5, y: 4, width: bounds.width - (strip.side + 5) * 2, height: strip.bar - 8)
        repliesPanel.frame = CGRect(x: 0, y: strip.bar, width: bounds.width, height: bounds.height - strip.bar - strip.bottom)
        let m = metrics
        if mode == .emojiSearch {
            let sm = bounds.width > 500 ? SearchMetrics.landscape : SearchMetrics.portrait
            let inset = m.side + 5
            searchBar.frame = CGRect(x: inset, y: sm.fieldTop, width: bounds.width - inset * 2, height: sm.fieldHeight)
            searchResults.frame = CGRect(x: 0, y: sm.fieldTop + sm.fieldHeight + sm.gap, width: bounds.width, height: sm.resultsHeight)
        }
        let width = bounds.width
        let inner = width - m.side * 2
        let allRows = rows()
        let lastLetters = allRows[allRows.count - 2].filter { if case .character = $0 { return true } else { return false } }.count
        // As many columns as the widest row needs (11 or 12 for some languages): narrower keys.
        // The last row needs room for shift and delete (about 3 keys), or delete only (about 2).
        let lastRowExtra = layout.hasShift || page != .letters ? 3 : 2
        let columns = CGFloat(max(10, allRows.dropLast(2).map(\.count).max() ?? 10, lastLetters + lastRowExtra))
        let keyW = (inner - m.keyGap * (columns - 1)) / columns
        let wide = min(keyW * 1.33, 46) // shift, delete, 123, emoji, #+=
        // Pages with fewer rows than the keyboard's height (123 under Thai) sit at the bottom.
        let lift = CGFloat(m.rows - allRows.count) * (m.keyHeight + m.rowGap)
        var index = 0

        func place(_ frames: [CGRect]) {
            for frame in frames {
                keyViews[index].frame = frame
                index += 1
            }
        }
        /// Keys of one width, centered on the keyboard.
        func centered(_ count: Int, width w: CGFloat, y: CGFloat) -> [CGRect] {
            let total = w * CGFloat(count) + m.keyGap * CGFloat(count - 1)
            let start = (width - total) / 2
            return (0..<count).map { CGRect(x: start + CGFloat($0) * (w + m.keyGap), y: y, width: w, height: m.keyHeight) }
        }

        for (r, row) in allRows.enumerated() {
            let y = m.keysTop + lift + CGFloat(r) * (m.keyHeight + m.rowGap)
            if r < allRows.count - 2 {
                place(centered(row.count, width: keyW, y: y))
            } else if r == allRows.count - 2 {
                // Shift and delete at the edges, the letters centered between them (Arabic and
                // Urdu have no shift: the letters take its room).
                let hasLeft: Bool = { if case .character = row[0] { return false } else { return true } }()
                let middle = row.count - (hasLeft ? 2 : 1)
                let sides = CGFloat(hasLeft ? 2 : 1)
                let room = inner - wide * sides - m.keyGap * (sides + 2)
                let fit = (room - m.keyGap * CGFloat(middle - 1)) / CGFloat(middle)
                let w = page == .letters ? min(keyW, fit) : min(keyW * 1.45, fit)
                if hasLeft { place([CGRect(x: m.side, y: y, width: wide, height: m.keyHeight)]) }
                let letters = centered(middle, width: w, y: y)
                // Without shift (Arabic, Urdu), the letters start at the left edge, in line with the
                // rows above, and delete sits at the right, as on Apple's Arabic keyboard.
                place(hasLeft ? letters : (0..<middle).map { CGRect(x: m.side + CGFloat($0) * (w + m.keyGap), y: y, width: w, height: m.keyHeight) })
                place([CGRect(x: width - m.side - wide, y: y, width: wide, height: m.keyHeight)])
            } else {
                // 123, (globe,) (language,) emoji, space, return.
                let small = row.count - 2
                let returnW = keyW * (small >= 4 ? 2.2 : small == 3 ? 2.5 : 2.78)
                let spaceW = inner - wide * CGFloat(small) - returnW - m.keyGap * CGFloat(row.count - 1)
                var x = m.side
                for w in Array(repeating: wide, count: small) + [spaceW, returnW] {
                    place([CGRect(x: x, y: y, width: w, height: m.keyHeight)])
                    x += w + m.keyGap
                }
            }
        }

        if let space = keys.firstIndex(of: .space) {
            let spaceY = keyViews[space].frame.minY
            let barH = min(82, spaceY - 40)
            moodBar.frame = CGRect(x: m.side + 3, y: spaceY - 34 - barH, width: inner - 6, height: barH)
            moodName.frame = CGRect(x: 0, y: spaceY - 31, width: width, height: 26)
        }
    }

    // MARK: Touches

    /// The key under a finger: the one containing it (gaps included), else the nearest.
    private func keyIndex(at point: CGPoint) -> Int? {
        let m = metrics
        if let hit = keyViews.firstIndex(where: { $0.frame.insetBy(dx: -m.keyGap / 2, dy: -m.rowGap / 2).contains(point) }) {
            return hit
        }
        // Only the key area counts: a touch in the strip above the keys does nothing.
        guard bounds.contains(point), point.y >= m.keysTop - m.rowGap / 2 else { return nil }
        return keyViews.indices.min { distance(point, keyViews[$0].frame) < distance(point, keyViews[$1].frame) }
    }

    private func distance(_ p: CGPoint, _ r: CGRect) -> CGFloat {
        let dx = max(r.minX - p.x, 0, p.x - r.maxX)
        let dy = max(r.minY - p.y, 0, p.y - r.maxY)
        return dx * dx + dy * dy
    }

    override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent?) {
        // The emoji keyboard and the replies handle their own touches; the keys under them are hidden.
        guard mode != .emoji, !showingReplies else { return }
        for touch in touches {
            let point = touch.location(in: self)
            guard let i = keyIndex(at: point) else { continue }
            let id = ObjectIdentifier(touch)
            touchKeys[id] = i
            // Mood slider on the space bar (not while typing an emoji search).
            if keys[i] == .space, spaceTouch == nil, mode == .typing {
                spaceTouch = id
                spaceStartX = point.x
                holdTimer?.invalidate()
                holdTimer = Timer.scheduledTimer(withTimeInterval: Self.holdDelay, repeats: false) { [weak self] _ in self?.startMoodMode() }
            }
            if case .character(let c) = keys[i], accentOptions(c) != nil {
                accentTimer?.invalidate()
                accentTouch = id
                accentTimer = Timer.scheduledTimer(withTimeInterval: 0.45, repeats: false) { [weak self] _ in self?.showAccents(for: i) }
            }
            press(i)
        }
    }

    override func touchesMoved(_ touches: Set<UITouch>, with event: UIEvent?) {
        for touch in touches {
            let id = ObjectIdentifier(touch)
            let point = touch.location(in: self)
            if id == spaceTouch {
                let dx = point.x - spaceStartX
                if !moodMode, abs(dx) > 12 { startMoodMode() }
                if moodMode { slideMood(by: dx) }
                continue
            }
            if id == accentTouch, !accentsView.isHidden {
                accentsView.select(at: convert(point, to: accentsView))
                continue
            }
            // A finger sliding over the letters moves to the key under it, as on Apple's keyboard.
            guard let current = touchKeys[id], case .character = keys[current],
                  let next = keyIndex(at: point), next != current, case .character = keys[next] else { continue }
            if id == accentTouch { cancelAccents() }
            release(current, commit: false)
            touchKeys[id] = next
            press(next, feedback: false)
        }
    }

    override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent?) {
        for touch in touches {
            let id = ObjectIdentifier(touch)
            // A held or slid space bar picks a mood instead of typing a space.
            let wasSliding = endSpaceTouch(id)
            // A long press on a letter types the chosen accent instead.
            if id == accentTouch, !accentsView.isHidden, let choice = accentsView.choice {
                if let i = touchKeys.removeValue(forKey: id) { release(i, commit: false) }
                cancelAccents()
                type(choice)
                continue
            }
            if id == accentTouch { cancelAccents() }
            if let i = touchKeys.removeValue(forKey: id) { release(i, commit: !wasSliding) }
        }
    }

    override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent?) {
        for touch in touches {
            let id = ObjectIdentifier(touch)
            _ = endSpaceTouch(id)
            if id == accentTouch { cancelAccents() }
            if let i = touchKeys.removeValue(forKey: id) { release(i, commit: false) }
        }
    }

    private func press(_ i: Int, feedback: Bool = true) {
        guard i < keys.count else { return }
        let kind = keys[i]
        keyViews[i].isPressed = true
        if feedback {
            UIDevice.current.playInputClick()
            haptics.impactOccurred(intensity: 0.5)
        }
        switch kind {
        case .character:
            popup.show(text: title(for: kind) ?? "", above: keyViews[i].frame, in: bounds)
        case .delete:
            deleteBackward(word: false)
            startDeleteRepeat()
        case .shift:
            tapShift()
        default:
            break
        }
    }

    private func release(_ i: Int, commit: Bool) {
        guard i < keys.count else { return }
        let kind = keys[i]
        keyViews[i].isPressed = false
        if case .character = kind { popup.isHidden = true }
        if kind == .delete { stopDeleteRepeat() }
        guard commit else { return }

        switch kind {
        case .character:
            type(title(for: kind) ?? "")
        case .space:
            if mode == .emojiSearch {
                updateSearch(searchQuery + " ")
            } else {
                hangul.reset()
                delegate?.keyboardViewSpace(self)
            }
            if page != .letters { setPage(.letters) }
        case .returnKey:
            if mode == .emojiSearch {
                setMode(.emoji)
            } else {
                hangul.reset()
                delegate?.keyboardViewReturn(self)
            }
        case .emoji:
            setMode(.emoji)
        case .page(let p):
            setPage(p)
        case .globe:
            delegate?.keyboardViewNextKeyboard(self)
        case .language:
            switchLanguage()
        case .shift, .delete:
            break
        }
    }

    private func type(_ text: String) {
        if mode == .emojiSearch {
            updateSearch(searchQuery + text)
        } else if layout.composesHangul, page == .letters, HangulComposer.isJamo(text) {
            // The syllable is only rebuilt if the cursor is still right after it.
            if hangul.isComposing, delegate?.keyboardViewTextBefore(self)?.hasSuffix(hangul.current) != true { hangul.reset() }
            let (remove, insert) = hangul.input(text)
            for _ in 0..<remove { delegate?.keyboardViewDelete(self) }
            delegate?.keyboardView(self, insert: insert)
        } else {
            hangul.reset()
            delegate?.keyboardView(self, insert: text)
        }
        if shift == .once { setShift(.off) }
        // After an apostrophe on the 123 page, back to letters (like Apple's keyboard).
        if page != .letters, text == "'" || text == "’" { setPage(.letters) }
    }

    // MARK: Accents

    /// This language's long-press letters, then the shared Latin ones.
    private func accentOptions(_ key: String) -> [String]? {
        let c = key.lowercased()
        if let own = layout.accents[c] { return own }
        return layout.usesLatinAccents || page != .letters ? accents[c] : nil
    }

    private func showAccents(for i: Int) {
        guard i < keys.count, case .character(let c) = keys[i], let options = accentOptions(c) else { return }
        let shown = shift == .off ? options : options.map { layout.upper($0) }
        popup.isHidden = true
        haptics.impactOccurred(intensity: 0.6)
        accentsView.show(options: shown, above: keyViews[i].frame, in: bounds, keyWidth: keyViews[i].frame.width)
        bringSubviewToFront(accentsView)
    }

    private func cancelAccents() {
        accentTimer?.invalidate()
        accentTimer = nil
        accentTouch = nil
        accentsView.isHidden = true
    }

    // MARK: Mood slider

    /// Ends the space bar touch; true if it was choosing a mood.
    private func endSpaceTouch(_ id: ObjectIdentifier) -> Bool {
        guard id == spaceTouch else { return false }
        spaceTouch = nil
        holdTimer?.invalidate()
        guard moodMode else { return false }
        stopMoodMode()
        return true
    }

    private func startMoodMode() {
        guard !moodMode, spaceTouch != nil else { return }
        moodMode = true
        popup.isHidden = true
        moodAtStart = currentMood
        moodBar.select(moodAtStart, animated: false)
        moodName.text = Mood.allCases[moodAtStart].name(in: sharedSettings?.appLanguage)
        tick.prepare()
        haptics.impactOccurred(intensity: 0.7)
        if let space = keys.firstIndex(of: .space) { keyViews[space].isActive = true }
        moodBar.transform = CGAffineTransform(translationX: 0, y: 10).scaledBy(x: 0.94, y: 0.94)
        UIView.animate(withDuration: 0.2, delay: 0, options: [.curveEaseOut, .beginFromCurrentState]) {
            self.blur.alpha = 1
            self.moodBar.alpha = 1
            self.moodBar.transform = .identity
            self.moodName.alpha = 1
        }
    }

    private func slideMood(by dx: CGFloat) {
        let index = min(Mood.allCases.count - 1, max(0, moodAtStart + Int((dx / Self.moodStep).rounded())))
        guard index != moodBar.selected else { return }
        moodBar.select(index, animated: true)
        moodName.text = Mood.allCases[index].name(in: sharedSettings?.appLanguage)
        updateSpaceMascot(animated: true)
        // The tick on every switch (iOS only plays it with Full Access on).
        tick.selectionChanged()
        tick.prepare()
    }

    private func stopMoodMode() {
        moodMode = false
        currentMood = moodBar.selected
        if let space = keys.firstIndex(of: .space) { keyViews[space].isActive = false }
        updateSpaceMascot(animated: true)
        UIView.animate(withDuration: 0.22, delay: 0, options: [.curveEaseOut, .beginFromCurrentState]) {
            self.blur.alpha = 0
            self.moodBar.alpha = 0
            self.moodBar.transform = CGAffineTransform(translationX: 0, y: 10).scaledBy(x: 0.94, y: 0.94)
            self.moodName.alpha = 0
        }
    }

    // MARK: Emoji keyboard and search

    func setMode(_ next: KeyboardMode) {
        guard next != mode else { return }
        let wasSearching = mode == .emojiSearch
        if moodMode { stopMoodMode() }
        mode = next
        popup.isHidden = true
        cancelAccents()
        stopDeleteRepeat()
        emojiPanel.isHidden = next != .emoji
        pasteBar.isHidden = next != .typing
        searchBar.isHidden = next != .emojiSearch
        searchResults.isHidden = next != .emojiSearch
        switch next {
        case .emoji:
            emojiPanel.strings = strings
            emojiPanel.prepare()
        case .emojiSearch:
            page = .letters
            shift = .off
            updateSearch("")
            searchBar.startBlinking()
            rebuild()
        case .typing:
            break
        }
        if wasSearching, next != .emojiSearch { rebuild() }
        keyViews.forEach { $0.isHidden = next == .emoji }
        if wasSearching != (next == .emojiSearch) { delegate?.keyboardViewHeightDidChange(self) }
        applyTheme()
        setNeedsLayout()
    }

    /// When the keyboard is hidden: an emoji search doesn't stay open for the next text field.
    func endEmojiSearch() {
        if mode == .emojiSearch { setMode(.emoji) }
    }

    private func updateSearch(_ query: String) {
        searchQuery = query
        let strings = self.strings
        searchBar.set(query: query, strings: strings)
        let data = EmojiData.shared
        let showResults = { [weak self] in
            guard let self, self.searchQuery == query else { return }
            let language = strings.code
            if query.trimmingCharacters(in: .whitespaces).isEmpty {
                let recents = data.recents
                self.searchResults.show(recents, names: recents.map { data.item(for: $0).map { EmojiCell.name(of: $0, language: language) } ?? $0 }, emptyText: nil, rtl: strings.isRTL)
            } else {
                let found = data.search(query)
                self.searchResults.show(found.map { data.preferred($0) }, names: found.map { EmojiCell.name(of: $0, language: language) }, emptyText: found.isEmpty ? strings.noEmojiFound : nil, rtl: strings.isRTL)
            }
        }
        if data.isLoaded { showResults() } else { data.load(showResults) }
    }

    /// Delete: from the emoji search while searching, else from the text.
    private func deleteBackward(word: Bool) {
        if mode == .emojiSearch {
            guard !searchQuery.isEmpty else { return }
            var query = searchQuery
            if word {
                while query.last == " " { query.removeLast() }
                while let last = query.last, last != " " { query.removeLast() }
            } else {
                query.removeLast()
            }
            updateSearch(query)
        } else if word {
            hangul.reset()
            delegate?.keyboardViewDeleteWord(self)
        } else if hangul.isComposing, delegate?.keyboardViewTextBefore(self)?.hasSuffix(hangul.current) == true {
            // Korean: delete takes back the last jamo (한 → 하).
            let (remove, insert) = hangul.backspace()
            for _ in 0..<remove { delegate?.keyboardViewDelete(self) }
            if !insert.isEmpty { delegate?.keyboardView(self, insert: insert) }
        } else {
            hangul.reset()
            delegate?.keyboardViewDelete(self)
        }
    }

    // MARK: Shift, pages, delete

    private func tapShift() {
        let now = Date()
        if now.timeIntervalSince(lastShiftTap) < 0.35, shift == .once {
            setShift(.locked)
        } else {
            setShift(shift == .off ? .once : .off)
        }
        lastShiftTap = now
    }

    private func setShift(_ state: ShiftState) {
        guard state != shift else { return }
        shift = state
        // Hindi, Thai and Korean: shift shows other letters, so the keys are rebuilt.
        if layout.shiftedRows != nil, page == .letters { rebuild() } else { applyTheme() }
    }

    /// Capitals at the start of a sentence; never undoes caps lock. Not in emoji search.
    func setAutoShift(_ on: Bool) {
        guard shift != .locked, page == .letters, mode == .typing, layout.hasCase else { return }
        setShift(on ? .once : .off)
    }

    // MARK: Languages

    /// The user's languages changed (or were read for the first time): keep the one in use if it
    /// is still there, else the last one used, else the first.
    private func updateLanguages() {
        let next = KeyboardLayout.forWritingLanguages(sharedSettings?.writingLanguages)
        let saved = UserDefaults.standard.string(forKey: Self.languageKey)
        let pick = next.first { $0.code == layout.code && languages.contains($0) } ?? next.first { $0.code == saved } ?? next[0]
        guard next.map(\.code) != languages.map(\.code) || pick != layout else { return }
        let rowsBefore = keyRows
        languages = next
        layout = pick
        hangul.reset()
        if page == .letters { shift = .off }
        rebuild()
        if keyRows != rowsBefore { delegate?.keyboardViewHeightDidChange(self) }
    }

    /// The language key: the next writing language, its name shown on the space bar for a moment.
    private func switchLanguage() {
        guard languages.count > 1 else { return }
        let index = languages.firstIndex(of: layout) ?? 0
        let rowsBefore = keyRows
        layout = languages[(index + 1) % languages.count]
        UserDefaults.standard.set(layout.code, forKey: Self.languageKey)
        hangul.reset()
        shift = .off
        page = .letters
        rebuild()
        if keyRows != rowsBefore { delegate?.keyboardViewHeightDidChange(self) }
        spaceFlash = layout.name
        applyTheme()
        flashTimer?.invalidate()
        flashTimer = Timer.scheduledTimer(withTimeInterval: 1.2, repeats: false) { [weak self] _ in
            self?.spaceFlash = nil
            self?.applyTheme()
        }
    }

    private func setPage(_ next: KeyboardPage) {
        guard next != page else { return }
        hangul.reset()
        page = next
        if next != .letters { shift = .off }
        rebuild()
    }

    /// Held delete: letter by letter, then whole words, like Apple's keyboard.
    private func startDeleteRepeat() {
        stopDeleteRepeat()
        deleteCount = 0
        deleteTimer = Timer.scheduledTimer(withTimeInterval: 0.45, repeats: false) { [weak self] _ in self?.repeatDelete() }
    }

    private func repeatDelete() {
        deleteCount += 1
        let words = deleteCount > 12
        deleteBackward(word: words)
        deleteTimer = Timer.scheduledTimer(withTimeInterval: words ? 0.22 : 0.09, repeats: false) { [weak self] _ in self?.repeatDelete() }
    }

    private func stopDeleteRepeat() {
        deleteTimer?.invalidate()
        deleteTimer = nil
    }
}

// MARK: - Key

/// One key: a rounded rect with a label, an SF Symbol, or the mood-slider arrow (space bar).
final class KeyView: UIView {
    private let label = UILabel()
    private let icon = UIImageView()
    private let arrow = SpaceArrowView()
    /// Space bar only: the chosen mood's mascot, faint, clipped to the key's rounded shape (a
    /// separate view, so the key's own shadow isn't clipped).
    private let mascotClip = UIView()
    private let mascot = UIImageView()
    private var color = UIColor.white
    private var pressedColor = UIColor.lightGray
    private var accentColor = UIColor.purple
    private var shadowColor = UIColor.gray

    var isPressed = false { didSet { backgroundColor = isPressed ? pressedColor : color } }
    /// The space bar while choosing a mood: outlined and glowing in the accent color.
    var isActive = false {
        didSet {
            layer.borderWidth = isActive ? 1.5 : 0
            layer.shadowRadius = isActive ? 7 : 0
            layer.shadowOffset = isActive ? .zero : CGSize(width: 0, height: 1)
            layer.shadowColor = (isActive ? accentColor : shadowColor).cgColor
            layer.shadowOpacity = isActive ? 0.55 : 1
        }
    }

    override init(frame: CGRect) {
        super.init(frame: frame)
        isUserInteractionEnabled = false
        isAccessibilityElement = true
        accessibilityTraits = .keyboardKey
        layer.cornerRadius = 8.5
        layer.cornerCurve = .continuous
        layer.shadowOffset = CGSize(width: 0, height: 1)
        layer.shadowRadius = 0
        layer.shadowOpacity = 1
        label.textAlignment = .center
        label.adjustsFontSizeToFitWidth = true
        label.minimumScaleFactor = 0.6
        icon.contentMode = .center
        mascotClip.clipsToBounds = true
        mascotClip.layer.cornerRadius = layer.cornerRadius
        mascotClip.layer.cornerCurve = .continuous
        mascotClip.isHidden = true
        mascot.contentMode = .scaleAspectFit
        mascotClip.addSubview(mascot)
        [mascotClip, label, icon, arrow].forEach { addSubview($0) }
    }

    /// Sets the faint mascot behind the key (nil hides it). Animated: a quick cross-fade.
    func setMascot(_ image: UIImage?, alpha: CGFloat, animated: Bool) {
        mascotClip.isHidden = image == nil
        mascot.alpha = alpha
        guard mascot.image !== image else { return }
        if animated, mascot.image != nil {
            UIView.transition(with: mascot, duration: 0.18, options: [.transitionCrossDissolve, .beginFromCurrentState]) {
                self.mascot.image = image
            }
        } else {
            mascot.image = image
        }
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    func configure(title: String?, symbol: String?, arrow showArrow: Bool, isCharacter: Bool, color: UIColor, pressedColor: UIColor, ink: UIColor, accent: UIColor, shadow: UIColor) {
        self.color = color
        self.pressedColor = pressedColor
        accentColor = accent
        shadowColor = shadow
        layer.borderColor = accent.cgColor
        backgroundColor = isPressed ? pressedColor : color
        layer.shadowColor = (isActive ? accent : shadow).cgColor
        label.text = title
        label.textColor = ink
        // Apple's sizes: letters 22.5 pt (25 pt lowercase; 26 pt for scripts without capitals, like
        // Arabic), labels like "123" and "return" 16 pt. A letter is never shrunk to fit its key, so
        // wide letters (ض ش) stay as big as the others.
        let lowercase = title.map { $0 == $0.lowercased() && $0 != $0.uppercased() } ?? false
        let caseless = title.map { $0.lowercased() == $0.uppercased() && $0.unicodeScalars.contains { CharacterSet.letters.contains($0) } } ?? false
        label.font = isCharacter ? .systemFont(ofSize: caseless ? 26 : lowercase ? 25 : 22.5, weight: .regular) : .systemFont(ofSize: 16, weight: .regular)
        label.adjustsFontSizeToFitWidth = !isCharacter
        label.isHidden = title == nil
        let config = UIImage.SymbolConfiguration(pointSize: 19, weight: .regular)
        icon.image = symbol.flatMap { UIImage(systemName: $0, withConfiguration: config) }
        icon.tintColor = ink
        icon.isHidden = symbol == nil
        arrow.isHidden = !showArrow
        arrow.color = accent
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        // Lowercase letters sit a little higher, as on Apple's keys.
        label.frame = bounds.insetBy(dx: 4, dy: 0).offsetBy(dx: 0, dy: label.font.pointSize > 24 ? -1.5 : 0)
        icon.frame = bounds
        // Taller than the key and on its right side, slightly cut by the edge, so the mascot reads
        // as a soft background and leaves the middle of the bar clear.
        mascotClip.frame = bounds
        let side = bounds.height * 1.5
        mascot.frame = CGRect(x: bounds.maxX - side * 0.88, y: bounds.midY - side / 2 + bounds.height * 0.14, width: side, height: side)
        arrow.frame = CGRect(x: bounds.width * 0.11, y: bounds.midY - 6, width: bounds.width * 0.78, height: 12)
        layer.shadowPath = UIBezierPath(roundedRect: bounds, cornerRadius: layer.cornerRadius).cgPath
    }
}

/// The double arrow on the space bar: hold and slide to switch moods.
final class SpaceArrowView: UIView {
    var color = UIColor.purple { didSet { setNeedsDisplay() } }

    override init(frame: CGRect) {
        super.init(frame: frame)
        backgroundColor = .clear
        isOpaque = false
        contentMode = .redraw
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    override func draw(_ rect: CGRect) {
        let midY = bounds.midY
        let head: CGFloat = 9
        color.setFill()
        color.setStroke()
        let line = UIBezierPath()
        line.move(to: CGPoint(x: head - 1, y: midY))
        line.addLine(to: CGPoint(x: bounds.width - head + 1, y: midY))
        line.lineWidth = 2.5
        line.lineCapStyle = .round
        line.stroke()
        for left in [true, false] {
            let tip = left ? CGFloat(0) : bounds.width
            let base = left ? head : bounds.width - head
            let triangle = UIBezierPath()
            triangle.move(to: CGPoint(x: tip, y: midY))
            triangle.addLine(to: CGPoint(x: base, y: midY - 5))
            triangle.addLine(to: CGPoint(x: base, y: midY + 5))
            triangle.close()
            triangle.fill()
        }
    }
}

/// The bubble that shows the letter above the finger.
final class KeyPopupView: UIView {
    private let label = UILabel()

    override init(frame: CGRect) {
        super.init(frame: frame)
        isUserInteractionEnabled = false
        layer.cornerRadius = 14
        layer.cornerCurve = .continuous
        layer.shadowOffset = CGSize(width: 0, height: 4)
        layer.shadowRadius = 10
        layer.shadowOpacity = 1
        label.textAlignment = .center
        label.font = .systemFont(ofSize: 38, weight: .regular)
        addSubview(label)
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    func apply(theme: KeyboardTheme) {
        backgroundColor = theme.popup
        label.textColor = theme.ink
        layer.shadowColor = theme.popupShadow.cgColor
    }

    /// Like iOS: a bigger, lighter bubble that floats above the pressed key, so the finger doesn't
    /// hide the letter. On the top row it rises into the strip above the keys (iOS clips anything
    /// above the keyboard itself).
    func show(text: String, above key: CGRect, in bounds: CGRect) {
        label.text = text
        let width = key.width * 1.55
        let height = key.height * 1.35
        let x = min(max(key.midX - width / 2, bounds.minX + 1), bounds.maxX - width - 1)
        let y = max(key.minY - height - 3, bounds.minY)
        frame = CGRect(x: x, y: y, width: width, height: height)
        label.frame = CGRect(x: 0, y: -2, width: width, height: height)
        layer.shadowPath = UIBezierPath(roundedRect: CGRect(x: 0, y: 0, width: width, height: height), cornerRadius: layer.cornerRadius).cgPath
        superview?.bringSubviewToFront(self)
        isHidden = false
    }

}

/// The row of accents shown by a long press; the finger slides to pick one.
final class AccentsView: UIView {
    private var labels: [UILabel] = []
    private var options: [String] = []
    private var selected = 0
    private var ink = UIColor.black
    private var accent = UIColor.purple
    private var onAccent = UIColor.white

    var choice: String? { options.indices.contains(selected) ? options[selected] : nil }

    override init(frame: CGRect) {
        super.init(frame: frame)
        isUserInteractionEnabled = false
        layer.cornerRadius = 10
        layer.cornerCurve = .continuous
        layer.shadowOffset = CGSize(width: 0, height: 2)
        layer.shadowRadius = 5
        layer.shadowOpacity = 0.28
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    func apply(theme: KeyboardTheme) {
        backgroundColor = theme.key
        layer.shadowColor = theme.keyShadow.cgColor
        ink = theme.ink
        accent = theme.accent
        onAccent = theme.onAccent
        highlight()
    }

    func show(options: [String], above key: CGRect, in bounds: CGRect, keyWidth: CGFloat) {
        self.options = options
        selected = 0
        labels.forEach { $0.removeFromSuperview() }
        labels = options.map { text in
            let label = UILabel()
            label.text = text
            label.textAlignment = .center
            label.font = .systemFont(ofSize: 24, weight: .regular)
            label.layer.cornerRadius = 7
            label.layer.cornerCurve = .continuous
            label.clipsToBounds = true
            addSubview(label)
            return label
        }
        // Long lists (Vietnamese vowels) get narrower cells so they fit on the keyboard.
        let cell = min(keyWidth + 2, (bounds.width - 12) / CGFloat(max(options.count, 1)))
        let width = cell * CGFloat(options.count) + 8
        let height = key.height + 8
        // Starts over the pressed key and opens toward the middle of the keyboard.
        let opensLeft = key.midX > bounds.midX
        var x = opensLeft ? key.maxX - width + 4 : key.minX - 4
        x = min(max(x, bounds.minX + 2), bounds.maxX - width - 2)
        let y = max(key.minY - height - 4, bounds.minY)
        frame = CGRect(x: x, y: y, width: width, height: height)
        for (i, label) in labels.enumerated() {
            label.frame = CGRect(x: 4 + CGFloat(i) * cell, y: 4, width: cell, height: height - 8)
        }
        if opensLeft { selected = options.count - 1 }
        highlight()
        isHidden = false
    }

    func select(at point: CGPoint) {
        guard !labels.isEmpty else { return }
        let index = min(labels.count - 1, max(0, Int((point.x - 4) / (labels[0].frame.width))))
        guard index != selected else { return }
        selected = index
        highlight()
    }

    private func highlight() {
        for (i, label) in labels.enumerated() {
            label.backgroundColor = i == selected ? accent : .clear
            label.textColor = i == selected ? onAccent : ink
        }
    }
}

private extension UIFont {
    /// The rounded design of the system font, like the app's titles.
    var rounded: UIFont {
        guard let descriptor = fontDescriptor.withDesign(.rounded) else { return self }
        return UIFont(descriptor: descriptor, size: pointSize)
    }
}

extension KeyboardView: EmojiPanelDelegate {
    func emojiPanel(_ panel: EmojiPanelView, insert emoji: String) {
        delegate?.keyboardView(self, insert: emoji)
    }

    func emojiPanelDelete(_ panel: EmojiPanelView) {
        delegate?.keyboardViewDelete(self)
    }

    func emojiPanelShowLetters(_ panel: EmojiPanelView) {
        setMode(.typing)
    }

    func emojiPanelStartSearch(_ panel: EmojiPanelView) {
        setMode(.emojiSearch)
    }
}

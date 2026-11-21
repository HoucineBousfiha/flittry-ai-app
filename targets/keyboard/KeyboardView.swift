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
    /// The keyboard's appearance changed in its Settings panel: the colors are worked out again.
    func keyboardViewSettingsChanged(_ view: KeyboardView)
    /// A word suggestion was tapped: replace the word being typed with it.
    func keyboardView(_ view: KeyboardView, replaceCurrentWordWith suggestion: TypingSuggestions.Suggestion)
    /// The text just before the cursor (Korean syllables are rebuilt from it).
    func keyboardViewTextBefore(_ view: KeyboardView) -> String?
    /// The message in the app's text field, as far as iOS lets a keyboard see it (Shorten, Expand).
    func keyboardViewMessage(_ view: KeyboardView) -> String
    /// Replaces that message with `text`.
    func keyboardView(_ view: KeyboardView, replaceMessageWith text: String)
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
    /// Translate's language search: the keys type into a search field, matching languages above.
    case languageSearch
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
    /// The return key's icon (send, search, new line); nil shows `returnTitle` instead.
    var returnSymbol: String? = "return" { didSet { if returnSymbol != oldValue { applyTheme() } } }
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
    /// A search field is open (emoji or language): the keys type into it and the keyboard is taller.
    var isSearching: Bool { mode == .emojiSearch || mode == .languageSearch }
    /// Translate's language search: its results row, and which pill it picks for.
    private let languageResults = LanguageResultsView()
    private var languageSearchSide = TranslatePanel.Side.to
    private var strings: KeyboardStrings { KeyboardStrings.current(appLanguage: sharedSettings?.appLanguage) }

    private var keys: [KeyKind] = []
    private var keyViews: [KeyView] = []
    private let background = CAGradientLayer()
    private let popup = KeyPopupView()
    private let accentsView = AccentsView()
    /// Above the keys: where the user pastes the message they got (M5 writes the replies).
    private let pasteBar = PasteBar()
    /// Word suggestions, in the paste field's place while a word is being typed.
    private let suggestionBar = SuggestionBar()
    /// The suggestions for the word being typed (set by the controller); empty: the paste field.
    var suggestions: [TypingSuggestions.Suggestion] = [] {
        didSet {
            guard suggestions != oldValue else { return }
            suggestionBar.show(suggestions, rtl: strings.isRTL)
            updateStrip()
        }
    }
    /// The layout being typed with: the spell checker's language.
    var languageCode: String { layout.code }
    /// Takes the place of the keys while the replies show.
    private let repliesPanel = RepliesPanel()
    /// The tools behind the options button in the paste field, over a blur of the keys.
    private let optionsPanel = OptionsPanel()
    /// Translate, in place of the keys like the replies.
    private let translatePanel = TranslatePanel()
    private(set) var showingTranslate = false
    /// The moods (the five and the user's own), in place of the keys too.
    private let moodsPanel = MoodsPanel()
    private(set) var showingMoods = false
    /// The keyboard's Settings panel is showing (in the keys' place).
    private(set) var showingSettings = false
    private let settingsPanel = KeyboardSettingsPanel()
    /// The AI consent card (App Store 5.1.1(i)), in place of the keys before the first AI action.
    private let consentPanel = ConsentPanel()
    /// The Full Access setup guide, when an AI action is tapped without it.
    private let fullAccessPanel = FullAccessPanel()
    private(set) var showingFullAccess = false
    private(set) var showingConsent = false
    /// Shorten or Expand, in place of the keys too.
    private let textToolPanel = TextToolPanel()
    private(set) var showingTextTool = false
    /// The AI action waiting for the user's answer on the consent card.
    private var pendingAI: (() -> Void)?
    /// A panel (replies, translate, moods or the consent card) is in the keys' place.
    private var keysCovered: Bool { showingReplies || showingTranslate || showingMoods || showingSettings || showingConsent || showingTextTool || showingFullAccess }
    /// A short note in the middle of the keys ("Coming soon").
    private let toast = ToastView()
    private(set) var showingReplies = false
    /// Counts the replies asked for: only the answer to the latest one is shown.
    private var repliesRequest = 0
    /// The message and mood of the replies on screen, and the replies shown before them (so
    /// "Write new replies" never repeats one).
    private var lastReplies: (message: String, mood: Mood, shown: [String])?
    /// Replies opened from Translate: the user's language, so each reply comes with its meaning.
    private var repliesExplainIn: String?
    /// The replies already written for the pasted message, per mood (with Sassy's spice, the
    /// texting style and Translate's language): going back to a mood shows them at once, without
    /// asking the server again or using a free reply. Memory only: emptied when the message
    /// changes and when the keyboard goes away (`forgetReplies`).
    private var replyMemory: [String: RepliesClient.ReplySet] = [:]
    private var replyMemoryMessage: String?
    /// Chat Memory: the conversation the pasted message was matched to, so asking again (another
    /// mood, "Write new replies") keeps it there and the picked reply lands in it.
    /// `remembered`: the replies followed earlier messages of that conversation (the 🧠 sign shows).
    private var chatMatch: (message: String, chatId: String, remembered: Bool)?
    /// Chat Memory's nudge: this message came soon after another paste (likely the same chat) and
    /// memory is off, so its replies end with "Same chat? Let Flittry remember it". Once per
    /// keyboard session, 3 times ever.
    private var nudgeThisMessage = false
    private var nudgedThisSession = false
    /// Reading the clipboard needs Full Access (an iOS rule); set by the controller.
    var hasFullAccess = false
    /// The clipboard's changeCount when we last pasted (or saw it empty): a message already
    /// pasted isn't offered again until something new is copied.
    private var usedClipboard = -1

    /// Which key each finger is on.
    private var touchKeys: [ObjectIdentifier: Int] = [:]
    /// The order the fingers landed in (typing with two thumbs: the earlier key is typed first).
    private var touchOrder: [ObjectIdentifier: Int] = [:]
    private var touchCounter = 0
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

    private static let customMoodKey = "flittry.keyboardCustomMood"
    /// The user's own mood in use, picked in the Moods panel; nil: one of the five
    /// (`currentMood`). Dropped when the mood is gone or locked (deleted in the app, Plus ended).
    private var activeCustomMood: SharedCustomMood? {
        guard let id = UserDefaults.standard.string(forKey: Self.customMoodKey) else { return nil }
        return sharedSettings?.customMoods?.first { $0.id == id && !$0.isLocked }
    }

    private var moodChoice: MoodChoice {
        activeCustomMood.map { .custom($0.id) } ?? .flittry(Mood.allCases[currentMood])
    }

    private func choose(_ choice: MoodChoice) {
        switch choice {
        case .flittry(let mood):
            UserDefaults.standard.removeObject(forKey: Self.customMoodKey)
            currentMood = Mood.allCases.firstIndex(of: mood) ?? Mood.center
        case .custom(let id):
            UserDefaults.standard.set(id, forKey: Self.customMoodKey)
        }
        updateSpaceMascot(animated: true)
    }

    // MARK: Space-bar moods

    /// The moods in the slider while the space bar is held (set when it opens).
    private var barChoices: [MoodChoice] = []

    /// The space bar's moods: the newest of the app's list and the keyboard's own.
    var spaceBarList: SpaceBarList {
        [SharedStore.keyboardSpaceBar(), sharedSettings?.spaceBarMoods].compactMap { $0 }.max { $0.at < $1.at }
            ?? SpaceBarList(ids: SpaceBarList.defaultIds, at: 0)
    }

    /// Saves a new order from the keyboard (the app picks it up next time it opens).
    func saveSpaceBar(_ choices: [MoodChoice]) {
        SharedStore.saveSpaceBar(SpaceBarList(ids: choices.prefix(SpaceBarList.max).map(\.id), at: Date().timeIntervalSince1970 * 1000))
    }

    /// What the slider shows: the list without what can't be used (Sassy under 18, a deleted or
    /// locked mood of the user's own); the default five if nothing is left.
    func spaceBarChoices(_ ids: [String]? = nil) -> [MoodChoice] {
        func usable(_ list: [String]) -> [MoodChoice] {
            var seen = Set<String>()
            return list.compactMap { MoodChoice(id: $0) }.filter { choice in
                guard seen.insert(choice.id).inserted, isUsable(choice) else { return false }
                return true
            }
        }
        let choices = usable(ids ?? spaceBarList.ids)
        return choices.isEmpty ? usable(SpaceBarList.defaultIds) : choices
    }

    func isUsable(_ choice: MoodChoice) -> Bool {
        switch choice {
        case .flittry(let mood): return mood != .sassy || sharedSettings?.adult != false
        case .custom(let id): return sharedSettings?.customMoods?.contains { $0.id == id && !$0.isLocked } == true
        }
    }

    func art(for choice: MoodChoice) -> MoodArt {
        switch choice {
        case .flittry(let mood): return .flittry(mood)
        case .custom(let id):
            return sharedSettings?.customMoods?.first { $0.id == id }.map(MoodArt.custom) ?? .flittry(Mood.allCases[Mood.center])
        }
    }

    func name(for choice: MoodChoice) -> String {
        switch choice {
        case .flittry(let mood): return mood.name(in: sharedSettings?.appLanguage)
        case .custom(let id): return sharedSettings?.customMoods?.first { $0.id == id }?.name ?? ""
        }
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
        if isSearching { m.bar += Self.searchRow(landscape: landscape) }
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
            self.haptics.impactOccurred(intensity: 0.5)
            EmojiData.shared.addRecent(emoji)
            self.delegate?.keyboardView(self, insert: emoji)
        }
        pasteBar.onPaste = { [weak self] in
            guard let self else { return }
            self.haptics.impactOccurred(intensity: 0.5)
            let board = UIPasteboard.general
            // The copied message when there is one; until then (no Full Access, nothing copied)
            // the demo message, so the replies UI can still be tried.
            let copied = self.hasFullAccess && board.hasStrings
                ? board.string?.trimmingCharacters(in: .whitespacesAndNewlines) : nil
            self.usedClipboard = board.changeCount
            // Replies come next: the connection to the server is opened now, so they start sooner.
            RepliesClient.warmUp(apiUrl: self.sharedSettings?.apiUrl, hasFullAccess: self.hasFullAccess)
            self.pasteBar.message = (copied?.isEmpty == false ? copied : nil) ?? self.strings.demoMessage
            self.pasteBar.canPaste = false
            if self.showingTranslate { self.refreshTranslate() }
        }
        pasteBar.onClear = { [weak self] in
            guard let self else { return }
            self.pasteBar.message = nil
            self.showReplies(false)
            if self.showingTranslate { self.refreshTranslate() }
        }
        pasteBar.onGenerate = { [weak self] in
            // A fresh start from the paste field: no meanings (new replies from the panel keep them).
            if self?.showingReplies == false { self?.repliesExplainIn = nil }
            self?.closeOptions()
            self?.requireAiConsent { self?.showReplies(true) }
        }
        pasteBar.onOptions = { [weak self] in self?.toggleOptions() }
        suggestionBar.onPick = { [weak self] suggestion in
            guard let self else { return }
            self.tick.selectionChanged()
            self.delegate?.keyboardView(self, replaceCurrentWordWith: suggestion)
        }
        optionsPanel.onDismiss = { [weak self] in self?.closeOptions() }
        optionsPanel.onPick = { [weak self] option in
            guard let self else { return }
            self.closeOptions()
            switch option {
            case .translate:
                self.requireAiConsent { self.showTranslate(true) }
            case .moods:
                self.showMoods(true)
            case .settings:
                // The settings people need while typing, in the keyboard (it may not open the app,
                // App Store 4.4.1); the rest is in the Flittry app, as the panel says.
                self.showSettings(true)
            case .shorten, .expand, .rewrite:
                // The user's message (or the pasted one), made shorter, longer, or said in the
                // space bar's mood (Rewrite): needs text first.
                guard self.textToolSource() != nil else { self.toast.show(self.strings.toolNeedsText); return }
                self.requireAiConsent { self.showTextTool(option) }
            }
        }
        repliesPanel.onClose = { [weak self] in self?.showReplies(false) }
        // A spice picked in the header: saved (the app adopts it), then Sassy writes again at it.
        repliesPanel.onSpice = { [weak self] level in
            guard let self, self.showingReplies else { return }
            SharedStore.saveSpice(level)
            self.lastReplies = nil
            self.showReplies(true)
        }
        repliesPanel.onReport = { [weak self] reason, content, done in
            guard let self else { return }
            let settings = self.sharedSettings
            let report = ReportSender.Report(
                reason: reason,
                content: content,
                mood: self.moodChoice.id,
                appLanguage: self.strings.code,
                demo: false
            )
            ReportSender.send(report, dsn: settings?.sentryDsn, environment: settings?.environment, done: done)
        }
        repliesPanel.onForgetChat = { [weak self] in
            guard let self, let match = self.chatMatch else { return }
            let chats = ChatMemory.load(settings: self.sharedSettings, hasFullAccess: self.hasFullAccess)
            ChatMemory.save(chats.filter { $0.id != match.chatId })
            self.chatMatch = nil
            self.toast.show(self.strings.forgotThisChat)
        }
        repliesPanel.onPick = { [weak self] reply in
            guard let self else { return }
            self.haptics.impactOccurred(intensity: 0.6)
            self.rememberPick(reply)
            self.delegate?.keyboardView(self, insert: reply)
            // The reply is in the chat: back to the keys, ready for the next message.
            self.pasteBar.message = nil
            self.showReplies(false)
        }
        translatePanel.onClose = { [weak self] in self?.showTranslate(false) }
        translatePanel.onSearch = { [weak self] side in self?.startLanguageSearch(side: side) }
        languageResults.isHidden = true
        languageResults.onPick = { [weak self] code in self?.endLanguageSearch(picking: code) }
        textToolPanel.onClose = { [weak self] in self?.showTextTool(nil) }
        textToolPanel.onGetPlus = { [weak self] in self?.openPaywall() }
        translatePanel.onGetPlus = { [weak self] in self?.openPaywall() }
        textToolPanel.onNote = { [weak self] note in self?.toast.show(note) }
        textToolPanel.onRun = { [weak self] action, previous, done in
            guard let self, let source = self.textToolSourceText else { return }
            // Rewrite speaks in the space bar's mood (the user's own mood: in its own voice).
            let mood = self.activeCustomMood?.base ?? Mood.allCases[self.currentMood]
            RepliesClient.textTool(
                action == .rewrite ? "rewrite" : action == .shorten ? "shorten" : "expand",
                text: source,
                previous: previous,
                mood: action == .rewrite ? mood : nil,
                spice: action == .rewrite && mood == .sassy ? self.sassySpice : nil,
                customMoodId: action == .rewrite ? self.activeCustomMood?.id : nil,
                consent: SharedStore.aiConsent(app: self.sharedSettings?.aiConsent),
                gender: self.sharedSettings?.gender,
                apiUrl: self.sharedSettings?.apiUrl,
                hasFullAccess: self.hasFullAccess,
                done: done
            )
        }
        textToolPanel.onUse = { [weak self] text in
            guard let self else { return }
            self.haptics.impactOccurred(intensity: 0.6)
            if self.textToolReplaces {
                self.delegate?.keyboardView(self, replaceMessageWith: text)
            } else {
                self.delegate?.keyboardView(self, insert: text)
            }
            self.showTextTool(nil)
        }
        textToolPanel.onReport = { [weak self] reason, content, done in
            guard let self else { return }
            let settings = self.sharedSettings
            var report = ReportSender.Report(
                reason: reason,
                content: content,
                mood: self.textToolPanel.action == .rewrite ? "rewrite" : self.textToolPanel.action == .shorten ? "shorten" : "expand",
                appLanguage: self.strings.code,
                demo: false
            )
            report.kind = .edit
            ReportSender.send(report, dsn: settings?.sentryDsn, environment: settings?.environment, done: done)
        }
        // The translation itself, from Flittry's server (inside the consent check, like the replies).
        translatePanel.onTranslate = { [weak self] text, from, to, done in
            guard let self else { return }
            RepliesClient.translate(
                text,
                from: from,
                to: to,
                consent: SharedStore.aiConsent(app: self.sharedSettings?.aiConsent),
                gender: self.sharedSettings?.gender,
                apiUrl: self.sharedSettings?.apiUrl,
                hasFullAccess: self.hasFullAccess,
                done: done
            )
        }
        translatePanel.onNote = { [weak self] note in self?.toast.show(note) }
        // Reply: Flittry's replies to the message (they close Translate).
        translatePanel.onReply = { [weak self] in
            guard let self else { return }
            // The replies stay in the message's language (they go back to the sender), each with
            // what it means in the language the user translated into.
            let into = self.translatePanel.languagePair.1
            self.requireAiConsent {
                self.repliesExplainIn = into
                self.showReplies(true)
            }
        }
        // Report a translation: the same reasons and Sentry project as the replies.
        translatePanel.onReport = { [weak self] reason, content, done in
            guard let self else { return }
            let settings = self.sharedSettings
            var report = ReportSender.Report(
                reason: reason,
                content: content,
                mood: self.moodChoice.id,
                appLanguage: self.strings.code,
                demo: false
            )
            report.kind = .translation
            (report.from, report.to) = self.translatePanel.languagePair
            ReportSender.send(report, dsn: settings?.sentryDsn, environment: settings?.environment, done: done)
        }
        fullAccessPanel.onClose = { [weak self] in self?.showFullAccess(false) }
        consentPanel.onDecide = { [weak self] agreed in
            guard let self else { return }
            self.haptics.impactOccurred(intensity: 0.6)
            SharedStore.saveAiConsent(given: agreed)
            let run = self.pendingAI
            self.pendingAI = nil
            self.showConsent(false)
            if agreed { run?() }
        }
        moodsPanel.onClose = { [weak self] in self?.showMoods(false) }
        settingsPanel.onClose = { [weak self] in self?.showSettings(false) }
        settingsPanel.onNote = { [weak self] note in self?.toast.show(note) }
        settingsPanel.onAppearance = { [weak self] mode in
            guard let self else { return }
            SharedStore.appearance = mode
            self.delegate?.keyboardViewSettingsChanged(self)
        }
        settingsPanel.onLanguages = { [weak self] codes in
            guard let self else { return }
            SharedStore.saveEdits(writingLanguages: codes, settings: self.sharedSettings)
            self.updateLanguages()
        }
        settingsPanel.onAutocorrect = { on in SharedStore.autocorrect = on }
        settingsPanel.onChatMemory = { [weak self] on in
            guard let self else { return }
            ChatMemory.saveChoice(on, settings: self.sharedSettings)
            if !on { self.chatMatch = nil }
        }
        settingsPanel.onForgetChats = { [weak self] in
            ChatMemory.erase()
            self?.chatMatch = nil
        }
        settingsPanel.onStyle = { [weak self] style in
            guard let self else { return }
            SharedStore.saveEdits(textingStyle: style, settings: self.sharedSettings)
        }
        moodsPanel.onSaveOrder = { [weak self] order in self?.saveSpaceBar(order) }
        moodsPanel.onLocked = { [weak self] reason in
            UINotificationFeedbackGenerator().notificationOccurred(.warning)
            self?.toast.show(reason)
        }
        moodsPanel.onPick = { [weak self] choice in
            guard let self else { return }
            self.tick.selectionChanged()
            self.choose(choice)
            // The ring moves to it, then back to the keys with the new mood on the space bar.
            self.refreshMoods(selected: choice)
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { [weak self] in self?.showMoods(false) }
        }
        moodsPanel.onCreate = { [weak self] in
            // A keyboard may not open apps (App Store 4.4.1): moods are created in the app.
            self?.toast.show(self?.strings.createInApp ?? "")
        }
        applyPasteBarText()
        updateLanguages()
        rebuild()
    }

    /// Sassy's spice for adults: the keyboard's own pick when it's newer than the app's, else the
    /// app's. Nil under 18 (Sassy isn't offered, and the server ignores spice anyway).
    private var sassySpice: String? {
        guard sharedSettings?.adult ?? false else { return nil }
        let app = sharedSettings?.spice.flatMap { SpiceChoice.levels.contains($0) ? $0 : nil } ?? "teasing"
        guard let own = SharedStore.keyboardSpice(), SpiceChoice.levels.contains(own.level) else { return app }
        return own.at > (sharedSettings?.spiceAt ?? 0) ? own.level : app
    }

    /// Agreed (in the app or here) to the current AI disclosure: the AI may be used.
    var hasAiConsent: Bool { SharedStore.aiConsent(app: sharedSettings?.aiConsent)?.isValid == true }

    /// Every AI action goes through here: it runs at once with consent, else the consent card
    /// shows first and the action runs only after "I agree" (App Store 5.1.1(i), 5.1.2(i)).
    private func requireAiConsent(_ run: @escaping () -> Void) {
        // Without Full Access the AI can't be reached: the setup guide instead of a failure.
        guard hasFullAccess else { showFullAccess(true); return }
        if hasAiConsent { run(); return }
        pendingAI = run
        showConsent(true)
    }

    /// Shows the AI consent card in place of the keys, or goes back to the keys.
    private func showConsent(_ on: Bool) {
        if on {
            guard mode == .typing else { return }
            if showingReplies { showReplies(false) }
            if showingTranslate { showTranslate(false) }
            if showingTextTool { showTextTool(nil) }
            if showingMoods { showMoods(false) }
            if showingSettings { showSettings(false) }
            if moodMode { stopMoodMode() }
            cancelAccents()
            popup.isHidden = true
            consentPanel.show(strings: strings)
        }
        guard on != showingConsent else { return }
        showingConsent = on
        cover(with: consentPanel, on: on)
        if on { UIAccessibility.post(notification: .screenChanged, argument: consentPanel) }
    }

    /// The Full Access setup guide in place of the keys, or back to the keys.
    private func showFullAccess(_ on: Bool) {
        if on {
            guard mode == .typing else { return }
            if showingReplies { showReplies(false) }
            if showingTranslate { showTranslate(false) }
            if showingTextTool { showTextTool(nil) }
            if showingMoods { showMoods(false) }
            if showingSettings { showSettings(false) }
            if showingConsent { pendingAI = nil; showConsent(false) }
            if moodMode { stopMoodMode() }
            cancelAccents()
            popup.isHidden = true
            UINotificationFeedbackGenerator().notificationOccurred(.warning)
            fullAccessPanel.show(strings: strings)
            fullAccessPanel.apply(theme: theme)
        }
        guard on != showingFullAccess else { return }
        showingFullAccess = on
        cover(with: fullAccessPanel, on: on)
        if on { UIAccessibility.post(notification: .screenChanged, argument: fullAccessPanel) }
    }

    /// Shows the moods in place of the keys, or goes back to the keys.
    private func showMoods(_ on: Bool) {
        if on {
            guard mode == .typing else { return }
            if showingReplies { showReplies(false) }
            if showingTranslate { showTranslate(false) }
            if showingTextTool { showTextTool(nil) }
            if showingConsent { pendingAI = nil; showConsent(false) }
            if showingFullAccess { showFullAccess(false) }
            if moodMode { stopMoodMode() }
            cancelAccents()
            popup.isHidden = true
            haptics.impactOccurred(intensity: 0.6)
            refreshMoods(selected: moodChoice)
        }
        guard on != showingMoods else { return }
        showingMoods = on
        if !on { moodsPanel.setEditing(false, animated: false) }
        cover(with: moodsPanel, on: on)
    }

    /// The keyboard's Settings panel, in the keys' place (or back to the keys).
    private func showSettings(_ on: Bool) {
        if on {
            guard mode == .typing else { return }
            if showingReplies { showReplies(false) }
            if showingTranslate { showTranslate(false) }
            if showingTextTool { showTextTool(nil) }
            if showingMoods { showMoods(false) }
            if showingConsent { pendingAI = nil; showConsent(false) }
            if showingFullAccess { showFullAccess(false) }
            if moodMode { stopMoodMode() }
            cancelAccents()
            popup.isHidden = true
            haptics.impactOccurred(intensity: 0.6)
            settingsPanel.show(
                appearance: SharedStore.appearance,
                languages: SharedStore.writingLanguages(settings: sharedSettings) ?? languages.map(\.code),
                style: SharedStore.textingStyle(settings: sharedSettings) ?? .standard,
                autocorrect: SharedStore.autocorrect,
                chatMemory: ChatMemory.isOn(settings: sharedSettings, hasFullAccess: hasFullAccess),
                chatCount: ChatMemory.isOn(settings: sharedSettings, hasFullAccess: hasFullAccess) ? ChatMemory.load(settings: sharedSettings, hasFullAccess: hasFullAccess).count : 0,
                plus: sharedSettings?.plus,
                hasFullAccess: hasFullAccess,
                strings: strings
            )
            settingsPanel.apply(theme: theme)
        }
        guard on != showingSettings else { return }
        showingSettings = on
        updateStrip()
        cover(with: settingsPanel, on: on)
    }

    private func refreshMoods(selected: MoodChoice) {
        moodsPanel.show(
            custom: sharedSettings?.customMoods ?? [],
            selected: selected,
            adult: sharedSettings?.adult ?? true,
            appLanguage: sharedSettings?.appLanguage,
            spaceBar: spaceBarChoices(),
            defaultSpaceBar: spaceBarChoices(SpaceBarList.defaultIds),
            strings: strings
        )
    }

    /// A panel takes the keys' place (or gives it back): it fades and rises in, the keys fade out.
    private func cover(with panel: UIView, on: Bool) {
        touchKeys.removeAll()
        stopDeleteRepeat()
        let reduce = UIAccessibility.isReduceMotionEnabled
        panel.isHidden = false
        panel.alpha = on ? 0 : 1
        panel.transform = on && !reduce ? CGAffineTransform(translationX: 0, y: 12) : .identity
        UIView.animate(withDuration: reduce ? 0 : 0.25, delay: 0, options: [.curveEaseOut]) {
            panel.alpha = on ? 1 : 0
            panel.transform = .identity
            self.keyViews.forEach { $0.alpha = self.keysCovered ? 0 : 1 }
        } completion: { _ in
            panel.isHidden = panel === self.moodsPanel ? !self.showingMoods
                : panel === self.settingsPanel ? !self.showingSettings
                : panel === self.translatePanel ? !self.showingTranslate
                : panel === self.consentPanel ? !self.showingConsent
                : panel === self.fullAccessPanel ? !self.showingFullAccess
                : panel === self.textToolPanel ? !self.showingTextTool
                : !self.showingReplies
            self.keyViews.forEach { $0.isHidden = self.mode == .emoji || self.keysCovered; $0.alpha = 1 }
        }
    }

    /// Translate on the message in the paste field: from its detected language into the user's
    /// own (the app's language; if the message is already in it, their other writing language,
    /// else English, or French for an English message). Any of Flittry's languages can be
    /// picked; the user's writing languages come first in the list.
    private func refreshTranslate() {
        let s = strings
        let offered = TranslatePanel.languages
        let text = pasteBar.message
        // Full codes ("pt-BR", "zh-Hans"), as Translate offers them; the detector wants the base ones.
        let writing = sharedSettings?.writingLanguages ?? []
        let from = text.flatMap { TranslatePanel.detectLanguage(of: $0, likely: writing.map { String($0.prefix(2)) } + [s.code]) } ?? s.code
        let others = writing.filter { offered.contains($0) && !$0.hasPrefix(from) }
        let to = from != s.code ? s.code : others.first ?? (from == "en" ? "fr" : "en")
        translatePanel.canCopy = hasFullAccess
        translatePanel.show(text: text, from: from, to: to, preferred: writing + [s.code], strings: s)
    }

    /// The text Shorten / Expand work on: the message in the app's field (replaced in place), else
    /// the pasted one (typed in). Nil: nothing to work on.
    private func textToolSource() -> (text: String, replaces: Bool)? {
        let field = delegate?.keyboardViewMessage(self).trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        if !field.isEmpty { return (field, true) }
        if let pasted = pasteBar.message?.trimmingCharacters(in: .whitespacesAndNewlines), !pasted.isEmpty { return (pasted, false) }
        return nil
    }
    /// What the open tool works on, read when it opened (the field can't change meanwhile: the keys are covered).
    private var textToolSourceText: String?
    private var textToolReplaces = true

    /// Shows Shorten or Expand in place of the keys (nil: back to the keys).
    private func showTextTool(_ action: KeyboardOption?) {
        let on = action != nil
        if let action {
            guard mode == .typing, let source = textToolSource() else { return }
            if showingReplies { showReplies(false) }
            if showingTranslate { showTranslate(false) }
            if showingMoods { showMoods(false) }
            if showingSettings { showSettings(false) }
            if moodMode { stopMoodMode() }
            cancelAccents()
            popup.isHidden = true
            haptics.impactOccurred(intensity: 0.6)
            textToolSourceText = source.text
            textToolReplaces = source.replaces
            textToolPanel.canCopy = hasFullAccess
            let mood = activeCustomMood?.base ?? Mood.allCases[currentMood]
            let moodName = activeCustomMood?.name ?? mood.name(in: sharedSettings?.appLanguage)
            textToolPanel.show(action: action, replaces: source.replaces, moodName: moodName, strings: strings)
        } else {
            textToolPanel.stop()
            textToolSourceText = nil
        }
        guard on != showingTextTool else { return }
        showingTextTool = on
        cover(with: textToolPanel, on: on)
    }

    /// Shows Translate in place of the keys, on the pasted message (else the demo one), or goes
    /// back to the keys.
    private func showTranslate(_ on: Bool) {
        if on {
            guard mode == .typing else { return }
            if showingReplies { showReplies(false) }
            if showingMoods { showMoods(false) }
            if showingSettings { showSettings(false) }
            if moodMode { stopMoodMode() }
            cancelAccents()
            popup.isHidden = true
            haptics.impactOccurred(intensity: 0.6)
            refreshTranslate()
        } else {
            translatePanel.stop()
        }
        guard on != showingTranslate else { return }
        showingTranslate = on
        cover(with: translatePanel, on: on)
    }

    /// Asks the server for the replies, then shows them (or what went wrong). An answer that comes
    /// after the panel closed or after new replies were asked for is ignored.
    /// Which replies a request would write: the mood (one of the five or the user's own), Sassy's
    /// spice, Translate's language and the texting style.
    private func replyMemoryKey(mood: Mood) -> String {
        let style = SharedStore.textingStyle(settings: sharedSettings)
        return [
            moodChoice.id,
            mood == .sassy ? (sassySpice ?? "") : "",
            repliesExplainIn ?? "",
            style.map { "\($0.laugh),\($0.emojis),\($0.length),\($0.vibe)" } ?? "",
        ].joined(separator: "|")
    }

    /// What the keyboard is showing, for memory reports ("typing", "emoji", "replies"…).
    var screenName: String {
        if mode == .emoji || mode == .emojiSearch { return mode == .emoji ? "emoji" : "emoji_search" }
        if showingReplies { return "replies" }
        if showingTranslate { return "translate" }
        if showingTextTool { return "text_tool" }
        if showingMoods { return "moods" }
        if showingSettings { return "settings" }
        return mode == .languageSearch ? "language_search" : "typing"
    }

    /// iOS is short of memory: frees what can be rebuilt later (the emoji list unless the emoji
    /// keyboard is open, the replies kept per mood). Returns what was freed, for the report.
    @discardableResult
    func releaseMemory() -> [String] {
        var freed: [String] = []
        if mode != .emoji, mode != .emojiSearch, EmojiData.shared.isLoaded {
            // The panel's copy too, or nothing would actually be freed.
            emojiPanel.clear()
            EmojiData.shared.unload()
            freed.append("emoji_list")
        }
        if !showingReplies {
            forgetReplies()
            freed.append("reply_memory")
        }
        return freed
    }

    /// Forgets the replies kept for the message (the keyboard is going away).
    func forgetReplies() {
        replyMemory.removeAll()
        replyMemoryMessage = nil
    }

    private func writeReplies(message: String, mood: Mood, previous: [String], memoryKey: String? = nil) {
        repliesRequest += 1
        let request = repliesRequest
        let s = strings
        // Chat Memory (Plus, on): the saved conversations go along, for a message the user pasted
        // (never the demo message).
        let memory: ChatMemory.Payload? = {
            guard pasteBar.message == message, ChatMemory.isOn(settings: sharedSettings, hasFullAccess: hasFullAccess) else { return nil }
            let chats = ChatMemory.load(settings: sharedSettings, hasFullAccess: hasFullAccess)
            let matched = chatMatch?.message == message ? chatMatch?.chatId : nil
            return ChatMemory.payload(chats: chats, message: message, matchedId: matched, now: Date().timeIntervalSince1970 * 1000)
        }()
        RepliesClient.fetch(
            .init(mood: mood, message: message, appLanguage: s.code, previous: previous, consent: SharedStore.aiConsent(app: sharedSettings?.aiConsent), spice: mood == .sassy ? sassySpice : nil, gender: sharedSettings?.gender, explainIn: repliesExplainIn, customMoodId: activeCustomMood?.id, textingStyle: SharedStore.textingStyle(settings: sharedSettings), memory: memory.map(ChatMemory.json)),
            apiUrl: sharedSettings?.apiUrl,
            hasFullAccess: hasFullAccess
        ) { [weak self] result in
            guard let self else { return }
            // Saved even when the panel closed meanwhile: the message did get its replies.
            if case .success(let set) = result, let memory { self.rememberMatch(set, message: message, payload: memory) }
            guard request == self.repliesRequest, self.showingReplies else { return }
            switch result {
            case .success(let set):
                if let memoryKey, self.replyMemoryMessage == message { self.replyMemory[memoryKey] = set }
                self.repliesPanel.reveal(set.replies, meanings: set.meanings)
                // Chat Memory: 🧠 when the replies followed a remembered conversation (and, the very
                // first time, a short note saying so).
                let remembered = memory != nil && self.chatMatch?.message == message && self.chatMatch?.remembered == true
                self.repliesPanel.setRemembered(remembered)
                // A second paste from the same chat with memory off: the nudge, once the replies are in.
                if self.nudgeThisMessage, memory == nil {
                    self.nudgeThisMessage = false
                    DispatchQueue.main.asyncAfter(deadline: .now() + 1.2) { [weak self] in
                        guard let self, self.showingReplies, self.lastReplies?.message == message else { return }
                        self.showMemoryNudge()
                    }
                }
                if remembered, !UserDefaults.standard.bool(forKey: "flittry.chatRememberedShown") {
                    UserDefaults.standard.set(true, forKey: "flittry.chatRememberedShown")
                    DispatchQueue.main.asyncAfter(deadline: .now() + 1.0) { [weak self] in self?.toast.show(self?.strings.chatRememberedFirst ?? "") }
                }
                // Free plan: how many free replies are left today, once the replies are in.
                if let left = set.left {
                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) { [weak self] in self?.toast.show(self?.strings.freeRepliesLeft(left) ?? "") }
                }
            case .failure(let failure):
                self.showRepliesFailure(failure, message: message, mood: mood, previous: previous)
            }
        }
    }

    /// Chat Memory: saves which conversation the message belongs to (a new one or a saved one) and
    /// its new summary. On the free plan the server refused it: the switch goes off, the chats go.
    private func rememberMatch(_ set: RepliesClient.ReplySet, message: String, payload: ChatMemory.Payload) {
        if set.memoryRefused {
            ChatMemory.saveChoice(false, settings: sharedSettings)
            chatMatch = nil
            return
        }
        guard let chat = set.chat else { return }
        // Two moods asked quickly for the same paste: the first answer placed it, the second keeps it there.
        if !payload.known, chatMatch?.message == message { return }
        let chats = ChatMemory.load(settings: sharedSettings, hasFullAccess: hasFullAccess)
        let saved = ChatMemory.record(message: message, index: chat.index, summary: chat.summary, payload: payload, chats: chats, now: Date().timeIntervalSince1970 * 1000)
        ChatMemory.save(saved.chats)
        // Remembered: a saved conversation was continued (asked again: it had messages before this one).
        let remembered = chat.index >= 0 && (!payload.known || !(payload.chats.first?.turns.isEmpty ?? true))
        chatMatch = (message, saved.chatId, remembered)
    }

    /// Notes a new pasted message (when, and a fingerprint of it: never the text) and says whether
    /// it's time for Chat Memory's nudge: another message was pasted less than 10 minutes ago,
    /// memory is off (not turned off on purpose, for Plus), and the nudge hasn't been shown this
    /// session or 3 times already. Free users get the Plus version of the nudge.
    private func notePaste(_ message: String) -> Bool {
        let defaults = UserDefaults.standard
        let now = Date().timeIntervalSince1970
        let fingerprint = String(message.unicodeScalars.reduce(UInt64(5381)) { ($0 &* 33) &+ UInt64($1.value) })
        let previousAt = defaults.double(forKey: "flittry.lastPasteAt")
        let previous = defaults.string(forKey: "flittry.lastPasteFingerprint")
        defaults.set(now, forKey: "flittry.lastPasteAt")
        defaults.set(fingerprint, forKey: "flittry.lastPasteFingerprint")
        guard previousAt > 0, now - previousAt < 600, previous != fingerprint,
              !nudgedThisSession, defaults.integer(forKey: "flittry.memoryNudges") < 3,
              hasFullAccess, !ChatMemory.isOn(settings: sharedSettings, hasFullAccess: hasFullAccess),
              let plus = sharedSettings?.plus else { return false }
        // A Plus user who turned it off on purpose isn't asked again.
        if plus, ChatMemory.choice(settings: sharedSettings)?.on == false { return false }
        return true
    }

    /// Chat Memory's nudge under the replies: Turn on (Plus) or Get Plus (free).
    private func showMemoryNudge() {
        let s = strings
        let defaults = UserDefaults.standard
        nudgedThisSession = true
        defaults.set(defaults.integer(forKey: "flittry.memoryNudges") + 1, forKey: "flittry.memoryNudges")
        if sharedSettings?.plus == true {
            repliesPanel.showTip(s.memoryNudgePlus, button: s.memoryNudgeTurnOn, plus: false) { [weak self] in
                guard let self else { return }
                UINotificationFeedbackGenerator().notificationOccurred(.success)
                ChatMemory.saveChoice(true, settings: self.sharedSettings)
                // Never nudged again once it's on.
                defaults.set(3, forKey: "flittry.memoryNudges")
                self.toast.show(self.strings.chatMemoryTurnedOn)
            }
        } else {
            repliesPanel.showTip(s.memoryNudgeFree, button: s.memoryNudgeGetPlus, plus: true) { [weak self] in self?.openPaywall() }
        }
    }

    /// Chat Memory: the reply the user picked is what they (probably) said next in that conversation.
    private func rememberPick(_ reply: String) {
        guard let match = chatMatch, match.message == lastReplies?.message,
              ChatMemory.isOn(settings: sharedSettings, hasFullAccess: hasFullAccess) else { return }
        let chats = ChatMemory.load(settings: sharedSettings, hasFullAccess: hasFullAccess)
        ChatMemory.save(ChatMemory.picked(reply: reply, message: match.message, chatId: match.chatId, chats: chats, now: Date().timeIntervalSince1970 * 1000))
    }

    /// "Get Flittry Plus": a keyboard may not open apps (App Store 4.4.1), so it says where to get it.
    private func openPaywall() {
        UINotificationFeedbackGenerator().notificationOccurred(.warning)
        toast.show(strings.plusInApp)
    }

    private func showRepliesFailure(_ failure: RepliesClient.Failure, message: String, mood: Mood, previous: [String]) {
        let s = strings
        // The note says what to do; the button only goes back (a keyboard may not open apps, App Store 4.4.1).
        let backToKeys = { [weak self] in self?.showReplies(false) ?? () }
        switch failure {
        case .needsFullAccess:
            repliesPanel.fail(s.repliesNeedFullAccess, button: s.backToKeys, action: backToKeys)
        case .needsApp:
            repliesPanel.fail(s.repliesNeedApp, button: s.backToKeys, action: backToKeys)
        case .blocked:
            repliesPanel.fail(s.repliesBlocked, button: s.pickMood) { [weak self] in self?.showMoods(true) }
        case .adultOnly:
            repliesPanel.fail(s.adultOnly, button: s.pickMood) { [weak self] in self?.showMoods(true) }
        case .needsPlus, .quotaReached:
            // The paywall in the app (`flittryaiapp://paywall`).
            repliesPanel.fail(failure == .needsPlus ? s.plusNeeded : s.quotaReached, button: s.getPlus, plus: true) { [weak self] in self?.openPaywall() }
        case .fairUse:
            repliesPanel.fail(s.fairUseReached, button: s.backToKeys) { [weak self] in self?.showReplies(false) }
        case .paused:
            repliesPanel.fail(s.aiPaused, button: s.backToKeys) { [weak self] in self?.showReplies(false) }
        case .updateRequired:
            repliesPanel.fail(s.updateRequired, button: s.backToKeys) { [weak self] in self?.showReplies(false) }
        case .needsConsent, .failed, .alreadyShort:
            repliesPanel.fail(s.repliesFailed, button: s.tryAgain) { [weak self] in
                guard let self, self.showingReplies else { return }
                self.repliesPanel.startWriting(
                    mood: mood,
                    art: self.activeCustomMood.map(MoodArt.custom),
                    moodName: self.activeCustomMood?.name ?? mood.name(in: self.sharedSettings?.appLanguage),
                    writing: s.writing,
                    rtl: s.isRTL,
                    closeLabel: s.backToKeys
                )
                self.writeReplies(message: message, mood: mood, previous: previous, memoryKey: self.replyMemoryKey(mood: mood))
            }
        }
    }

    /// Shows the replies in place of the keys (Flittry "writes" in the mood picked on the space
    /// bar), or goes back to the keys.
    private func showReplies(_ on: Bool) {
        if on {
            guard mode == .typing else { return }
            if showingTranslate { showTranslate(false) }
            if showingTextTool { showTextTool(nil) }
            if showingMoods { showMoods(false) }
            if showingSettings { showSettings(false) }
            if moodMode { stopMoodMode() }
            cancelAccents()
            popup.isHidden = true
            haptics.impactOccurred(intensity: 0.6)
            // The mood in use: one of the five, or the user's own (the server writes in its own voice:
            // its traits, length, emojis, tone and note; the mood it's built on is the fallback).
            let custom = activeCustomMood
            let mood = custom?.base ?? Mood.allCases[currentMood]
            let s = strings
            // "Write new replies" on the same message and mood: the ones on screen are sent along
            // so the new ones are different.
            let message = pasteBar.message ?? s.demoMessage
            let again = showingReplies && lastReplies?.message == message && lastReplies?.mood == mood
            let previous = again ? (lastReplies?.shown ?? []) + repliesPanel.shownReplies : []
            repliesPanel.strings = s
            repliesPanel.startWriting(
                mood: mood,
                art: custom.map(MoodArt.custom),
                moodName: custom?.name ?? mood.name(in: sharedSettings?.appLanguage),
                writing: s.writing,
                rtl: s.isRTL,
                closeLabel: s.backToKeys
            )
            repliesPanel.setSpice(mood == .sassy ? sassySpice : nil, names: s.spiceLevels, title: s.spiceTitle)
            lastReplies = (message, mood, previous)
            if replyMemoryMessage != message {
                replyMemory.removeAll()
                replyMemoryMessage = message
                nudgeThisMessage = pasteBar.message == message && notePaste(message)
            }
            let key = replyMemoryKey(mood: mood)
            if !again, let remembered = replyMemory[key] {
                // This mood's replies to this message are already here: shown at once.
                repliesRequest += 1
                repliesPanel.reveal(remembered.replies, meanings: remembered.meanings, instant: true)
                repliesPanel.setRemembered(chatMatch?.message == message && chatMatch?.remembered == true)
            } else {
                writeReplies(message: message, mood: mood, previous: previous, memoryKey: key)
            }
        } else {
            repliesRequest += 1
            lastReplies = nil
            repliesExplainIn = nil
            repliesPanel.stop()
        }
        guard on != showingReplies else { return }
        showingReplies = on
        pasteBar.regenerates = on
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
            self.keyViews.forEach { $0.isHidden = self.mode == .emoji || self.keysCovered; $0.alpha = 1 }
        }
    }

    /// The field's hint and direction follow the app language (Arabic: right to left).
    /// Called while the keyboard is up: shows the Paste hint and chip when something new was copied.
    /// hasStrings and changeCount don't read the clipboard, so iOS shows no paste banner here.
    func checkClipboard() {
        let board = UIPasteboard.general
        let count = board.changeCount
        guard count != checkedClipboard || !hasFullAccess else { return }
        checkedClipboard = count
        pasteBar.canPaste = hasFullAccess && count != usedClipboard && board.hasStrings
    }
    private var checkedClipboard = -1

    private func toggleOptions() {
        if optionsPanel.isOpen { closeOptions(); return }
        guard mode == .typing else { return }
        if moodMode { stopMoodMode() }
        cancelAccents()
        popup.isHidden = true
        stopDeleteRepeat()
        touchKeys.values.forEach { if $0 < keyViews.count { keyViews[$0].isPressed = false } }
        touchKeys.removeAll()
        haptics.impactOccurred(intensity: 0.6)
        // An AI tool comes next: open the connection to the server now.
        RepliesClient.warmUp(apiUrl: sharedSettings?.apiUrl, hasFullAccess: hasFullAccess)
        optionsPanel.open(from: pasteBar.optionsCenter(in: optionsPanel))
        pasteBar.optionsOpen = true
    }

    private func closeOptions() {
        guard optionsPanel.isOpen else { return }
        optionsPanel.close()
        pasteBar.optionsOpen = false
    }

    /// The paste row: word suggestions while a word is being typed (and nothing else is open),
    /// else the paste field.
    private func updateStrip() {
        let typing = mode == .typing
        let suggesting = typing && !suggestions.isEmpty && !pasteBar.optionsOpen && !showingReplies && !showingTranslate && !showingTextTool && !showingMoods && !showingSettings
        pasteBar.isHidden = !typing || suggesting
        suggestionBar.isHidden = !suggesting
    }

    private func applyPasteBarText() {
        suggestionBar.hint = strings.suggestionHint
        pasteBar.optionsLabel = strings.options
        optionsPanel.setNames(strings.optionNames, rtl: strings.isRTL)
        pasteBar.placeholder = strings.pastePlaceholder
        pasteBar.pasteLabel = strings.paste
        pasteBar.clearLabel = strings.clear
        pasteBar.generateLabel = strings.generate
        pasteBar.regenerateLabel = strings.regenerate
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
        keys = rows().flatMap { $0 }
        // The keys are reused: switching language, page or shift relabels them instead of making
        // ~35 new views each time, so the switch is instant.
        while keyViews.count > keys.count { keyViews.removeLast().removeFromSuperview() }
        while keyViews.count < keys.count { keyViews.append(KeyView()) }
        keyViews.forEach { addSubview($0); $0.reset(); $0.isHidden = mode == .emoji }
        // Above the keys: the emoji search, the blur, the space bar again, the mood bar and its
        // name, the emoji keyboard (covers everything), then the popups.
        [pasteBar, suggestionBar, searchResults, languageResults, searchBar, blur, moodBar, moodName, emojiPanel, repliesPanel, translatePanel, textToolPanel, moodsPanel, settingsPanel, consentPanel, fullAccessPanel, optionsPanel, popup, accentsView, toast].forEach { addSubview($0) }
        updateStrip()
        repliesPanel.isHidden = !showingReplies
        translatePanel.isHidden = !showingTranslate
        textToolPanel.isHidden = !showingTextTool
        moodsPanel.isHidden = !showingMoods
        settingsPanel.isHidden = !showingSettings
        consentPanel.isHidden = !showingConsent
        fullAccessPanel.isHidden = !showingFullAccess
        keyViews.forEach { $0.isHidden = $0.isHidden || keysCovered }
        if let space = keys.firstIndex(of: .space) { insertSubview(keyViews[space], aboveSubview: blur) }
        touchKeys.removeAll()
        touchOrder.removeAll()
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
        case .returnKey: return isSearching || returnSymbol != nil ? nil : returnTitle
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
        case .returnKey: return isSearching ? "checkmark" : returnSymbol
        default: return nil
        }
    }

    private func isFunctionKey(_ kind: KeyKind) -> Bool {
        switch kind {
        case .character, .space: return false
        case .returnKey: return false
        default: return true
        }
    }

    private func applyTheme() {
        background.colors = [theme.backgroundTop.cgColor, theme.backgroundBottom.cgColor]
        popup.apply(theme: theme)
        pasteBar.apply(theme: theme)
        suggestionBar.apply(theme: theme)
        repliesPanel.apply(theme: theme)
        optionsPanel.apply(theme: theme)
        translatePanel.apply(theme: theme)
        textToolPanel.apply(theme: theme)
        moodsPanel.apply(theme: theme)
        settingsPanel.apply(theme: theme)
        consentPanel.apply(theme: theme)
        fullAccessPanel.apply(theme: theme)
        toast.apply(theme: theme)
        accentsView.apply(theme: theme)
        moodBar.apply(theme: theme)
        moodName.textColor = theme.ink
        emojiPanel.theme = theme
        searchBar.apply(theme: theme)
        searchResults.apply(theme: theme)
        languageResults.apply(theme: theme)
        for (i, kind) in keys.enumerated() {
            // The return key is always Flittry's indigo button (a ✓ while searching emojis).
            let prominent = kind == .returnKey
            let isCharacter: Bool = { if case .character = kind { return true } else { return false } }()
            keyViews[i].configure(
                title: kind == .space ? spaceFlash : title(for: kind),
                symbol: symbol(for: kind),
                arrow: kind == .space && mode == .typing && spaceFlash == nil,
                isCharacter: isCharacter,
                style: prominent ? .primary(theme) : isFunctionKey(kind) ? .function(theme) : .letter(theme),
                accent: theme.accent
            )
            keyViews[i].accessibilityLabel = accessibilityName(for: kind)
        }
        updateSpaceMascot(animated: false)
    }

    /// Shows the mood in use as its name, quiet gray, in the middle of the space bar (the one
    /// being picked while sliding), so the user always knows which mood Flittry writes in.
    private func updateSpaceMascot(animated: Bool) {
        guard let space = keys.firstIndex(of: .space) else { return }
        // While sliding: the mood under the finger; else the mood in use (maybe the user's own).
        let choice = moodMode && barChoices.indices.contains(moodBar.selected) ? barChoices[moodBar.selected] : moodChoice
        let moodName = name(for: choice)
        // A plain space bar while searching emojis, like Apple's; the language flash wins too.
        let shown = mode == .typing && spaceFlash == nil && !moodName.isEmpty
        keyViews[space].setMoodName(shown ? moodName : nil, color: theme.ink.withAlphaComponent(theme.spaceMoodAlpha), animated: animated)
        keyViews[space].accessibilityValue = moodName
    }

    private func accessibilityName(for kind: KeyKind) -> String {
        switch kind {
        case .character(let c): return characterText(c)
        case .language: return layout.name
        case .shift: return "shift"
        case .delete: return "delete"
        case .space: return "space"
        case .returnKey: return isSearching ? strings.done : returnTitle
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
        suggestionBar.frame = pasteBar.frame
        repliesPanel.frame = CGRect(x: 0, y: strip.bar, width: bounds.width, height: bounds.height - strip.bar - strip.bottom)
        translatePanel.frame = repliesPanel.frame
        textToolPanel.frame = repliesPanel.frame
        moodsPanel.frame = repliesPanel.frame
        settingsPanel.frame = repliesPanel.frame
        consentPanel.frame = repliesPanel.frame
        fullAccessPanel.frame = repliesPanel.frame
        optionsPanel.frame = CGRect(x: 0, y: strip.bar, width: bounds.width, height: bounds.height - strip.bar)
        toast.center = CGPoint(x: bounds.midX, y: strip.bar + (bounds.height - strip.bar) / 2)
        let m = metrics
        if isSearching {
            let sm = bounds.width > 500 ? SearchMetrics.landscape : SearchMetrics.portrait
            let inset = m.side + 5
            searchBar.frame = CGRect(x: inset, y: sm.fieldTop, width: bounds.width - inset * 2, height: sm.fieldHeight)
            searchResults.frame = CGRect(x: 0, y: sm.fieldTop + sm.fieldHeight + sm.gap, width: bounds.width, height: sm.resultsHeight)
            languageResults.frame = searchResults.frame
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
                // bounds + center, not frame: a pressed key is scaled down, and frame is undefined
                // on a transformed view.
                keyViews[index].bounds = CGRect(origin: .zero, size: frame.size)
                keyViews[index].center = CGPoint(x: frame.midX, y: frame.midY)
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
            let spaceY = keyViews[space].restingFrame.minY
            let barH = min(82, spaceY - 40)
            moodBar.frame = CGRect(x: m.side + 3, y: spaceY - 34 - barH, width: inner - 6, height: barH)
            moodName.frame = CGRect(x: 0, y: spaceY - 31, width: width, height: 26)
        }
    }

    // MARK: Touches

    /// The key under a finger: the one containing it (gaps included), else the nearest.
    private func keyIndex(at point: CGPoint) -> Int? {
        let m = metrics
        if let hit = keyViews.firstIndex(where: { $0.restingFrame.insetBy(dx: -m.keyGap / 2, dy: -m.rowGap / 2).contains(point) }) {
            return hit
        }
        // Only the key area counts: a touch in the strip above the keys does nothing.
        guard bounds.contains(point), point.y >= m.keysTop - m.rowGap / 2 else { return nil }
        return keyViews.indices.min { distance(point, keyViews[$0].restingFrame) < distance(point, keyViews[$1].restingFrame) }
    }

    private func distance(_ p: CGPoint, _ r: CGRect) -> CGFloat {
        let dx = max(r.minX - p.x, 0, p.x - r.maxX)
        let dy = max(r.minY - p.y, 0, p.y - r.maxY)
        return dx * dx + dy * dy
    }

    override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent?) {
        // The emoji keyboard and the replies handle their own touches; the keys under them are hidden.
        guard mode != .emoji, !keysCovered, !optionsPanel.isOpen else { return }
        for touch in touches {
            let point = touch.location(in: self)
            guard let i = keyIndex(at: point) else { continue }
            let id = ObjectIdentifier(touch)
            commitHeldKeys()
            touchKeys[id] = i
            touchCounter += 1
            touchOrder[id] = touchCounter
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
            // Only once the finger is well inside the other key: a tap that drifts a little across
            // the edge (a rolling fingertip) still types the key it landed on.
            guard let current = touchKeys[id], case .character = keys[current],
                  let next = keyIndex(at: point), next != current, case .character = keys[next],
                  isWellInside(point, next) else { continue }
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
            touchOrder.removeValue(forKey: id)
        }
    }

    /// Typing fast with two thumbs, a finger lands while the other is still on a letter or the
    /// space bar. Like Apple's keyboard, the earlier key is typed right now, so the letters never
    /// come out swapped ("teh") whichever finger lifts first. Not while a held key does something
    /// else (picking an accent, sliding between moods); shift and delete act when pressed.
    private func commitHeldKeys() {
        let held = touchKeys.sorted { (touchOrder[$0.key] ?? 0) < (touchOrder[$1.key] ?? 0) }
        for (id, i) in held where i < keys.count {
            switch keys[i] {
            case .character:
                if id == accentTouch {
                    guard accentsView.isHidden else { continue }
                    cancelAccents()
                }
            case .space:
                if id == spaceTouch {
                    guard !moodMode else { continue }
                    _ = endSpaceTouch(id)
                }
            default:
                continue
            }
            touchKeys.removeValue(forKey: id)
            touchOrder.removeValue(forKey: id)
            release(i, commit: true)
        }
    }

    /// The point is clearly on this key (not just past its edge).
    private func isWellInside(_ point: CGPoint, _ i: Int) -> Bool {
        let frame = keyViews[i].restingFrame
        return frame.insetBy(dx: frame.width * 0.2, dy: frame.height * 0.15).contains(point)
    }

    override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent?) {
        for touch in touches {
            let id = ObjectIdentifier(touch)
            _ = endSpaceTouch(id)
            if id == accentTouch { cancelAccents() }
            if let i = touchKeys.removeValue(forKey: id) { release(i, commit: false) }
            touchOrder.removeValue(forKey: id)
        }
    }

    private func press(_ i: Int, feedback: Bool = true) {
        guard i < keys.count else { return }
        let kind = keys[i]
        keyViews[i].isPressed = true
        if feedback {
            haptics.impactOccurred(intensity: 0.5)
            // Ready for the next key, so the next tap's feedback isn't late.
            haptics.prepare()
            // The iPhone's own key click, only when the user has it on (Settings → Sounds &
            // Haptics → Keyboard Feedback → Sound), like Apple's keyboard.
            UIDevice.current.playInputClick()
        }
        switch kind {
        case .character:
            popup.show(text: title(for: kind) ?? "", above: keyViews[i].restingFrame, in: bounds)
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
            if isSearching {
                updateSearch(searchQuery + " ")
            } else {
                hangul.reset()
                delegate?.keyboardViewSpace(self)
            }
            if page != .letters { setPage(.letters) }
        case .returnKey:
            if mode == .emojiSearch {
                setMode(.emoji)
            } else if mode == .languageSearch {
                // Return picks the first match (none: back to Translate as it was).
                endLanguageSearch(picking: matchingLanguages(searchQuery).first)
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
        if isSearching {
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
        setShift(shift.afterLetter)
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
        accentsView.show(options: shown, above: keyViews[i].restingFrame, in: bounds, keyWidth: keyViews[i].restingFrame.width)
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
        // The user's space-bar moods; the slide starts on the mood in use (the middle if it isn't one).
        barChoices = spaceBarChoices()
        moodBar.setMoods(barChoices.map { art(for: $0) })
        moodAtStart = barChoices.firstIndex(of: moodChoice) ?? barChoices.count / 2
        moodBar.select(moodAtStart, animated: false)
        moodName.text = name(for: barChoices[moodAtStart])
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
        let index = min(barChoices.count - 1, max(0, moodAtStart + Int((dx / Self.moodStep).rounded())))
        guard index != moodBar.selected else { return }
        moodBar.select(index, animated: true)
        moodName.text = name(for: barChoices[index])
        updateSpaceMascot(animated: true)
        // The tick on every switch (iOS only plays it with Full Access on).
        tick.selectionChanged()
        tick.prepare()
    }

    private func stopMoodMode() {
        moodMode = false
        // Sliding picks the mood under the finger; a hold without a move keeps the mood in use.
        if barChoices.indices.contains(moodBar.selected), moodBar.selected != moodAtStart || !barChoices.contains(moodChoice) {
            choose(barChoices[moodBar.selected])
        }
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
        closeOptions()
        // The language search comes from Translate and goes back to it: Translate stays as it is.
        if showingTranslate, next != .languageSearch, mode != .languageSearch { showTranslate(false) }
        if showingTextTool { showTextTool(nil) }
        if showingMoods { showMoods(false) }
            if showingSettings { showSettings(false) }
        // Leaving the letters: the AI action waiting on the card is dropped (nothing is sent).
        if showingConsent { pendingAI = nil; showConsent(false) }
        if showingFullAccess { showFullAccess(false) }
        let wasSearching = isSearching
        if moodMode { stopMoodMode() }
        mode = next
        popup.isHidden = true
        cancelAccents()
        stopDeleteRepeat()
        emojiPanel.isHidden = next != .emoji
        updateStrip()
        let searching = next == .emojiSearch || next == .languageSearch
        searchBar.isHidden = !searching
        searchResults.isHidden = next != .emojiSearch
        languageResults.isHidden = next != .languageSearch
        switch next {
        case .emoji:
            emojiPanel.strings = strings
            emojiPanel.prepare()
        case .emojiSearch, .languageSearch:
            page = .letters
            shift = .off
            updateSearch("")
            searchBar.startBlinking()
            rebuild()
        case .typing:
            break
        }
        if wasSearching, !searching { rebuild() }
        keyViews.forEach { $0.isHidden = next == .emoji }
        if wasSearching != searching { delegate?.keyboardViewHeightDidChange(self) }
        applyTheme()
        setNeedsLayout()
    }

    /// Translate's 🔍: the panel steps aside (kept as it is), the keys come back and type into a
    /// search field, matching languages above it.
    private func startLanguageSearch(side: TranslatePanel.Side) {
        guard showingTranslate else { return }
        languageSearchSide = side
        showingTranslate = false
        translatePanel.isHidden = true
        setMode(.languageSearch)
        UIAccessibility.post(notification: .screenChanged, argument: searchBar)
    }

    /// Back to Translate as it was; with a language, it's picked for the side being chosen.
    private func endLanguageSearch(picking code: String?) {
        guard mode == .languageSearch else { return }
        setMode(.typing)
        showingTranslate = true
        cover(with: translatePanel, on: true)
        if let code { translatePanel.pickFromSearch(code, side: languageSearchSide) }
    }

    /// The languages matching the search, in the list's order (the user's own first).
    private func matchingLanguages(_ query: String) -> [String] {
        let app = strings.code
        return translatePanel.orderedLanguages.filter { TranslatePanel.matches($0, query: query, appLanguage: app) }
    }

    /// When the keyboard is hidden: an emoji search doesn't stay open for the next text field.
    func endEmojiSearch() {
        if mode == .emojiSearch { setMode(.emoji) }
        if mode == .languageSearch { endLanguageSearch(picking: nil) }
    }

    private func updateSearch(_ query: String) {
        searchQuery = query
        let strings = self.strings
        if mode == .languageSearch {
            searchBar.set(query: query, strings: strings, placeholder: strings.searchLanguage)
            languageResults.isRTL = strings.isRTL
            languageResults.show(matchingLanguages(query).map { ($0, translatePanel.displayName($0)) }, emptyText: strings.noLanguage)
            return
        }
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
        if isSearching {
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
        setShift(shift.tapped(quick: now.timeIntervalSince(lastShiftTap) < 0.35))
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
        // The keyboard's own change (its Settings panel) wins when it's newer than the app's.
        let next = KeyboardLayout.forWritingLanguages(SharedStore.writingLanguages(settings: sharedSettings))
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
        // Capitals and suggestions follow the new language at once.
        delegate?.keyboardViewSettingsChanged(self)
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

/// One key: a soft raised rounded rect with a label, an SF Symbol, or the mood-slider arrow
/// (space bar). Pressing sinks it a little and lets it spring back.
final class KeyView: UIView {
    private let label = UILabel()
    private let icon = UIImageView()
    private let arrow = SpaceArrowView()
    /// The soft raised fill and its shadow (SoftSurface.swift).
    private let surface = SoftBackground()
    /// Space bar only: the chosen mood's name, quiet gray, in the middle of the key.
    private let moodLabel = UILabel()
    private var style = KeyStyle.letter(.light)
    private var accentColor = UIColor.purple

    var isPressed = false {
        didSet {
            guard isPressed != oldValue else { return }
            paint()
            // Down at once, back up quickly without a wobble: a key should feel firm.
            springPress(isPressed, settle: true)
        }
    }
    /// The space bar while choosing a mood: outlined and glowing in the accent color.
    var isActive = false { didSet { paint() } }
    /// Where the key sits when not pressed (frame shrinks while a press scales it down).
    var restingFrame: CGRect {
        CGRect(x: center.x - bounds.width / 2, y: center.y - bounds.height / 2, width: bounds.width, height: bounds.height)
    }

    override init(frame: CGRect) {
        super.init(frame: frame)
        isUserInteractionEnabled = false
        isAccessibilityElement = true
        accessibilityTraits = .keyboardKey
        backgroundColor = .clear
        layer.cornerCurve = .continuous
        layer.shadowRadius = 7
        layer.shadowOffset = .zero
        addSubview(surface)
        label.textAlignment = .center
        label.adjustsFontSizeToFitWidth = true
        label.minimumScaleFactor = 0.6
        icon.contentMode = .center
        moodLabel.textAlignment = .center
        moodLabel.font = .flittry(15, .semibold)
        moodLabel.adjustsFontSizeToFitWidth = true
        moodLabel.minimumScaleFactor = 0.7
        moodLabel.lineBreakMode = .byTruncatingTail
        moodLabel.isHidden = true
        [moodLabel, label, icon, arrow].forEach { addSubview($0) }
    }

    /// Back to a plain key before it's reused for another letter (see `rebuild`).
    func reset() {
        if isPressed { isPressed = false }
        if isActive { isActive = false }
        layer.removeAllAnimations()
        transform = .identity
        alpha = 1
        moodLabel.isHidden = true
        moodLabel.text = nil
        accessibilityValue = nil
    }

    /// Sets the mood name in the middle of the key (nil hides it). Animated: a quick cross-fade.
    func setMoodName(_ name: String?, color: UIColor, animated: Bool) {
        moodLabel.textColor = color
        moodLabel.isHidden = name == nil
        guard moodLabel.text != name else { return }
        if animated, moodLabel.text != nil, name != nil {
            UIView.transition(with: moodLabel, duration: 0.18, options: [.transitionCrossDissolve, .beginFromCurrentState]) {
                self.moodLabel.text = name
            }
        } else {
            moodLabel.text = name
        }
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    func configure(title: String?, symbol: String?, arrow showArrow: Bool, isCharacter: Bool, style: KeyStyle, accent: UIColor) {
        self.style = style
        accentColor = accent
        paint()
        label.text = title
        label.textColor = style.ink
        // Apple's sizes: letters 22.5 pt (25 pt lowercase; 26 pt for scripts without capitals, like
        // Arabic), labels like "123" 16 pt. A letter is never shrunk to fit its key, so wide
        // letters (ض ش) stay as big as the others.
        let lowercase = title.map { $0 == $0.lowercased() && $0 != $0.uppercased() } ?? false
        let caseless = title.map { $0.lowercased() == $0.uppercased() && $0.unicodeScalars.contains { CharacterSet.letters.contains($0) } } ?? false
        label.font = isCharacter ? .flittry(caseless ? 26 : lowercase ? 25 : 22, .medium) : .flittry(16, .semibold)
        label.adjustsFontSizeToFitWidth = !isCharacter
        // A letter wider than its key (ض ص are ~30 pt on a ~32 pt key) must never be truncated:
        // UILabel's tail truncation breaks the glyph apart. Clip mode plus a label that may grow
        // past the key's padding (see layoutSubviews) draws the whole letter.
        label.lineBreakMode = isCharacter ? .byClipping : .byTruncatingTail
        label.isHidden = title == nil
        let config = UIImage.SymbolConfiguration(pointSize: 18, weight: .semibold)
        icon.image = symbol.flatMap { UIImage(systemName: $0, withConfiguration: config) }
        icon.tintColor = style.ink
        icon.isHidden = symbol == nil
        arrow.isHidden = !showArrow
        // Quiet: the key's own ink, faded.
        arrow.color = style.ink.withAlphaComponent(0.3)
        setNeedsLayout()
    }

    private func paint() {
        surface.style = style
        surface.isPressed = isPressed
        // While picking a mood, the space bar is outlined and glows instead of its soft shadow.
        surface.showsShadow = !isActive
        layer.borderColor = accentColor.cgColor
        layer.borderWidth = isActive ? 1.5 : 0
        layer.shadowColor = accentColor.cgColor
        layer.shadowOpacity = isActive ? 0.55 : 0
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        let radius = min(11, bounds.height * 0.26)
        layer.cornerRadius = radius
        surface.frame = bounds
        surface.cornerRadius = radius
        layer.shadowPath = UIBezierPath(roundedRect: bounds, cornerRadius: radius).cgPath
        // Lowercase letters sit a little higher, as on Apple's keys.
        var labelFrame = bounds.insetBy(dx: 4, dy: 0)
        if !label.adjustsFontSizeToFitWidth {
            // Letters: as wide as the glyph needs, still centred on the key.
            let needed = ceil(label.intrinsicContentSize.width) + 2
            if needed > labelFrame.width { labelFrame = labelFrame.insetBy(dx: (labelFrame.width - needed) / 2, dy: 0) }
        }
        label.frame = labelFrame.offsetBy(dx: 0, dy: label.font.pointSize > 24 ? -1.5 : 0)
        icon.frame = bounds
        // Between the ‹ › arrows.
        moodLabel.frame = bounds.insetBy(dx: 30, dy: 0)
        arrow.frame = CGRect(x: 10, y: bounds.midY - 6, width: bounds.width - 20, height: 12)
    }
}

/// The ‹ › on the space bar: hold and slide to switch moods.
final class SpaceArrowView: UIView {
    var color = UIColor.purple { didSet { setNeedsDisplay() } }

    override init(frame: CGRect) {
        super.init(frame: frame)
        backgroundColor = .clear
        isOpaque = false
        contentMode = .redraw
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    /// Two small soft chevrons at the ends, ‹ and ›: "slide" without a line across the key.
    override func draw(_ rect: CGRect) {
        let midY = bounds.midY
        let half: CGFloat = 4.5
        let depth: CGFloat = 4
        color.setStroke()
        for left in [true, false] {
            let tip = left ? CGFloat(1.5) : bounds.width - 1.5
            let base = left ? tip + depth : tip - depth
            let chevron = UIBezierPath()
            chevron.move(to: CGPoint(x: base, y: midY - half))
            chevron.addLine(to: CGPoint(x: tip, y: midY))
            chevron.addLine(to: CGPoint(x: base, y: midY + half))
            chevron.lineWidth = 2
            chevron.lineCapStyle = .round
            chevron.lineJoinStyle = .round
            chevron.stroke()
        }
    }
}

/// The bubble that shows the letter above the finger.
final class KeyPopupView: UIView {
    private let label = UILabel()
    private let surface = SoftBackground()

    override init(frame: CGRect) {
        super.init(frame: frame)
        isUserInteractionEnabled = false
        surface.cornerRadius = 14
        surface.shadowRadius = 10
        surface.shadowOffset = 4
        label.textAlignment = .center
        label.font = .flittry(38, .medium)
        [surface, label].forEach { addSubview($0) }
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    func apply(theme: KeyboardTheme) {
        surface.style = .popup(theme)
        label.textColor = theme.ink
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
        surface.frame = CGRect(x: 0, y: 0, width: width, height: height)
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
    private let surface = SoftBackground()

    var choice: String? { options.indices.contains(selected) ? options[selected] : nil }

    override init(frame: CGRect) {
        super.init(frame: frame)
        isUserInteractionEnabled = false
        surface.cornerRadius = 12
        surface.shadowRadius = 6
        surface.shadowOffset = 3
        addSubview(surface)
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    func apply(theme: KeyboardTheme) {
        surface.style = .popup(theme)
        ink = theme.ink
        // The chosen accent: Flittry's indigo, white letter, in both themes.
        accent = theme.primaryTop
        onAccent = theme.onPrimary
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
            label.font = .flittry(24, .medium)
            label.lineBreakMode = .byClipping
            label.layer.cornerRadius = 8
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
        surface.frame = bounds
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

/// A short note over the keys that fades away by itself.
final class ToastView: UIView {
    private let surface = SoftBackground()
    private let label = UILabel()
    private var hideWork: DispatchWorkItem?

    override init(frame: CGRect) {
        super.init(frame: frame)
        isUserInteractionEnabled = false
        alpha = 0
        surface.shadowRadius = 8
        surface.shadowOffset = 3
        label.font = .flittry(15, .semibold)
        label.textAlignment = .center
        [surface, label].forEach { addSubview($0) }
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    func apply(theme: KeyboardTheme) {
        surface.style = .popup(theme)
        label.textColor = theme.ink
    }

    func show(_ text: String) {
        label.text = text
        // Up to two lines, never wider than the keyboard (a longer note wraps).
        label.numberOfLines = 2
        let maxWidth = max(120, (superview?.bounds.width ?? 360) - 32)
        let size = label.sizeThatFits(CGSize(width: maxWidth - 32, height: .greatestFiniteMagnitude))
        let center = self.center
        bounds = CGRect(x: 0, y: 0, width: min(maxWidth, ceil(size.width) + 32), height: max(38, ceil(size.height) + 18))
        self.center = center
        surface.frame = bounds
        label.frame = bounds
        superview?.bringSubviewToFront(self)
        UIAccessibility.post(notification: .announcement, argument: text)
        let reduce = UIAccessibility.isReduceMotionEnabled
        transform = reduce ? .identity : CGAffineTransform(scaleX: 0.85, y: 0.85)
        UIView.animate(withDuration: reduce ? 0.15 : 0.35, delay: 0.12, usingSpringWithDamping: 0.7, initialSpringVelocity: 0, options: [.beginFromCurrentState]) {
            self.alpha = 1
            self.transform = .identity
        }
        hideWork?.cancel()
        let work = DispatchWorkItem { [weak self] in
            UIView.animate(withDuration: 0.25) { self?.alpha = 0 }
        }
        hideWork = work
        // Long enough to read: a longer note stays up longer (up to 4 s).
        DispatchQueue.main.asyncAfter(deadline: .now() + min(4, 1.4 + Double(max(0, text.count - 30)) * 0.04), execute: work)
    }
}

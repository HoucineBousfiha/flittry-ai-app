import UIKit

/// Takes the place of the keys while Flittry writes: first the mood's mascot "writing" over three
/// shimmering cards until the server answers (`RepliesClient`), then the three replies, one after
/// another, or a short note with a button when it failed. Tapping a reply types it; the keyboard
/// button goes back to the keys.
///
/// Reporting (App Store rules for AI-written content): the flag in the header reports the replies on
/// screen, a long press on one reports that reply. A grid of reasons takes the cards' place; picking
/// one sends it (`onReport`), then a thank-you (or an error) shows for a moment.
final class RepliesPanel: UIView {
    var onPick: ((String) -> Void)?
    var onClose: (() -> Void)?
    /// A reason and the reported text; call the completion with whether it was sent.
    var onReport: ((ReportReason, String, @escaping (Bool) -> Void) -> Void)?
    /// Sassy's spice picked in the header ("teasing", "bold", "fire").
    var onSpice: ((String) -> Void)?
    /// Chat Memory: "Forget this chat" was tapped (the replies came from a remembered conversation).
    var onForgetChat: (() -> Void)?
    var strings = KeyboardStrings.en { didSet { applyStrings() } }

    private let mascot = UIImageView()
    private let title = UILabel()
    private let close = SoftButton()
    private let flag = SoftButton()
    /// Chat Memory: 🧠 when these replies followed a remembered conversation. Tap or hold: "Forget this chat".
    private let memory = SoftButton()
    private let forgetPill = SoftButton(cornerRadius: 15)
    private var remembered = false
    private var forgetTimer: Timer?
    /// A one-line tip under the replies (Chat Memory's nudge), with one button.
    private let tip = UIView()
    private let tipLabel = UILabel()
    private let tipButton = SoftButton(cornerRadius: 13)
    private var tipAction: (() -> Void)?
    private var tipIsPlus = false
    private let reasons = ReportReasonsView()
    /// Sassy's spice levels, next to the flag (only while Sassy writes, for adults).
    private let spice = SpiceControl()
    private var cards: [ReplyCard] = []
    /// When writing failed: what happened, and a button (Try again, or another way out).
    private let note = UILabel()
    private let noteButton = SoftButton(cornerRadius: 16)
    private var noteAction: (() -> Void)?
    /// When the mascot started writing, so the replies never pop in before it has really "written".
    private var writingSince = Date()
    private var replies: [String] = []
    /// What's being reported while the reasons show, else nil.
    private var reporting: String?
    private var moodName = ""
    private var revealed = false
    private var dotsTimer: Timer?
    private var revealTimer: Timer?
    private var theme = KeyboardTheme.light
    private var isRTL = false
    private var mascotScale: CGFloat = 1

    /// The shortest "writing" moment, even when the server answers faster.
    private static let minimumWriting: TimeInterval = 0.9

    override init(frame: CGRect) {
        super.init(frame: frame)
        mascot.contentMode = .scaleAspectFit
        title.font = .flittry(16, .bold)
        close.setImage(UIImage(systemName: "keyboard.chevron.compact.down", withConfiguration: UIImage.SymbolConfiguration(pointSize: 15, weight: .semibold)), for: .normal)
        close.addAction(UIAction { [weak self] _ in
            guard let self else { return }
            if self.reporting != nil { self.endReport() } else { self.onClose?() }
        }, for: .touchUpInside)
        flag.setImage(UIImage(systemName: "flag", withConfiguration: UIImage.SymbolConfiguration(pointSize: 14, weight: .semibold)), for: .normal)
        flag.isHidden = true
        flag.addAction(UIAction { [weak self] _ in
            guard let self else { return }
            self.startReport(self.cards.map(\.text).filter { !$0.isEmpty }.joined(separator: " / "))
        }, for: .touchUpInside)
        memory.setImage(UIImage(systemName: "brain.head.profile", withConfiguration: UIImage.SymbolConfiguration(pointSize: 14, weight: .semibold)), for: .normal)
        memory.isHidden = true
        memory.addAction(UIAction { [weak self] _ in self?.toggleForget() }, for: .touchUpInside)
        memory.addGestureRecognizer(UILongPressGestureRecognizer(target: self, action: #selector(heldMemory(_:))))
        forgetPill.titleLabel?.font = .flittry(13, .bold)
        forgetPill.titleLabel?.adjustsFontSizeToFitWidth = true
        forgetPill.titleLabel?.minimumScaleFactor = 0.7
        forgetPill.isHidden = true
        forgetPill.addAction(UIAction { [weak self] _ in
            guard let self else { return }
            UINotificationFeedbackGenerator().notificationOccurred(.success)
            self.setRemembered(false)
            self.onForgetChat?()
        }, for: .touchUpInside)
        title.adjustsFontSizeToFitWidth = true
        title.minimumScaleFactor = 0.6
        spice.isHidden = true
        spice.onPick = { [weak self] level in self?.onSpice?(level) }
        [mascot, title, spice, memory, flag, close, forgetPill].forEach { addSubview($0) }
        tip.isHidden = true
        tip.layer.cornerRadius = 14
        tip.layer.cornerCurve = .continuous
        tipLabel.font = .flittry(13, .semibold)
        tipLabel.numberOfLines = 2
        tipLabel.adjustsFontSizeToFitWidth = true
        tipLabel.minimumScaleFactor = 0.8
        tipButton.titleLabel?.font = .flittry(13, .bold)
        tipButton.addAction(UIAction { [weak self] _ in
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
            let action = self?.tipAction
            self?.hideTip()
            action?()
        }, for: .touchUpInside)
        tip.addSubview(tipLabel)
        tip.addSubview(tipButton)
        cards = (0..<3).map { _ in ReplyCard() }
        for card in cards {
            card.onTap = { [weak self, weak card] in
                guard let self, let text = card?.text, !text.isEmpty else { return }
                self.onPick?(text)
            }
            card.onLongPress = { [weak self, weak card] in
                guard let self, let text = card?.text, !text.isEmpty else { return }
                self.startReport(text)
            }
            addSubview(card)
        }
        reasons.isHidden = true
        reasons.onPick = { [weak self] reason in self?.send(reason) }
        addSubview(reasons)
        addSubview(tip)
        note.font = .flittry(16, .semibold)
        note.numberOfLines = 3
        note.textAlignment = .center
        note.adjustsFontSizeToFitWidth = true
        note.minimumScaleFactor = 0.8
        noteButton.titleLabel?.font = .flittry(16, .bold)
        noteButton.addAction(UIAction { [weak self] _ in
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
            self?.noteAction?()
        }, for: .touchUpInside)
        [note, noteButton].forEach {
            $0.isHidden = true
            addSubview($0)
        }
        applyStrings()
    }

    private func applyStrings() {
        flag.accessibilityLabel = strings.report
        memory.accessibilityLabel = strings.chatRemembered
        memory.accessibilityHint = strings.forgetThisChat
        forgetPill.setTitle(strings.forgetThisChat, for: .normal)
        reasons.setReasons(strings.reportReasons)
    }

    /// The reasons take the cards' place.
    private func startReport(_ content: String) {
        guard revealed, reporting == nil, !content.isEmpty else { return }
        UIImpactFeedbackGenerator(style: .medium).impactOccurred()
        reporting = content
        title.text = strings.reportTitle
        close.setImage(UIImage(systemName: "xmark", withConfiguration: UIImage.SymbolConfiguration(pointSize: 13, weight: .bold)), for: .normal)
        close.accessibilityLabel = strings.reportCancel
        flag.isHidden = true
        memory.isHidden = true
        hideForget()
        hideTip()
        spice.isHidden = true
        reasons.reset()
        reasons.isHidden = false
        cards.forEach { $0.isHidden = true }
        hideNote()
        UIAccessibility.post(notification: .screenChanged, argument: title)
    }

    private func send(_ reason: ReportReason) {
        guard let content = reporting else { return }
        reasons.showStatus(nil)
        onReport?(reason, content) { [weak self] ok in
            guard let self, self.reporting != nil else { return }
            self.reasons.showStatus(ok ? self.strings.reportSent : self.strings.reportFailed)
            UIAccessibility.post(notification: .announcement, argument: ok ? self.strings.reportSent : self.strings.reportFailed)
            DispatchQueue.main.asyncAfter(deadline: .now() + (ok ? 1.6 : 2.6)) { [weak self] in self?.endReport() }
        }
    }

    /// Back to the replies.
    private func endReport() {
        guard reporting != nil else { return }
        reporting = nil
        title.text = moodName
        close.setImage(UIImage(systemName: "keyboard.chevron.compact.down", withConfiguration: UIImage.SymbolConfiguration(pointSize: 15, weight: .semibold)), for: .normal)
        close.accessibilityLabel = strings.backToKeys
        reasons.isHidden = true
        cards.forEach { $0.isHidden = false }
        flag.isHidden = !revealed
        memory.isHidden = !(revealed && remembered)
        spice.isHidden = spice.level == nil
    }

    /// Chat Memory: shows 🧠 when the replies on screen followed a remembered conversation.
    func setRemembered(_ on: Bool) {
        remembered = on
        memory.isHidden = !(on && revealed && reporting == nil)
        if !on { hideForget() }
        setNeedsLayout()
    }

    /// A tip under the replies (Chat Memory's nudge): one line and a button. `plus`: the button is
    /// "Get Flittry Plus"'s purple and gold. Hidden when the replies change.
    func showTip(_ text: String, button: String, plus: Bool, action: @escaping () -> Void) {
        tipLabel.text = text
        tipIsPlus = plus
        tipButton.showPlus(plus, theme: theme, normal: .primary(theme), symbol: nil, font: .flittry(13, .bold))
        tipButton.setTitle(plus ? " " + button : button, for: .normal)
        tipAction = action
        tip.alpha = 0
        tip.isHidden = false
        setNeedsLayout()
        layoutIfNeeded()
        UIView.animate(withDuration: UIAccessibility.isReduceMotionEnabled ? 0 : 0.25) { self.tip.alpha = 1 }
        UIAccessibility.post(notification: .announcement, argument: text)
    }

    func hideTip() {
        guard !tip.isHidden else { return }
        tip.isHidden = true
        tipAction = nil
        setNeedsLayout()
    }

    /// 🧠 tapped: "Forget this chat" shows in the title's place for a few seconds (tap 🧠 again to hide it).
    private func toggleForget() {
        guard remembered else { return }
        if !forgetPill.isHidden { hideForget(); return }
        UISelectionFeedbackGenerator().selectionChanged()
        forgetPill.isHidden = false
        title.isHidden = true
        setNeedsLayout()
        forgetTimer?.invalidate()
        forgetTimer = Timer.scheduledTimer(withTimeInterval: 4, repeats: false) { [weak self] _ in self?.hideForget() }
        UIAccessibility.post(notification: .layoutChanged, argument: forgetPill)
    }

    @objc private func heldMemory(_ gesture: UILongPressGestureRecognizer) {
        guard gesture.state == .began, forgetPill.isHidden else { return }
        toggleForget()
    }

    private func hideForget() {
        forgetTimer?.invalidate()
        guard !forgetPill.isHidden else { return }
        forgetPill.isHidden = true
        title.isHidden = false
        spice.isHidden = spice.level == nil || reporting != nil
        setNeedsLayout()
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    func apply(theme: KeyboardTheme) {
        self.theme = theme
        title.textColor = theme.ink
        close.style = .function(theme)
        flag.style = .function(theme)
        memory.style = .function(theme)
        memory.tintColor = theme.accent
        forgetPill.style = .primary(theme)
        forgetPill.setTitleColor(theme.onPrimary, for: .normal)
        cards.forEach { $0.apply(theme: theme) }
        tip.backgroundColor = theme.accent.withAlphaComponent(0.14)
        tipLabel.textColor = theme.ink
        tipButton.showPlus(tipIsPlus, theme: theme, normal: .primary(theme), symbol: nil, font: .flittry(13, .bold))
        if !tipIsPlus { tipButton.setTitleColor(theme.onPrimary, for: .normal) }
        reasons.apply(theme: theme)
        spice.apply(theme: theme)
        note.textColor = theme.ink
        noteButton.showPlus(noteIsPlus, theme: theme, normal: .primary(theme), symbol: nil, font: .flittry(16, .bold))
    }

    /// Starts over: the mascot writes over shimmering cards until `reveal` or `fail` is called.
    /// `art`: the mood's picture (a custom mood's face); nil: the Flittry mascot of `mood`.
    func startWriting(mood: Mood, art: MoodArt? = nil, moodName: String, writing: @escaping (String) -> String, rtl: Bool, closeLabel: String) {
        isRTL = rtl
        self.moodName = moodName
        revealed = false
        reporting = nil
        replies = []
        writingSince = Date()
        reasons.isHidden = true
        flag.isHidden = true
        remembered = false
        memory.isHidden = true
        hideForget()
        hideTip()
        hideNote()
        cards.forEach { $0.isHidden = false }
        reasons.isRTL = rtl
        semanticContentAttribute = rtl ? .forceRightToLeft : .forceLeftToRight
        title.textAlignment = rtl ? .right : .left
        close.accessibilityLabel = closeLabel
        let picture = art ?? .flittry(mood)
        mascot.image = picture.image
        mascotScale = picture.scale
        revealTimer?.invalidate()
        dotsTimer?.invalidate()
        for card in cards { card.setLoading(rtl: rtl) }
        setNeedsLayout()
        layoutIfNeeded()

        // The mascot bobs while "writing"; the dots count up.
        mascot.layer.removeAllAnimations()
        let bob = CABasicAnimation(keyPath: "transform.translation.y")
        bob.fromValue = 2
        bob.toValue = -3
        bob.duration = 0.35
        bob.autoreverses = true
        bob.repeatCount = .infinity
        bob.timingFunction = CAMediaTimingFunction(name: .easeInEaseOut)
        if !UIAccessibility.isReduceMotionEnabled { mascot.layer.add(bob, forKey: "bob") }
        var dots = 0
        title.text = writing(moodName)
        dotsTimer = Timer.scheduledTimer(withTimeInterval: 0.3, repeats: true) { [weak self] _ in
            dots = (dots + 1) % 4
            self?.title.text = writing(moodName).trimmingCharacters(in: CharacterSet(charactersIn: "…")) + String(repeating: ".", count: dots)
        }
        UIAccessibility.post(notification: .announcement, argument: writing(moodName))
    }

    /// The replies are in: they replace the shimmering cards, one after another. `meanings`: what
    /// each one says in the user's language (replies opened from Translate), shown small under it.
    /// `instant`: replies already written for this mood (kept in memory), shown without the
    /// "writing" moment.
    func reveal(_ replies: [String], meanings: [String]? = nil, instant: Bool = false) {
        afterWriting(instant: instant) { [weak self] in
            guard let self else { return }
            self.replies = replies
            self.revealed = true
            self.flag.isHidden = false
            self.memory.isHidden = !self.remembered
            for (i, card) in self.cards.enumerated() {
                card.isHidden = false
                card.reveal(text: i < replies.count ? replies[i] : "", meaning: meanings.flatMap { i < $0.count ? $0[i] : nil }, delay: 0.07 * Double(i))
            }
            UIAccessibility.post(notification: .layoutChanged, argument: self.cards.first)
        }
    }

    /// Writing failed: a short note in the cards' place, and one button (`action`).
    /// `plus`: the button is "Get Flittry Plus", in its purple and gold.
    func fail(_ message: String, button: String, plus: Bool = false, action: @escaping () -> Void) {
        afterWriting { [weak self] in
            guard let self else { return }
            UINotificationFeedbackGenerator().notificationOccurred(.warning)
            self.cards.forEach { $0.isHidden = true }
            self.note.text = message
            self.noteIsPlus = plus
            self.noteButton.showPlus(plus, theme: self.theme, normal: .primary(self.theme), symbol: nil, font: .flittry(16, .bold))
            self.noteButton.setTitle(plus ? " " + button : button, for: .normal)
            self.noteAction = action
            self.note.isHidden = false
            self.noteButton.isHidden = false
            self.setNeedsLayout()
            UIAccessibility.post(notification: .layoutChanged, argument: self.note)
        }
    }

    /// Shows Sassy's spice chips with `level` selected, or hides them (nil: another mood, or under 18).
    func setSpice(_ level: String?, names: [String: String], title: String) {
        spice.names = names
        spice.accessibilityLabel = title
        spice.level = level
        spice.isRTL = isRTL
        spice.isHidden = level == nil || reporting != nil
        setNeedsLayout()
    }

    /// The replies shown, for "Write new replies" (so the next ones are different).
    var shownReplies: [String] { revealed ? replies : [] }

    /// Ends the "writing" moment (never shorter than `minimumWriting`), then runs `then`.
    private func afterWriting(instant: Bool = false, _ then: @escaping () -> Void) {
        revealTimer?.invalidate()
        let wait = instant ? 0 : max(0, Self.minimumWriting - Date().timeIntervalSince(writingSince))
        revealTimer = Timer.scheduledTimer(withTimeInterval: wait, repeats: false) { [weak self] _ in
            guard let self else { return }
            self.dotsTimer?.invalidate()
            self.mascot.layer.removeAnimation(forKey: "bob")
            self.title.text = self.moodName
            then()
        }
    }

    /// The note's button is "Get Flittry Plus" (purple and gold).
    private var noteIsPlus = false

    private func hideNote() {
        note.isHidden = true
        noteButton.isHidden = true
        noteAction = nil
    }

    /// Stops the animations (going back to the keys).
    func stop() {
        endReport()
        hideForget()
        revealTimer?.invalidate()
        dotsTimer?.invalidate()
        mascot.layer.removeAllAnimations()
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        let side: CGFloat = 8
        let header: CGFloat = 34
        let width = bounds.width - side * 2
        var mascotFrame = CGRect(x: side, y: 2, width: 30, height: 30)
        var closeFrame = CGRect(x: bounds.width - side - 30, y: 2, width: 30, height: 30)
        var flagFrame = CGRect(x: closeFrame.minX - 8 - 30, y: 2, width: 30, height: 30)
        // 🧠 sits before the flag when shown.
        let memoryWidth: CGFloat = memory.isHidden ? 0 : 30
        var memoryFrame = CGRect(x: flagFrame.minX - (memoryWidth > 0 ? 8 + memoryWidth : 0), y: 2, width: memoryWidth, height: 30)
        let spiceWidth = spice.level == nil ? 0 : spice.preferredWidth
        var spiceFrame = CGRect(x: memoryFrame.minX - 8 - spiceWidth, y: 2, width: spiceWidth, height: 30)
        let titleEnd = spiceWidth > 0 ? spiceFrame.minX : memoryFrame.minX
        var titleFrame = CGRect(x: mascotFrame.maxX + 8, y: 2, width: max(0, titleEnd - mascotFrame.maxX - 16), height: 30)
        // "Forget this chat" takes the title's place (and the spice's, while it shows).
        var pillFrame = CGRect(x: mascotFrame.maxX + 8, y: 2, width: max(0, memoryFrame.minX - mascotFrame.maxX - 16), height: 30)
        if isRTL {
            mascotFrame.origin.x = bounds.width - mascotFrame.maxX
            closeFrame.origin.x = bounds.width - closeFrame.maxX
            flagFrame.origin.x = bounds.width - flagFrame.maxX
            spiceFrame.origin.x = bounds.width - spiceFrame.maxX
            titleFrame.origin.x = bounds.width - titleFrame.maxX
            memoryFrame.origin.x = bounds.width - memoryFrame.maxX
            pillFrame.origin.x = bounds.width - pillFrame.maxX
        }
        spice.frame = spiceFrame
        memory.frame = memoryFrame
        forgetPill.frame = pillFrame
        if !forgetPill.isHidden { spice.isHidden = true }
        // bounds + center: it bobs while "writing"; a face is drawn bigger (MoodArt).
        mascot.bounds = CGRect(x: 0, y: 0, width: mascotFrame.width * mascotScale, height: mascotFrame.height * mascotScale)
        mascot.center = CGPoint(x: mascotFrame.midX, y: mascotFrame.midY)
        close.frame = closeFrame
        flag.frame = flagFrame
        title.frame = titleFrame
        reasons.frame = CGRect(x: side, y: header + 4, width: width, height: bounds.height - header - 6)
        let buttonH: CGFloat = 44
        let buttonW = min(width, max(160, noteButton.intrinsicContentSize.width + 48))
        noteButton.frame = CGRect(x: (bounds.width - buttonW) / 2, y: bounds.height - buttonH - 14, width: buttonW, height: buttonH)
        note.frame = CGRect(x: side + 12, y: header + 4, width: width - 24, height: noteButton.frame.minY - header - 12)
        let gap: CGFloat = 7
        // The tip takes a row under the cards while it shows.
        let tipH: CGFloat = tip.isHidden ? 0 : 40
        if !tip.isHidden {
            tip.frame = CGRect(x: side, y: bounds.height - tipH - 2, width: width, height: tipH)
            let buttonWidth = min(width * 0.4, max(72, (tipButton.titleLabel?.intrinsicContentSize.width ?? 60) + 28))
            var buttonFrame = CGRect(x: tip.bounds.width - buttonWidth - 5, y: 5, width: buttonWidth, height: tipH - 10)
            var labelFrame = CGRect(x: 12, y: 0, width: buttonFrame.minX - 20, height: tipH)
            if isRTL {
                buttonFrame.origin.x = tip.bounds.width - buttonFrame.maxX
                labelFrame.origin.x = tip.bounds.width - labelFrame.maxX
            }
            tipButton.frame = buttonFrame
            tipLabel.frame = labelFrame
            tipLabel.textAlignment = isRTL ? .right : .left
        }
        let cardH = (bounds.height - header - 6 - gap * 2 - (tipH > 0 ? tipH + gap : 0)) / 3
        for (i, card) in cards.enumerated() {
            card.frame = CGRect(x: side, y: header + 4 + CGFloat(i) * (cardH + gap), width: width, height: cardH)
        }
    }
}

/// One reply: a soft card, shimmering while Flittry writes, then the text.
private final class ReplyCard: UIControl {
    var onTap: (() -> Void)?
    var onLongPress: (() -> Void)?
    private(set) var text = ""
    private let label = UILabel()
    /// What the reply means in the user's language (from Translate), small under it.
    private let meaningLabel = UILabel()
    private let shimmer = UIView()
    /// The indigo "insert" button: the same as the return key, small.
    private let insertButton = SoftBackground()
    private let insertIcon = UIImageView()
    private let surface = SoftBackground()
    private var theme = KeyboardTheme.light
    private var rtl = false

    override init(frame: CGRect) {
        super.init(frame: frame)
        surface.cornerRadius = 16
        surface.shadowRadius = 3
        surface.shadowOffset = 2
        addSubview(surface)
        label.font = .flittry(16, .medium)
        label.numberOfLines = 2
        label.adjustsFontSizeToFitWidth = true
        label.minimumScaleFactor = 0.85
        shimmer.layer.cornerRadius = 5
        meaningLabel.font = .flittry(13, .medium)
        meaningLabel.numberOfLines = 1
        meaningLabel.adjustsFontSizeToFitWidth = true
        meaningLabel.minimumScaleFactor = 0.8
        insertIcon.image = UIImage(systemName: "arrow.up", withConfiguration: UIImage.SymbolConfiguration(pointSize: 12, weight: .bold))
        insertIcon.contentMode = .center
        insertButton.shadowRadius = 2
        insertButton.shadowOffset = 1.5
        [shimmer, label, meaningLabel, insertButton, insertIcon].forEach {
            $0.isUserInteractionEnabled = false
            addSubview($0)
        }
        isAccessibilityElement = true
        accessibilityTraits = .button
        addAction(UIAction { [weak self] _ in self?.onTap?() }, for: .touchUpInside)
        let hold = UILongPressGestureRecognizer(target: self, action: #selector(held(_:)))
        hold.minimumPressDuration = 0.5
        addGestureRecognizer(hold)
    }

    @objc private func held(_ gesture: UILongPressGestureRecognizer) {
        guard gesture.state == .began else { return }
        // The touch becomes a report, not a tap that would type the reply.
        cancelTracking(with: nil)
        isHighlighted = false
        onLongPress?()
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    override var isHighlighted: Bool {
        didSet {
            guard isHighlighted != oldValue else { return }
            surface.isPressed = isHighlighted
            springPress(isHighlighted, scale: 0.97)
        }
    }

    func apply(theme: KeyboardTheme) {
        self.theme = theme
        surface.style = .letter(theme)
        label.textColor = theme.ink
        meaningLabel.textColor = theme.ink.withAlphaComponent(0.55)
        shimmer.backgroundColor = theme.ink.withAlphaComponent(0.12)
        insertButton.style = .primary(theme)
        insertIcon.tintColor = theme.onPrimary
    }

    func setLoading(rtl: Bool) {
        self.rtl = rtl
        text = ""
        label.text = nil
        label.alpha = 0
        meaningLabel.text = nil
        meaningLabel.alpha = 0
        insertIcon.alpha = 0
        insertButton.alpha = 0
        isEnabled = false
        label.textAlignment = rtl ? .right : .left
        shimmer.alpha = 1
        shimmer.layer.removeAllAnimations()
        let pulse = CABasicAnimation(keyPath: "opacity")
        pulse.fromValue = 1
        pulse.toValue = 0.35
        pulse.duration = 0.6
        pulse.autoreverses = true
        pulse.repeatCount = .infinity
        if !UIAccessibility.isReduceMotionEnabled { shimmer.layer.add(pulse, forKey: "pulse") }
        transform = .identity
        alpha = 1
    }

    func reveal(text: String, meaning: String? = nil, delay: TimeInterval) {
        self.text = text
        label.text = text
        meaningLabel.text = meaning
        label.numberOfLines = meaning == nil ? 2 : 1
        accessibilityLabel = meaning.map { "\(text). \($0)" } ?? text
        setNeedsLayout()
        isEnabled = !text.isEmpty
        let reduce = UIAccessibility.isReduceMotionEnabled
        label.transform = reduce ? .identity : CGAffineTransform(translationX: 0, y: 6)
        UIView.animate(withDuration: reduce ? 0 : 0.22, delay: reduce ? 0 : delay, options: [.curveEaseOut]) {
            self.shimmer.alpha = 0
            self.label.alpha = 1
            self.meaningLabel.alpha = 1
            self.label.transform = .identity
            self.insertIcon.alpha = 1
            self.insertButton.alpha = 1
        } completion: { _ in
            self.shimmer.layer.removeAllAnimations()
        }
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        surface.frame = bounds
        let pad: CGFloat = 14
        let icon: CGFloat = 26
        var iconFrame = CGRect(x: bounds.width - pad - icon + 4, y: (bounds.height - icon) / 2, width: icon, height: icon)
        var textFrame = CGRect(x: pad, y: 2, width: iconFrame.minX - pad - 8, height: bounds.height - 4)
        var shimmerFrame = CGRect(x: pad, y: bounds.midY - 5, width: bounds.width * 0.55, height: 10)
        if rtl {
            iconFrame.origin.x = bounds.width - iconFrame.maxX
            textFrame.origin.x = bounds.width - textFrame.maxX
            shimmerFrame.origin.x = bounds.width - shimmerFrame.maxX
        }
        insertIcon.frame = iconFrame
        insertButton.frame = iconFrame
        if meaningLabel.text?.isEmpty == false {
            // The reply on top, its meaning under it.
            let meaningH: CGFloat = 16
            label.frame = CGRect(x: textFrame.minX, y: max(2, bounds.midY - 20), width: textFrame.width, height: 22)
            meaningLabel.frame = CGRect(x: textFrame.minX, y: label.frame.maxY, width: textFrame.width, height: meaningH)
            meaningLabel.textAlignment = label.textAlignment
        } else {
            label.frame = textFrame
        }
        shimmer.frame = shimmerFrame
    }
}

/// The report reasons, two per row, then a status line once sent (the replies and Translate).
final class ReportReasonsView: UIView {
    var onPick: ((ReportReason) -> Void)?
    var isRTL = false { didSet { setNeedsLayout() } }
    private var buttons: [(ReportReason, SoftButton)] = []
    private let status = UILabel()
    private let spinner = UIActivityIndicatorView(style: .medium)
    private var theme = KeyboardTheme.light

    /// `reasons`: the list to offer (the replies' by default; Translate has its own).
    init(reasons: [ReportReason] = ReportReason.replyReasons) {
        super.init(frame: .zero)
        buttons = reasons.map { reason in
            let button = SoftButton(cornerRadius: 14)
            button.titleLabel?.font = .flittry(15, .semibold)
            button.titleLabel?.adjustsFontSizeToFitWidth = true
            button.titleLabel?.minimumScaleFactor = 0.8
            button.addAction(UIAction { [weak self] _ in
                UIImpactFeedbackGenerator(style: .light).impactOccurred()
                self?.onPick?(reason)
            }, for: .touchUpInside)
            addSubview(button)
            return (reason, button)
        }
        status.font = .flittry(16, .semibold)
        status.textAlignment = .center
        status.numberOfLines = 3
        status.isHidden = true
        spinner.hidesWhenStopped = true
        [status, spinner].forEach { addSubview($0) }
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    func setReasons(_ labels: [ReportReason: String]) {
        for (reason, button) in buttons { button.setTitle(labels[reason], for: .normal) }
    }

    func apply(theme: KeyboardTheme) {
        self.theme = theme
        for (_, button) in buttons {
            button.style = .letter(theme)
        }
        status.textColor = theme.ink
        spinner.color = theme.ink
    }

    /// The reasons again, ready to pick.
    func reset() {
        buttons.forEach { $0.1.isHidden = false; $0.1.isEnabled = true }
        status.isHidden = true
        spinner.stopAnimating()
    }

    /// nil: sending (spinner); else the result line in place of the reasons.
    func showStatus(_ text: String?) {
        buttons.forEach { $0.1.isHidden = true }
        if let text {
            spinner.stopAnimating()
            status.text = text
            status.isHidden = false
        } else {
            status.isHidden = true
            spinner.startAnimating()
        }
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        let gap: CGFloat = 7
        let rows = CGFloat((buttons.count + 1) / 2)
        let w = (bounds.width - gap) / 2
        let h = (bounds.height - gap * (rows - 1)) / rows
        for (i, (_, button)) in buttons.enumerated() {
            let column = CGFloat(i % 2)
            let x = isRTL ? bounds.width - (column + 1) * w - column * gap : column * (w + gap)
            button.frame = CGRect(x: x, y: CGFloat(i / 2) * (h + gap), width: w, height: h)
        }
        status.frame = bounds.insetBy(dx: 12, dy: 0)
        spinner.center = CGPoint(x: bounds.midX, y: bounds.midY)
    }
}

/// Sassy's three spice levels in one small pill, a heat scale anyone reads at a glance: 🌶️ (a
/// little spice), 😈 (naughty), 🔥 (no filter). Kept gender-neutral. The picked one is filled and shows its
/// name; tapping another picks it (the replies are written again at that spice).
final class SpiceControl: UIView {
    var onPick: ((String) -> Void)?
    var names: [String: String] = [:] { didSet { update() } }
    var level: String? { didSet { update() } }
    var isRTL = false { didSet { setNeedsLayout() } }

    private static let emojis = ["teasing": "🌶️", "bold": "😈", "fire": "🔥"]
    private let track = SoftBackground()
    private let selection = SoftBackground()
    private var buttons: [(String, UIButton)] = []
    private var theme = KeyboardTheme.light
    private static let chip: CGFloat = 32
    private static let pad: CGFloat = 2

    override init(frame: CGRect) {
        super.init(frame: frame)
        track.cornerRadius = nil
        track.showsShadow = false
        selection.cornerRadius = nil
        selection.shadowRadius = 1.5
        addSubview(track)
        addSubview(selection)
        buttons = SpiceChoice.levels.map { id in
            let button = UIButton(type: .custom)
            button.titleLabel?.font = .flittry(13, .bold)
            button.titleLabel?.lineBreakMode = .byClipping
            button.addAction(UIAction { [weak self] _ in
                guard let self, self.level != id else { return }
                UISelectionFeedbackGenerator().selectionChanged()
                self.level = id
                self.onPick?(id)
            }, for: .touchUpInside)
            addSubview(button)
            return (id, button)
        }
        isAccessibilityElement = false
        update()
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    func apply(theme: KeyboardTheme) {
        self.theme = theme
        track.style = .function(theme)
        selection.style = .primary(theme)
        update()
    }

    private func title(for id: String) -> String {
        let emoji = Self.emojis[id] ?? ""
        guard id == level, let name = names[id] else { return emoji }
        return "\(emoji) \(name)"
    }

    private func width(for id: String) -> CGFloat {
        guard id == level else { return Self.chip }
        let text = title(for: id) as NSString
        return ceil(text.size(withAttributes: [.font: UIFont.flittry(13, .bold)]).width) + 20
    }

    /// The pill's width for the current pick.
    var preferredWidth: CGFloat {
        buttons.reduce(Self.pad * 2) { $0 + width(for: $1.0) }
    }

    private func update() {
        for (id, button) in buttons {
            button.setTitle(title(for: id), for: .normal)
            button.setTitleColor(id == level ? theme.onPrimary : theme.ink, for: .normal)
            button.accessibilityLabel = names[id]
            button.accessibilityTraits = id == level ? [.button, .selected] : .button
        }
        selection.isHidden = level == nil
        UIView.animate(withDuration: UIAccessibility.isReduceMotionEnabled ? 0 : 0.22, delay: 0, options: [.curveEaseOut]) {
            self.layoutIfNeeded()
        }
        setNeedsLayout()
        superview?.setNeedsLayout()
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        track.frame = bounds
        var x = Self.pad
        let ordered = isRTL ? buttons.reversed() : buttons
        for (id, button) in ordered {
            let w = width(for: id)
            button.frame = CGRect(x: x, y: Self.pad, width: w, height: bounds.height - Self.pad * 2)
            if id == level { selection.frame = button.frame }
            x += w
        }
    }
}

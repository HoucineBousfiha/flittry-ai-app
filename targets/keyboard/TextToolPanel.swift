import UIKit

/// Shorten and Expand, opened from the options grid. Takes the keys' place like Translate:
///
///   [↘︎ Shorten ]                      [⚑] [⌨︎]
///   ┌ ✦  the shorter version…              📋 ┐
///   [ ↻ Try again ]
///   [ ✓ Replace my message                    ]
///
/// The text is the message the user is typing in the app (replaced in place), or, when that field
/// is empty, the one in the paste field (typed in). The edit comes from Flittry's server
/// (`onRun`). The flag (or a long press on the text) reports it, like the replies.
final class TextToolPanel: UIView {
    /// The edited text: replace the user's message with it (or type it in).
    var onUse: ((String) -> Void)?
    var onClose: (() -> Void)?
    /// Opens the paywall in the app (`flittryaiapp://paywall`).
    var onGetPlus: (() -> Void)?
    /// A short note over the keys ("Copied").
    var onNote: ((String) -> Void)?
    /// Asks for the edit; `previous` are the versions already shown. Call `done` on the main queue.
    /// (Rewrite's mood is the keyboard's: it knows which one is on the space bar.)
    var onRun: ((KeyboardOption, [String], @escaping (Result<String, RepliesClient.Failure>) -> Void) -> Void)?
    /// A reason and the reported text; call the completion with whether it was sent.
    var onReport: ((ReportReason, String, @escaping (Bool) -> Void) -> Void)?
    /// Copying needs Full Access (an iOS rule).
    var canCopy = false

    private(set) var action = KeyboardOption.shorten
    private var strings = KeyboardStrings.en
    private var theme = KeyboardTheme.light
    private var isRTL = false
    private var replaces = true
    /// Rewrite: the mood's name ("Sassy"), shown in the title.
    private var moodName = ""
    private var result = ""
    private var shown: [String] = []
    /// Counts the edits asked for: only the latest answer is shown.
    private var request = 0
    private var reporting = false

    private let icon = UIImageView()
    private let title = UILabel()
    private let flag = SoftButton()
    private let close = SoftButton()
    private let card = SoftBackground()
    private let sparkle = UIImageView()
    private let resultLabel = UILabel()
    private let shimmer = UIView()
    private let copy = SoftButton()
    private let again = SoftButton(cornerRadius: 14)
    private let use = SoftButton(cornerRadius: 14)
    private let reasons = ReportReasonsView()

    override init(frame: CGRect) {
        super.init(frame: frame)
        icon.contentMode = .center
        title.font = .flittry(16, .bold)
        title.adjustsFontSizeToFitWidth = true
        title.minimumScaleFactor = 0.7
        close.setImage(UIImage(systemName: "keyboard.chevron.compact.down", withConfiguration: UIImage.SymbolConfiguration(pointSize: 15, weight: .semibold)), for: .normal)
        close.addAction(UIAction { [weak self] _ in
            guard let self else { return }
            if self.reporting { self.endReport() } else { self.onClose?() }
        }, for: .touchUpInside)
        flag.setImage(UIImage(systemName: "flag", withConfiguration: UIImage.SymbolConfiguration(pointSize: 14, weight: .semibold)), for: .normal)
        flag.addAction(UIAction { [weak self] _ in self?.startReport() }, for: .touchUpInside)
        sparkle.image = UIImage(systemName: "sparkles", withConfiguration: UIImage.SymbolConfiguration(pointSize: 16, weight: .semibold))
        sparkle.contentMode = .center
        card.cornerRadius = 16
        card.shadowRadius = 3
        card.shadowOffset = 2
        resultLabel.font = .flittry(17, .semibold)
        resultLabel.numberOfLines = 4
        resultLabel.adjustsFontSizeToFitWidth = true
        resultLabel.minimumScaleFactor = 0.6
        resultLabel.isUserInteractionEnabled = true
        let hold = UILongPressGestureRecognizer(target: self, action: #selector(held(_:)))
        hold.minimumPressDuration = 0.5
        resultLabel.addGestureRecognizer(hold)
        shimmer.layer.cornerRadius = 5
        copy.setImage(UIImage(systemName: "doc.on.doc", withConfiguration: UIImage.SymbolConfiguration(pointSize: 13, weight: .semibold)), for: .normal)
        copy.addAction(UIAction { [weak self] _ in self?.copyResult() }, for: .touchUpInside)
        let action = UIImage.SymbolConfiguration(pointSize: 14, weight: .semibold)
        again.setImage(UIImage(systemName: "arrow.clockwise", withConfiguration: action), for: .normal)
        use.setImage(UIImage(systemName: "checkmark", withConfiguration: action), for: .normal)
        for button in [again, use] {
            button.titleLabel?.font = .flittry(15, .semibold)
            button.titleLabel?.adjustsFontSizeToFitWidth = true
            button.titleLabel?.minimumScaleFactor = 0.75
        }
        again.addAction(UIAction { [weak self] _ in
            guard let self else { return }
            if !self.offersPlus { self.run() }
        }, for: .touchUpInside)
        use.addAction(UIAction { [weak self] _ in
            guard let self, !self.result.isEmpty else { return }
            self.onUse?(self.result)
        }, for: .touchUpInside)
        reasons.isHidden = true
        reasons.onPick = { [weak self] reason in self?.send(reason) }
        [icon, title, flag, close, card, sparkle, shimmer, resultLabel, copy, again, use, reasons].forEach { addSubview($0) }
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    func apply(theme: KeyboardTheme) {
        self.theme = theme
        icon.tintColor = theme.accent
        title.textColor = theme.ink
        close.style = .function(theme)
        flag.style = .function(theme)
        copy.style = .function(theme)
        card.style = .letter(theme)
        sparkle.tintColor = theme.accent
        resultLabel.textColor = theme.ink
        shimmer.backgroundColor = theme.ink.withAlphaComponent(0.12)
        again.style = .letter(theme)
        use.style = .primary(theme)
        plusGate.apply(theme: theme, title: strings.getPlus, rowHeight: again.bounds.height)
        reasons.apply(theme: theme)
    }

    /// Opens on `action`. `replaces`: the text is the user's message in the app (replaced in
    /// place); false: it came from the paste field (typed in).
    func show(action: KeyboardOption, replaces: Bool, moodName: String = "", strings: KeyboardStrings) {
        self.action = action
        self.moodName = moodName
        self.replaces = replaces
        self.strings = strings
        isRTL = strings.isRTL
        semanticContentAttribute = isRTL ? .forceRightToLeft : .forceLeftToRight
        title.textAlignment = isRTL ? .right : .left
        icon.image = action.art ?? action.symbol
        icon.contentMode = action.art == nil ? .center : .scaleAspectFit
        title.text = heading
        close.accessibilityLabel = strings.backToKeys
        flag.accessibilityLabel = strings.report
        copy.accessibilityLabel = strings.copy
        again.setTitle(" " + strings.tryAgain, for: .normal)
        use.setTitle(" " + (replaces ? strings.replaceMessage : strings.useText), for: .normal)
        reasons.setReasons(strings.reportReasons)
        reasons.isRTL = isRTL
        endReport()
        shown = []
        run()
        setNeedsLayout()
    }

    /// "Your message in Sassy" for Rewrite (it's about the user's own message), else the tool's name.
    private var heading: String {
        action == .rewrite ? strings.rewriteTitle(moodName) : strings.optionNames[action] ?? ""
    }

    func stop() {
        request += 1
        endReport()
        shimmer.layer.removeAllAnimations()
    }

    // MARK: Running

    private func run() {
        stop()
        setOffersPlus(false)
        if !result.isEmpty { shown.append(result) }
        result = ""
        setActions(false)
        resultLabel.alpha = 0
        shimmer.alpha = 1
        let pulse = CABasicAnimation(keyPath: "opacity")
        pulse.fromValue = 1
        pulse.toValue = 0.35
        pulse.duration = 0.6
        pulse.autoreverses = true
        pulse.repeatCount = .infinity
        if !UIAccessibility.isReduceMotionEnabled { shimmer.layer.add(pulse, forKey: "pulse") }
        let working = action == .rewrite ? strings.rewriting(moodName) : action == .shorten ? strings.shortening : strings.expanding
        resultLabel.accessibilityLabel = working
        UIAccessibility.post(notification: .announcement, argument: working)
        let id = request
        onRun?(action, shown) { [weak self] answer in
            guard let self, id == self.request else { return }
            switch answer {
            case .success(let text): self.showResult(text)
            case .failure(let failure): self.showFailure(failure)
            }
        }
    }

    private func showResult(_ text: String) {
        result = text
        resultLabel.text = text
        resultLabel.textColor = theme.ink
        resultLabel.accessibilityLabel = text
        resultLabel.textAlignment = Self.isRightToLeft(text) ? .right : .left
        setActions(true)
        let reduce = UIAccessibility.isReduceMotionEnabled
        resultLabel.transform = reduce ? .identity : CGAffineTransform(translationX: 0, y: 6)
        UIView.animate(withDuration: reduce ? 0 : 0.28, delay: 0, options: [.curveEaseOut]) {
            self.shimmer.alpha = 0
            self.resultLabel.alpha = 1
            self.resultLabel.transform = .identity
        } completion: { _ in self.shimmer.layer.removeAllAnimations() }
        UIAccessibility.post(notification: .announcement, argument: text)
    }

    /// After a Flittry Plus refusal (a Plus tool, or the free replies used up), the bottom button
    /// becomes "Get Flittry Plus" and opens the paywall in the app; any new run puts it back.
    private var offersPlus = false
    private let plusGate = PlusGate()
    private func setOffersPlus(_ on: Bool) {
        offersPlus = on
        if on, plusGate.superview == nil {
            addSubview(plusGate)
            plusGate.onTap = { [weak self] in self?.onGetPlus?() }
        }
        plusGate.apply(theme: theme, title: strings.getPlus, rowHeight: again.bounds.height)
        plusGate.isHidden = !on
        setNeedsLayout()
    }

    private func showFailure(_ failure: RepliesClient.Failure) {
        let note: String
        switch failure {
        case .needsFullAccess: note = strings.toolNeedsFullAccess
        case .needsApp: note = strings.toolNeedsApp
        case .alreadyShort: note = strings.alreadyShort
        case .adultOnly: note = strings.adultOnly
        case .blocked: note = strings.repliesBlocked
        case .needsPlus: note = strings.plusNeeded
        case .quotaReached: note = strings.quotaReached
        case .fairUse: note = strings.fairUseReached
        case .paused: note = strings.aiPaused
        case .updateRequired: note = strings.updateRequired
        default: note = strings.toolFailed
        }
        UINotificationFeedbackGenerator().notificationOccurred(.warning)
        resultLabel.text = note
        resultLabel.accessibilityLabel = note
        resultLabel.textColor = theme.ink.withAlphaComponent(0.6)
        resultLabel.textAlignment = isRTL ? .right : .left
        // Already short, Sassy under 18, or a Plus limit: trying again won't help. A Plus tool or the
        // free replies used up: the button opens the paywall instead.
        setOffersPlus(failure == .needsPlus || failure == .quotaReached)
        again.isEnabled = !offersPlus && ![.alreadyShort, .adultOnly, .fairUse, .updateRequired].contains(failure)
        again.alpha = again.isEnabled ? 1 : 0.5
        UIView.animate(withDuration: UIAccessibility.isReduceMotionEnabled ? 0 : 0.2) {
            self.shimmer.alpha = 0
            self.resultLabel.alpha = 1
        } completion: { _ in self.shimmer.layer.removeAllAnimations() }
        UIAccessibility.post(notification: .announcement, argument: note)
    }

    /// Copy, Use and the flag only with a result; Try again while nothing is loading.
    private func setActions(_ on: Bool) {
        [use, copy, flag].forEach { $0.isEnabled = on; $0.alpha = on ? 1 : 0.5 }
        again.isEnabled = on
        again.alpha = on ? 1 : 0.5
    }

    /// The text's own direction (an Arabic edit in an English keyboard reads right to left).
    private static func isRightToLeft(_ text: String) -> Bool {
        guard let first = text.unicodeScalars.first(where: { $0.properties.isAlphabetic }) else { return false }
        return (0x0590...0x08FF).contains(first.value)
    }

    private func copyResult() {
        guard !result.isEmpty else { return }
        guard canCopy else { onNote?(strings.copyNeedsAccess); return }
        UIPasteboard.general.string = result
        UINotificationFeedbackGenerator().notificationOccurred(.success)
        onNote?(strings.copied)
    }

    // MARK: Report

    @objc private func held(_ gesture: UILongPressGestureRecognizer) {
        if gesture.state == .began { startReport() }
    }

    private func startReport() {
        guard !result.isEmpty, !reporting else { return }
        UIImpactFeedbackGenerator(style: .medium).impactOccurred()
        reporting = true
        reasons.reset()
        setReportVisible(true)
        title.text = strings.reportTitle
        close.setImage(UIImage(systemName: "xmark", withConfiguration: UIImage.SymbolConfiguration(pointSize: 13, weight: .bold)), for: .normal)
        close.accessibilityLabel = strings.reportCancel
    }

    private func send(_ reason: ReportReason) {
        guard reporting else { return }
        reasons.showStatus(nil)
        onReport?(reason, result) { [weak self] ok in
            guard let self, self.reporting else { return }
            self.reasons.showStatus(ok ? self.strings.reportSent : self.strings.reportFailed)
            DispatchQueue.main.asyncAfter(deadline: .now() + (ok ? 1.6 : 2.6)) { [weak self] in self?.endReport() }
        }
    }

    private func endReport() {
        guard reporting else { return }
        reporting = false
        setReportVisible(false)
        title.text = heading
        close.setImage(UIImage(systemName: "keyboard.chevron.compact.down", withConfiguration: UIImage.SymbolConfiguration(pointSize: 15, weight: .semibold)), for: .normal)
        close.accessibilityLabel = strings.backToKeys
    }

    private func setReportVisible(_ on: Bool) {
        [icon, flag, card, sparkle, resultLabel, copy, again, use].forEach { $0.isHidden = on }
        shimmer.isHidden = on || !result.isEmpty
        reasons.isHidden = !on
    }

    // MARK: Layout

    override func layoutSubviews() {
        super.layoutSubviews()
        let side: CGFloat = 8
        let gap: CGFloat = 8
        let width = bounds.width - side * 2
        let header: CGFloat = 34
        let round: CGFloat = 30
        var iconFrame = CGRect(x: side, y: 2, width: 30, height: round)
        var closeFrame = CGRect(x: bounds.width - side - round, y: 2, width: round, height: round)
        var flagFrame = CGRect(x: closeFrame.minX - gap - round, y: 2, width: round, height: round)
        var titleFrame = CGRect(x: iconFrame.maxX + 6, y: 2, width: flagFrame.minX - iconFrame.maxX - 14, height: round)
        let rest = bounds.height - header - 12
        let row = min(44, (rest - gap * 2) * 0.27)
        let cardFrame = CGRect(x: side, y: header + 6, width: width, height: rest - row * 2 - gap * 2)
        let againFrame = CGRect(x: side, y: cardFrame.maxY + gap, width: width, height: row)
        let useFrame = CGRect(x: side, y: againFrame.maxY + gap, width: width, height: row)
        var sparkleFrame = CGRect(x: cardFrame.minX + 12, y: cardFrame.minY, width: 24, height: cardFrame.height)
        var copyFrame = CGRect(x: cardFrame.maxX - 10 - 32, y: cardFrame.midY - 16, width: 32, height: 32)
        var resultFrame = CGRect(x: sparkleFrame.maxX + 8, y: cardFrame.minY + 4, width: copyFrame.minX - 8 - (sparkleFrame.maxX + 8), height: cardFrame.height - 8)
        var shimmerFrame = CGRect(x: resultFrame.minX, y: cardFrame.midY - 5, width: resultFrame.width * 0.6, height: 10)
        if isRTL {
            let w = bounds.width
            func mirror(_ r: inout CGRect) { r.origin.x = w - r.maxX }
            mirror(&iconFrame); mirror(&closeFrame); mirror(&flagFrame); mirror(&titleFrame)
            mirror(&sparkleFrame); mirror(&copyFrame); mirror(&resultFrame); mirror(&shimmerFrame)
        }
        icon.frame = iconFrame
        title.frame = titleFrame
        flag.frame = flagFrame
        close.frame = closeFrame
        card.frame = cardFrame
        sparkle.frame = sparkleFrame
        resultLabel.frame = resultFrame
        shimmer.frame = shimmerFrame
        copy.frame = copyFrame
        again.frame = againFrame
        use.frame = useFrame
        // Over both button rows, a little wider so their edges blur too.
        plusGate.frame = againFrame.union(useFrame).insetBy(dx: -2, dy: -2)
        reasons.frame = CGRect(x: side, y: header + 6, width: width, height: bounds.height - header - 12)
    }
}

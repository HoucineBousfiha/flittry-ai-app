import AVFoundation
import NaturalLanguage
import UIKit

/// Translate, opened from the options grid: what the message the user received (pasted in the
/// field above) says, in their own language. Takes the keys' place like the replies:
///
///   [ FR Français ▾ ]  →  [ EN English ▾ ]   [⌨︎]
///   ┌ ✦  so… what are we? 👀           📋 ┐
///   [ 🔊 Listen ]  [ ↻ Translate again ]
///   [ ✦ Reply to this message            ]
///
/// The message's language is detected on the iPhone (the "from" pill; both pills can be changed
/// if it's wrong). Reply opens Flittry's replies to that message. With nothing pasted, the card
/// asks for a message. The translation comes from Flittry's server (`onTranslate`), literal, with
/// the message's language as the server read it (it corrects the "from" pill unless the user
/// picked it). Listen (iOS's voice) and Copy work on the result.
final class TranslatePanel: UIView {
    /// Opens Flittry's replies to the message.
    var onReply: (() -> Void)?
    var onClose: (() -> Void)?
    /// Opens the paywall in the app (`flittryaiapp://paywall`).
    var onGetPlus: (() -> Void)?
    /// A short note to show ("Copied").
    var onNote: ((String) -> Void)?
    /// A reason and the reported translation; call the completion with whether it was sent.
    var onReport: ((ReportReason, String, @escaping (Bool) -> Void) -> Void)?
    /// "Something else": say more in the app's report sheet (with the translation).
    var onReportMore: ((String) -> Void)?
    /// Copying needs Full Access (an iOS rule).
    var canCopy = false
    /// Asks for the translation: the text, its language if the user picked it (else nil: the
    /// server finds it), and the target. Call `done` on the main queue.
    var onTranslate: ((String, String?, String, @escaping (Result<RepliesClient.Translation, RepliesClient.Failure>) -> Void) -> Void)?

    /// Every writing language Flittry lists (`LANGUAGES` in src/components/onboarding/languages.ts).
    static let languages = ["en", "ar", "zh-Hans", "nl", "fr", "de", "hi", "id", "it", "ja", "ko", "pl", "pt-BR", "pt-PT", "ru", "es", "sv", "th", "tr", "uk", "ur", "vi"]

    /// The user's writing languages (and the app's), listed first in the picker.
    private var preferred: [String] = []
    /// The picker's order: the user's languages first, then the others in Flittry's order.
    private var ordered: [String] {
        let first = preferred.filter { Self.languages.contains($0) }.reduce(into: [String]()) { if !$0.contains($1) { $0.append($1) } }
        return first + Self.languages.filter { !first.contains($0) }
    }

    private var strings = KeyboardStrings.en
    /// The pasted message; nil: nothing to translate yet.
    private var source: String?
    private var from = "en"
    private var to = "fr"
    private var result = ""
    /// The user picked the message's language in the "from" pill: the server keeps it.
    private var fromPicked = false
    /// Counts the translations asked for: only the latest answer is shown.
    private var request = 0
    private var theme = KeyboardTheme.light
    private var isRTL = false
    /// Which side the language list is choosing, while it shows.
    private var picking: Side?
    /// Which pill the language list (or its search) is choosing for.
    enum Side { case from, to }
    /// The 🔍 in the language list: search with the keys (the keyboard runs it, `KeyboardView`).
    var onSearch: ((Side) -> Void)?
    private let searchButton = SoftButton(cornerRadius: 12)

    private let fromButton = LanguagePill()
    private let toButton = LanguagePill()
    /// "From → to": a sign, not a button (swapping would translate the translation back).
    private let direction = UIImageView()
    private let close = SoftButton()
    /// Report the translation (as on the replies): the reasons take the card's place.
    private let flag = SoftButton()
    private let reasons = ReportReasonsView(reasons: ReportReason.translationReasons)
    private let reportTitle = UILabel()
    private var reporting = false
    private let card = SoftBackground()
    private let sparkle = UIImageView()
    private let resultLabel = UILabel()
    private let shimmer = UIView()
    private let reply = SoftButton(cornerRadius: 14)
    /// Round, in the card next to the translation.
    private let copy = SoftButton()
    private let copySpinner = UIActivityIndicatorView(style: .medium)
    private var copying = false
    /// Bumped on each copy and on reset, so a late step of an old copy does nothing.
    private var copyRun = 0
    private let listen = SoftButton(cornerRadius: 14)
    private let again = SoftButton(cornerRadius: 14)
    private let pickerTitle = UILabel()
    /// The languages, 3 per row, scrolling (22 of them) in the result card's place.
    private let pickerScroll = UIScrollView()
    private var choices: [SoftButton] = []
    private let speech = AVSpeechSynthesizer()
    private var revealTimer: Timer?

    override init(frame: CGRect) {
        super.init(frame: frame)
        let small = UIImage.SymbolConfiguration(pointSize: 13, weight: .bold)
        direction.image = UIImage(systemName: "arrow.right", withConfiguration: small)
        direction.contentMode = .center
        close.setImage(UIImage(systemName: "keyboard.chevron.compact.down", withConfiguration: UIImage.SymbolConfiguration(pointSize: 15, weight: .semibold)), for: .normal)
        sparkle.image = UIImage(systemName: "sparkles", withConfiguration: UIImage.SymbolConfiguration(pointSize: 16, weight: .semibold))
        sparkle.contentMode = .center
        card.cornerRadius = 16
        card.shadowRadius = 3
        card.shadowOffset = 2
        resultLabel.font = .flittry(19, .semibold)
        resultLabel.numberOfLines = 2
        resultLabel.adjustsFontSizeToFitWidth = true
        resultLabel.minimumScaleFactor = 0.7
        shimmer.layer.cornerRadius = 5
        pickerTitle.font = .flittry(13, .bold)
        pickerTitle.isHidden = true
        let action = UIImage.SymbolConfiguration(pointSize: 14, weight: .semibold)
        for (button, symbol) in [(reply, "sparkles"), (listen, "speaker.wave.2"), (again, "arrow.clockwise")] {
            button.setImage(UIImage(systemName: symbol, withConfiguration: action), for: .normal)
            button.titleLabel?.font = .flittry(15, .semibold)
            button.titleLabel?.adjustsFontSizeToFitWidth = true
            button.titleLabel?.minimumScaleFactor = 0.75
        }
        choices = Self.languages.map { _ in SoftButton(cornerRadius: 14) }
        choices.forEach {
            $0.titleLabel?.font = .flittry(15, .semibold)
            $0.titleLabel?.adjustsFontSizeToFitWidth = true
            $0.titleLabel?.minimumScaleFactor = 0.7
            $0.isHidden = true
        }
        pickerScroll.showsVerticalScrollIndicator = false
        pickerScroll.alwaysBounceVertical = true
        pickerScroll.clipsToBounds = true
        pickerScroll.isHidden = true

        fromButton.addAction(UIAction { [weak self] _ in self?.togglePicker(.from) }, for: .touchUpInside)
        toButton.addAction(UIAction { [weak self] _ in self?.togglePicker(.to) }, for: .touchUpInside)
        close.addAction(UIAction { [weak self] _ in
            guard let self else { return }
            if self.reporting { self.endReport() } else { self.onClose?() }
        }, for: .touchUpInside)
        flag.setImage(UIImage(systemName: "flag", withConfiguration: UIImage.SymbolConfiguration(pointSize: 14, weight: .semibold)), for: .normal)
        flag.addAction(UIAction { [weak self] _ in self?.startReport() }, for: .touchUpInside)
        reportTitle.font = .flittry(16, .bold)
        reportTitle.isHidden = true
        reasons.isHidden = true
        reasons.onPick = { [weak self] reason in self?.send(reason) }
        // Holding the translation reports it too, as a reply.
        resultLabel.isUserInteractionEnabled = true
        let hold = UILongPressGestureRecognizer(target: self, action: #selector(heldResult(_:)))
        hold.minimumPressDuration = 0.5
        resultLabel.addGestureRecognizer(hold)
        listen.addAction(UIAction { [weak self] _ in self?.speakResult() }, for: .touchUpInside)
        speech.delegate = self
        reply.addAction(UIAction { [weak self] _ in self?.onReply?() }, for: .touchUpInside)
        copy.addAction(UIAction { [weak self] _ in self?.copyResult() }, for: .touchUpInside)
        again.addAction(UIAction { [weak self] _ in
            guard let self else { return }
            if !self.offersPlus { self.translate() }
        }, for: .touchUpInside)
        for (i, choice) in choices.enumerated() {
            choice.addAction(UIAction { [weak self] _ in self?.pick(Self.languages[i]) }, for: .touchUpInside)
        }
        copy.setImage(UIImage(systemName: "doc.on.doc", withConfiguration: UIImage.SymbolConfiguration(pointSize: 13, weight: .semibold)), for: .normal)
        copySpinner.hidesWhenStopped = true
        copySpinner.isUserInteractionEnabled = false
        copySpinner.transform = CGAffineTransform(scaleX: 0.75, y: 0.75)
        copy.addSubview(copySpinner)
        [fromButton, direction, toButton, flag, close, card, sparkle, shimmer, resultLabel, reply, copy, listen, again, pickerTitle, reportTitle, reasons].forEach { addSubview($0) }
        searchButton.setImage(UIImage(systemName: "magnifyingglass", withConfiguration: UIImage.SymbolConfiguration(pointSize: 12, weight: .bold)), for: .normal)
        searchButton.titleLabel?.font = .flittry(13, .bold)
        searchButton.isHidden = true
        searchButton.addAction(UIAction { [weak self] _ in
            guard let self, let side = self.picking else { return }
            UIImpactFeedbackGenerator(style: .light).impactOccurred(intensity: 0.5)
            self.onSearch?(side)
        }, for: .touchUpInside)
        addSubview(searchButton)
        addSubview(pickerScroll)
        choices.forEach { pickerScroll.addSubview($0) }
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    func apply(theme: KeyboardTheme) {
        self.theme = theme
        fromButton.apply(theme: theme)
        toButton.apply(theme: theme)
        close.style = .function(theme)
        flag.style = .function(theme)
        reportTitle.textColor = theme.ink
        reasons.apply(theme: theme)
        direction.tintColor = theme.ink.withAlphaComponent(0.45)
        card.style = .letter(theme)
        sparkle.tintColor = theme.accent
        resultLabel.textColor = source == nil ? theme.ink.withAlphaComponent(0.55) : theme.ink
        shimmer.backgroundColor = theme.ink.withAlphaComponent(0.12)
        reply.style = .primary(theme)
        [listen, again].forEach { $0.style = .letter(theme) }
        plusGate.apply(theme: theme, title: strings.getPlus, rowHeight: again.bounds.height)
        if !copying { copy.style = .function(theme) }
        pickerTitle.textColor = theme.ink.withAlphaComponent(0.6)
        searchButton.style = .letter(theme)
        searchButton.tintColor = theme.accent
        searchButton.setTitleColor(theme.accent, for: .normal)
        updateChoices()
    }

    /// The two languages shown (for a report).
    var languagePair: (String, String) { (from, to) }

    /// Opens on the pasted message (nil: asks for one), from its detected language to `to`.
    func show(text: String?, from: String, to: String, preferred: [String] = [], strings: KeyboardStrings) {
        self.strings = strings
        self.preferred = preferred
        isRTL = strings.isRTL
        semanticContentAttribute = isRTL ? .forceRightToLeft : .forceLeftToRight
        source = text
        self.from = from
        self.to = to
        fromPicked = false
        close.accessibilityLabel = strings.backToKeys
        flag.accessibilityLabel = strings.report
        reasons.setReasons(strings.reportReasons)
        reasons.isRTL = isRTL
        reportTitle.text = strings.translateReportTitle
        reportTitle.adjustsFontSizeToFitWidth = true
        reportTitle.minimumScaleFactor = 0.7
        reportTitle.textAlignment = isRTL ? .right : .left
        endReport()
        reply.setTitle(" " + strings.reply, for: .normal)
        reply.accessibilityHint = strings.replyHint
        copy.accessibilityLabel = strings.copy
        listen.setTitle(" " + strings.listen, for: .normal)
        again.setTitle(" " + strings.translateAgain, for: .normal)
        closePicker()
        updateLanguages()
        translate()
        setNeedsLayout()
    }

    /// The message's language, read on the iPhone (Apple's Natural Language; no network): any
    /// language, not only the three Translate offers (a Spanish message shows "Español").
    /// Arabizi (Arabic in Latin letters, "kifach dayr? labas?") counts as Arabic. nil when it
    /// can't tell (only emojis).
    static func detectLanguage(of text: String, likely: [String] = []) -> String? {
        if looksLikeArabizi(text) { return "ar" }
        // A real sentence the recognizer is sure about: trust it, whatever the language.
        let plain = NLLanguageRecognizer()
        plain.processString(text)
        let words = text.split { !$0.isLetter }.count
        if words >= 3, let top = plain.languageHypotheses(withMaximum: 1).first, top.value >= 0.75 {
            return top.key.rawValue
        }
        // Short or unclear ("ok", "salut"): easy to misread, so lean towards Flittry's languages
        // and the user's own.
        let leaning = NLLanguageRecognizer()
        var hints: [NLLanguage: Double] = [:]
        for code in languages + likely { hints[NLLanguage(rawValue: code)] = 0.3 }
        leaning.languageHints = hints
        leaning.processString(text)
        guard let language = leaning.dominantLanguage, language != .undetermined else { return nil }
        return language.rawValue
    }

    /// Arabizi: digits standing for Arabic letters inside words (3 = ع, 7 = ح, 9 = ق, 5 = خ, 2 = ء)
    /// or common Darija / Levantine / Egyptian words written in Latin letters.
    static func looksLikeArabizi(_ text: String) -> Bool {
        let lower = text.lowercased()
        let words = lower.split { !$0.isLetter && !$0.isNumber }.map(String.init)
        guard !words.isEmpty, lower.unicodeScalars.contains(where: { $0.properties.isAlphabetic && $0.value < 0x250 }) else { return false }
        let digitWord = words.contains { word in
            word.contains(where: \.isLetter) && word.contains(where: { "23579".contains($0) })
        }
        if digitWord { return true }
        let common: Set<String> = [
            "kifach", "kifash", "kidayr", "dayr", "dayra", "labas", "wach", "wesh", "chno", "chnou", "achno", "bghit",
            "dyal", "dial", "mzyan", "mezyan", "safi", "wakha", "wa9ila", "bzaf", "bezaf", "daba", "hna", "fin",
            "3lach", "3la", "kayn", "makayn", "walo", "chi", "khoya", "khti", "habibi", "habibti", "hbibi",
            "inchallah", "inshallah", "wallah", "wallahi", "yalla", "yallah", "mashallah", "hamdoulah", "hamdullah",
            "kifak", "kifik", "shu", "shou", "ana", "enta", "enti", "inta", "inti", "ezayak", "ezayek", "keda", "awi",
        ]
        let hits = words.filter { common.contains($0) }.count
        return hits >= 2 || (hits == 1 && words.count <= 3)
    }

    func stop() {
        request += 1
        endReport()
        if copying {
            copyRun += 1
            copying = false
            copy.transform = .identity
            resetCopyButton()
        }
        revealTimer?.invalidate()
        shimmer.layer.removeAllAnimations()
        if speech.isSpeaking { speech.stopSpeaking(at: .immediate) }
    }

    // MARK: Actions

    private func translate() {
        stop()
        setOffersPlus(false)
        result = ""
        guard source != nil else {
            // Nothing pasted yet: the card says what to do; nothing to act on.
            shimmer.alpha = 0
            resultLabel.text = strings.translatePasteHint
            resultLabel.accessibilityLabel = strings.translatePasteHint
            resultLabel.textAlignment = isRTL ? .right : .left
            resultLabel.textColor = theme.ink.withAlphaComponent(0.55)
            resultLabel.alpha = 1
            setActionsEnabled(false)
            again.isEnabled = false
            again.alpha = 0.5
            return
        }
        resultLabel.textColor = theme.ink
        again.isEnabled = true
        again.alpha = 1
        resultLabel.alpha = 0
        setActionsEnabled(false)
        shimmer.alpha = 1
        let pulse = CABasicAnimation(keyPath: "opacity")
        pulse.fromValue = 1
        pulse.toValue = 0.35
        pulse.duration = 0.6
        pulse.autoreverses = true
        pulse.repeatCount = .infinity
        if !UIAccessibility.isReduceMotionEnabled { shimmer.layer.add(pulse, forKey: "pulse") }
        resultLabel.accessibilityLabel = strings.translating
        guard let text = source else { return }
        let id = request
        onTranslate?(text, fromPicked ? from : nil, to) { [weak self] answer in
            guard let self, id == self.request else { return }
            switch answer {
            case .success(let translation):
                // The server read the message's language: show it (unless the user picked it). If
                // it's the target itself, translate into another language instead.
                if !self.fromPicked, let detected = translation.from, detected != self.from {
                    self.from = detected
                    self.updateLanguages()
                    if detected == self.to {
                        self.to = Self.languages.first { $0 != detected && $0 == self.strings.code } ?? Self.languages.first { $0 != detected } ?? "en"
                        self.updateLanguages()
                        self.translate()
                        return
                    }
                }
                self.showResult(translation.text)
            case .failure(let failure):
                self.showFailure(failure)
            }
        }
    }

    /// The translation replaces the shimmer.
    private func showResult(_ text: String) {
        result = text
        resultLabel.text = text
        resultLabel.textColor = theme.ink
        resultLabel.accessibilityLabel = text
        resultLabel.textAlignment = KeyboardStrings.forCode(to).isRTL ? .right : .left
        setActionsEnabled(true)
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
        // Under the gate nothing can be pressed (Translate again would only be refused again).
        again.isEnabled = !on
        again.alpha = on ? 0.5 : 1
        setNeedsLayout()
    }

    /// What went wrong, in the card; "Translate again" stays on ("Get Flittry Plus" after a Plus refusal).
    private func showFailure(_ failure: RepliesClient.Failure) {
        let note: String
        switch failure {
        case .needsFullAccess: note = strings.translateNeedsFullAccess
        case .needsApp: note = strings.translateNeedsApp
        case .needsPlus: note = strings.plusNeeded
        case .fairUse: note = strings.fairUseReached
        default: note = strings.translateFailed
        }
        // Translate is a Plus feature: the button opens the paywall instead of translating again.
        setOffersPlus(failure == .needsPlus || failure == .quotaReached)
        UINotificationFeedbackGenerator().notificationOccurred(.warning)
        resultLabel.text = note
        resultLabel.accessibilityLabel = note
        resultLabel.textColor = theme.ink.withAlphaComponent(0.6)
        resultLabel.textAlignment = isRTL ? .right : .left
        UIView.animate(withDuration: UIAccessibility.isReduceMotionEnabled ? 0 : 0.2) {
            self.shimmer.alpha = 0
            self.resultLabel.alpha = 1
        } completion: { _ in self.shimmer.layer.removeAllAnimations() }
        UIAccessibility.post(notification: .announcement, argument: note)
    }

    private func setActionsEnabled(_ on: Bool) {
        [reply, copy, listen, flag].forEach { $0.isEnabled = on; $0.alpha = on ? 1 : 0.5 }
    }

    // MARK: Report

    @objc private func heldResult(_ gesture: UILongPressGestureRecognizer) {
        guard gesture.state == .began else { return }
        startReport()
    }

    /// The reasons in place of the translation and its buttons; ✕ goes back.
    private func startReport() {
        guard !result.isEmpty, !reporting else { return }
        UIImpactFeedbackGenerator(style: .medium).impactOccurred()
        closePicker()
        reporting = true
        reasons.reset()
        setReportVisible(true)
        close.setImage(UIImage(systemName: "xmark", withConfiguration: UIImage.SymbolConfiguration(pointSize: 13, weight: .bold)), for: .normal)
        close.accessibilityLabel = strings.reportCancel
        UIAccessibility.post(notification: .screenChanged, argument: reportTitle)
    }

    private func send(_ reason: ReportReason) {
        guard reporting else { return }
        // Something else: the app's report sheet, where there's room to explain (and a screenshot).
        if reason == .other {
            let text = result
            endReport()
            onReportMore?(text)
            return
        }
        reasons.showStatus(nil)
        onReport?(reason, result) { [weak self] ok in
            guard let self, self.reporting else { return }
            self.reasons.showStatus(ok ? self.strings.reportSent : self.strings.reportFailed)
            UIAccessibility.post(notification: .announcement, argument: ok ? self.strings.reportSent : self.strings.reportFailed)
            DispatchQueue.main.asyncAfter(deadline: .now() + (ok ? 1.6 : 2.6)) { [weak self] in self?.endReport() }
        }
    }

    private func endReport() {
        guard reporting else { return }
        reporting = false
        setReportVisible(false)
        close.setImage(UIImage(systemName: "keyboard.chevron.compact.down", withConfiguration: UIImage.SymbolConfiguration(pointSize: 15, weight: .semibold)), for: .normal)
        close.accessibilityLabel = strings.backToKeys
    }

    private func setReportVisible(_ on: Bool) {
        [fromButton, direction, toButton, flag, card, sparkle, resultLabel, copy, listen, again, reply].forEach { $0.isHidden = on }
        shimmer.isHidden = on || !result.isEmpty
        reportTitle.isHidden = !on
        reasons.isHidden = !on
    }

    /// Copy, with feedback on the button itself: a short spinner, then a green ✓ that pops,
    /// then back to the copy icon.
    private func copyResult() {
        guard !result.isEmpty, !copying else { return }
        guard canCopy else { onNote?(strings.copyNeedsAccess); return }
        copying = true
        copyRun += 1
        let run = copyRun
        UIImpactFeedbackGenerator(style: .light).impactOccurred(intensity: 0.5)
        UIPasteboard.general.string = result
        let reduce = UIAccessibility.isReduceMotionEnabled
        // 1. Loading.
        copy.setImage(nil, for: .normal)
        copySpinner.color = theme.ink
        copySpinner.startAnimating()
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.45) { [weak self] in
            guard let self, self.copyRun == run else { return }
            // 2. Done: green, ✓, a small pop and the success tap.
            self.copySpinner.stopAnimating()
            self.copy.style = .success(self.theme)
            self.copy.setImage(UIImage(systemName: "checkmark", withConfiguration: UIImage.SymbolConfiguration(pointSize: 13, weight: .heavy)), for: .normal)
            UINotificationFeedbackGenerator().notificationOccurred(.success)
            // The "Copied" note over the keys too (it also tells VoiceOver).
            self.onNote?(self.strings.copied)
            if !reduce {
                self.copy.transform = CGAffineTransform(scaleX: 0.7, y: 0.7)
                UIView.animate(withDuration: 0.45, delay: 0, usingSpringWithDamping: 0.45, initialSpringVelocity: 0, options: [.allowUserInteraction]) {
                    self.copy.transform = .identity
                }
            }
            // 3. Back to Copy.
            DispatchQueue.main.asyncAfter(deadline: .now() + 1.4) { [weak self] in
                guard let self, self.copyRun == run else { return }
                UIView.transition(with: self.copy, duration: reduce ? 0 : 0.25, options: [.transitionCrossDissolve, .allowUserInteraction]) {
                    self.resetCopyButton()
                }
                self.copying = false
            }
        }
    }

    private func resetCopyButton() {
        copySpinner.stopAnimating()
        copy.style = .function(theme)
        copy.setImage(UIImage(systemName: "doc.on.doc", withConfiguration: UIImage.SymbolConfiguration(pointSize: 13, weight: .semibold)), for: .normal)
    }

    /// Reads the translation aloud with iOS's voice (no network), or stops it. It plays even with
    /// the mute switch on, and lowers other audio meanwhile.
    private func speakResult() {
        guard !result.isEmpty else { return }
        UIImpactFeedbackGenerator(style: .light).impactOccurred(intensity: 0.5)
        if speech.isSpeaking { speech.stopSpeaking(at: .immediate); return }
        let session = AVAudioSession.sharedInstance()
        try? session.setCategory(.playback, mode: .spokenAudio, options: [.duckOthers])
        try? session.setActive(true)
        let utterance = AVSpeechUtterance(string: result)
        utterance.voice = Self.bestVoice(for: to)
        speech.speak(utterance)
        setListening(true)
    }

    /// The best voice installed for the language: premium, then enhanced, then the default one.
    private static func bestVoice(for code: String) -> AVSpeechSynthesisVoice? {
        let region = ["en": "en-US", "fr": "fr-FR", "ar": "ar-SA"][code] ?? code
        let voices = AVSpeechSynthesisVoice.speechVoices().filter { $0.language.hasPrefix(code) }
        func rank(_ v: AVSpeechSynthesisVoice) -> Int {
            let quality: Int
            if #available(iOS 16.0, *), v.quality == .premium { quality = 2 } else { quality = v.quality == .enhanced ? 1 : 0 }
            return quality * 2 + (v.language == region ? 1 : 0)
        }
        return voices.max { rank($0) < rank($1) } ?? AVSpeechSynthesisVoice(language: region)
    }

    /// Listen ↔ Stop on the button while the voice reads.
    private func setListening(_ on: Bool) {
        let symbol = on ? "stop.fill" : "speaker.wave.2"
        listen.setImage(UIImage(systemName: symbol, withConfiguration: UIImage.SymbolConfiguration(pointSize: 14, weight: .semibold)), for: .normal)
        listen.setTitle(" " + (on ? strings.stopListening : strings.listen), for: .normal)
        if !on { try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation) }
    }

    // MARK: Language list

    private func togglePicker(_ side: Side) {
        UIImpactFeedbackGenerator(style: .light).impactOccurred(intensity: 0.4)
        if picking == side { closePicker(); return }
        picking = side
        pickerTitle.text = side == .from ? strings.translateFrom : strings.translateTo
        searchButton.setTitle(" " + strings.searchLanguage, for: .normal)
        searchButton.accessibilityLabel = strings.searchLanguage
        updateChoices()
        updateLanguages()
        setPickerVisible(true)
    }

    /// A language chosen in the search (the keys typed it): as if picked in the list for `side`.
    func pickFromSearch(_ code: String, side: Side) {
        picking = side
        pick(code)
    }

    /// The languages in the list's order (the user's first), for the search's results.
    var orderedLanguages: [String] { ordered }

    /// The search: a language matches by its own name, its name in the app language, or its code;
    /// case and accents ignored ("espanol" finds Español).
    static func matches(_ code: String, query: String, appLanguage: String) -> Bool {
        let fold = { (text: String) in text.folding(options: [.caseInsensitive, .diacriticInsensitive], locale: nil) }
        let q = fold(query.trimmingCharacters(in: .whitespaces))
        guard !q.isEmpty else { return true }
        let names = [
            Locale(identifier: code).localizedString(forLanguageCode: code),
            Locale(identifier: appLanguage).localizedString(forLanguageCode: code),
            Locale(identifier: "en").localizedString(forLanguageCode: code),
            code,
        ].compactMap { $0 }
        return names.contains { fold($0).contains(q) }
    }

    /// A language by its own name ("Español", "日本語"), for the search's chips.
    func displayName(_ code: String) -> String { name(of: code) }

    private func pick(_ code: String) {
        guard let side = picking else { return }
        UIImpactFeedbackGenerator(style: .light).impactOccurred(intensity: 0.5)
        switch side {
        case .from:
            if code == to { to = from }
            from = code
            fromPicked = true
        case .to:
            if code == from {
                from = to
                fromPicked = true
            }
            to = code
        }
        closePicker()
        updateLanguages()
        translate()
    }

    private func closePicker() {
        guard picking != nil else { return }
        picking = nil
        updateLanguages()
        setPickerVisible(false)
    }

    /// The language list takes the result card's place; the chips spring in one after another.
    private func setPickerVisible(_ on: Bool) {
        let reduce = UIAccessibility.isReduceMotionEnabled
        let content: [UIView] = [card, sparkle, shimmer, resultLabel, reply, copy, listen, again]
        pickerTitle.isHidden = false
        searchButton.isHidden = false
        pickerScroll.isHidden = false
        if on { pickerScroll.contentOffset = .zero }
        choices.forEach { $0.isHidden = false }
        if on {
            pickerTitle.alpha = 0
            choices.forEach { $0.alpha = 0; $0.transform = reduce ? .identity : CGAffineTransform(translationX: 0, y: 10).scaledBy(x: 0.9, y: 0.9) }
        }
        UIView.animate(withDuration: reduce ? 0.12 : 0.18) {
            if on {
                content.forEach { $0.alpha = 0 }
            } else {
                [self.card, self.sparkle].forEach { $0.alpha = 1 }
                [self.reply, self.copy, self.listen, self.again].forEach { $0.alpha = $0.isEnabled ? 1 : 0.5 }
                let waiting = self.source != nil && self.result.isEmpty
                self.resultLabel.alpha = waiting ? 0 : 1
                self.shimmer.alpha = waiting ? 1 : 0
                self.choices.forEach { $0.alpha = 0 }
            }
            self.pickerTitle.alpha = on ? 1 : 0
            self.searchButton.alpha = on ? 1 : 0
        } completion: { _ in
            if !on && self.picking == nil {
                self.pickerTitle.isHidden = true
                self.searchButton.isHidden = true
                self.pickerScroll.isHidden = true
                self.choices.forEach { $0.isHidden = true }
            }
        }
        guard on else { return }
        // The chips spring in row by row, in the picker's order (the user's languages first).
        let rank = Dictionary(uniqueKeysWithValues: ordered.enumerated().map { ($1, $0) })
        for (i, choice) in choices.enumerated() {
            let place = rank[Self.languages[i]] ?? i
            UIView.animate(withDuration: reduce ? 0.12 : 0.45, delay: reduce ? 0 : 0.03 * Double(min(place, 12)), usingSpringWithDamping: 0.7, initialSpringVelocity: 0, options: [.allowUserInteraction]) {
                choice.alpha = 1
                choice.transform = .identity
            }
        }
        UIAccessibility.post(notification: .layoutChanged, argument: pickerTitle)
    }

    private func updateLanguages() {
        fromButton.set(name: name(of: from), code: from, open: picking == .from)
        toButton.set(name: name(of: to), code: to, open: picking == .to)
        fromButton.accessibilityHint = strings.translateFrom
        toButton.accessibilityHint = strings.translateTo
        updateChoices()
    }

    /// Every language by its own name ("Español", "日本語"); ours from the strings.
    private func name(of code: String) -> String {
        if let name = strings.languageNames[code] { return name }
        let locale = Locale(identifier: code)
        return locale.localizedString(forLanguageCode: code).map { $0.prefix(1).uppercased() + $0.dropFirst() } ?? code
    }

    private func updateChoices() {
        let current = picking == .from ? from : to
        for (i, choice) in choices.enumerated() {
            let code = Self.languages[i]
            choice.setTitle(name(of: code), for: .normal)
            choice.style = code == current ? .primary(theme) : .letter(theme)
            choice.accessibilityTraits = code == current ? [.button, .selected] : .button
        }
    }

    // MARK: Layout

    override func layoutSubviews() {
        super.layoutSubviews()
        let side: CGFloat = 8
        let gap: CGFloat = 8
        let width = bounds.width - side * 2
        let header: CGFloat = 34
        // Header: from ▾  →  to ▾  ⌨︎ (mirrored for Arabic).
        let round: CGFloat = 30
        let arrowW: CGFloat = 20
        let pillW = (width - round * 2 - arrowW - gap * 4) / 2
        var frames: [CGRect] = [
            CGRect(x: side, y: 2, width: pillW, height: header - 2),
            CGRect(x: side + pillW + gap, y: 2, width: arrowW, height: header - 2),
            CGRect(x: side + pillW + gap + arrowW + gap, y: 2, width: pillW, height: header - 2),
            CGRect(x: bounds.width - side - round, y: 2 + (header - 2 - round) / 2, width: round, height: round),
            CGRect(x: bounds.width - side - round * 2 - gap, y: 2 + (header - 2 - round) / 2, width: round, height: round),
        ]
        // Then the result card, one row of actions and Translate again, sharing what's left.
        let rest = bounds.height - header - 6 - 6
        let row = min(44, (rest - gap * 2) * 0.27)
        let cardH = rest - row * 2 - gap * 2
        let cardY = header + 6
        let cardFrame = CGRect(x: side, y: cardY, width: width, height: cardH)
        let actionsY = cardFrame.maxY + gap
        // Copy, Listen, Translate again; then the main next step, wide: Reply to this message.
        let half = (width - gap) / 2
        var actionFrames = (0..<2).map { CGRect(x: side + CGFloat($0) * (half + gap), y: actionsY, width: half, height: row) }
        let replyFrame = CGRect(x: side, y: actionsY + row + gap, width: width, height: row)
        var sparkleFrame = CGRect(x: cardFrame.minX + 12, y: cardFrame.minY, width: 24, height: cardH)
        var copyFrame = CGRect(x: cardFrame.maxX - 10 - 32, y: cardFrame.midY - 16, width: 32, height: 32)
        var resultFrame = CGRect(x: sparkleFrame.maxX + 8, y: cardFrame.minY + 4, width: copyFrame.minX - 8 - (sparkleFrame.maxX + 8), height: cardH - 8)
        var shimmerFrame = CGRect(x: resultFrame.minX, y: cardFrame.midY - 5, width: resultFrame.width * 0.6, height: 10)
        if isRTL {
            let w = bounds.width
            func mirror(_ r: inout CGRect) { r.origin.x = w - r.maxX }
            for i in frames.indices { mirror(&frames[i]) }
            for i in actionFrames.indices { mirror(&actionFrames[i]) }
            mirror(&sparkleFrame); mirror(&copyFrame); mirror(&resultFrame); mirror(&shimmerFrame)
        }
        fromButton.frame = frames[0]
        direction.frame = frames[1]
        // The arrow points the way the text reads.
        direction.transform = isRTL ? CGAffineTransform(scaleX: -1, y: 1) : .identity
        toButton.frame = frames[2]
        close.frame = frames[3]
        flag.frame = frames[4]
        // Reporting: the title where the languages were, the reasons where the card and buttons were.
        reportTitle.frame = CGRect(x: side + 4, y: 2, width: width - round - gap - 4, height: header - 2)
        if isRTL { reportTitle.frame.origin.x = bounds.width - reportTitle.frame.maxX }
        reasons.frame = CGRect(x: side, y: cardY, width: width, height: bounds.height - cardY - 6)
        card.frame = cardFrame
        sparkle.frame = sparkleFrame
        resultLabel.frame = resultFrame
        shimmer.frame = shimmerFrame
        copy.bounds = CGRect(origin: .zero, size: copyFrame.size)
        copy.center = CGPoint(x: copyFrame.midX, y: copyFrame.midY)
        copySpinner.center = CGPoint(x: copyFrame.width / 2, y: copyFrame.height / 2)
        listen.frame = actionFrames[0]
        again.frame = actionFrames[1]
        reply.frame = replyFrame
        // Over both button rows, a little wider so their edges blur too.
        plusGate.frame = actionFrames[0].union(actionFrames[1]).union(replyFrame).insetBy(dx: -2, dy: -2)
        // The language list, in the result card's place.
        pickerTitle.textAlignment = isRTL ? .right : .left
        let searchW = min(width * 0.5, max(110, searchButton.intrinsicContentSize.width + 20))
        pickerTitle.frame = CGRect(x: side + 4, y: cardY - 2, width: width - 8 - searchW - 8, height: 24)
        searchButton.frame = CGRect(x: bounds.width - side - searchW, y: cardY - 4, width: searchW, height: 26)
        if isRTL {
            pickerTitle.frame.origin.x = bounds.width - pickerTitle.frame.maxX
            searchButton.frame.origin.x = side
        }
        let scrollY = cardY + 24
        pickerScroll.frame = CGRect(x: side, y: scrollY, width: width, height: bounds.height - scrollY - 6)
        let columns: CGFloat = 3
        let chipW = (width - gap * (columns - 1)) / columns
        let chipH: CGFloat = 42
        let rank = Dictionary(uniqueKeysWithValues: ordered.enumerated().map { ($1, $0) })
        for (i, choice) in choices.enumerated() {
            let place = rank[Self.languages[i]] ?? i
            let column = CGFloat(place % 3)
            let row = CGFloat(place / 3)
            let x = isRTL ? width - chipW - column * (chipW + gap) : column * (chipW + gap)
            // bounds + center: the chips spring in with a transform.
            choice.bounds = CGRect(x: 0, y: 0, width: chipW, height: chipH)
            choice.center = CGPoint(x: x + chipW / 2, y: row * (chipH + gap) + chipH / 2 + 2)
        }
        let rows = ceil(CGFloat(choices.count) / columns)
        pickerScroll.contentSize = CGSize(width: width, height: rows * (chipH + gap) + 4)
    }
}

/// A language in the header: its short code in a small accent circle, the name, and a ▾ that
/// turns while the list is open.
private final class LanguagePill: UIControl {
    private let surface = SoftBackground()
    private let badge = UILabel()
    private let name = UILabel()
    private let chevron = UIImageView()

    override init(frame: CGRect) {
        super.init(frame: frame)
        badge.font = .flittry(11, .heavy)
        badge.textAlignment = .center
        badge.layer.cornerRadius = 11
        badge.clipsToBounds = true
        name.font = .flittry(15, .semibold)
        name.adjustsFontSizeToFitWidth = true
        name.minimumScaleFactor = 0.75
        chevron.image = UIImage(systemName: "chevron.down", withConfiguration: UIImage.SymbolConfiguration(pointSize: 11, weight: .bold))
        chevron.contentMode = .center
        [surface, badge, name, chevron].forEach { $0.isUserInteractionEnabled = false; addSubview($0) }
        isAccessibilityElement = true
        accessibilityTraits = .button
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    override var isHighlighted: Bool {
        didSet {
            guard isHighlighted != oldValue else { return }
            surface.isPressed = isHighlighted
            springPress(isHighlighted)
        }
    }

    func apply(theme: KeyboardTheme) {
        let dark = theme.key == KeyboardTheme.dark.key
        surface.style = .function(theme)
        badge.backgroundColor = theme.accent.withAlphaComponent(dark ? 0.25 : 0.14)
        badge.textColor = theme.accent
        name.textColor = theme.ink
        chevron.tintColor = theme.accent
    }

    func set(name text: String, code: String, open: Bool) {
        name.text = text
        badge.text = code == "ar" ? "ع" : String(code.prefix(2)).uppercased()
        accessibilityLabel = text
        let turn: () -> Void = { self.chevron.transform = open ? CGAffineTransform(rotationAngle: .pi) : .identity }
        if UIAccessibility.isReduceMotionEnabled { turn() } else {
            UIView.animate(withDuration: 0.25, delay: 0, options: [.beginFromCurrentState], animations: turn)
        }
        setNeedsLayout()
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        surface.frame = bounds
        let rtl = effectiveUserInterfaceLayoutDirection == .rightToLeft || superview?.semanticContentAttribute == .forceRightToLeft
        var badgeFrame = CGRect(x: 6, y: (bounds.height - 22) / 2, width: 22, height: 22)
        var chevronFrame = CGRect(x: bounds.width - 8 - 14, y: 0, width: 14, height: bounds.height)
        var nameFrame = CGRect(x: badgeFrame.maxX + 7, y: 0, width: chevronFrame.minX - 4 - (badgeFrame.maxX + 7), height: bounds.height)
        if rtl {
            let w = bounds.width
            func mirror(_ r: inout CGRect) { r.origin.x = w - r.maxX }
            mirror(&badgeFrame); mirror(&chevronFrame); mirror(&nameFrame)
        }
        name.textAlignment = rtl ? .right : .left
        badge.frame = badgeFrame
        chevron.frame = chevronFrame
        name.frame = nameFrame
    }
}

extension TranslatePanel: AVSpeechSynthesizerDelegate {
    func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        DispatchQueue.main.async { self.setListening(false) }
    }

    func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didCancel utterance: AVSpeechUtterance) {
        DispatchQueue.main.async { self.setListening(false) }
    }
}

/// The language search's results, above the search field: a sideways row of chips (the user's
/// languages first), or a short note when nothing matches. Tap one to pick it.
final class LanguageResultsView: UIView {
    var onPick: ((String) -> Void)?
    private let scroll = UIScrollView()
    private let empty = UILabel()
    private var chips: [(String, SoftButton)] = []
    private var theme = KeyboardTheme.light
    var isRTL = false { didSet { setNeedsLayout() } }

    override init(frame: CGRect) {
        super.init(frame: frame)
        scroll.showsHorizontalScrollIndicator = false
        scroll.alwaysBounceHorizontal = true
        empty.font = .flittry(15, .semibold)
        empty.textAlignment = .center
        empty.isHidden = true
        [scroll, empty].forEach { addSubview($0) }
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    func apply(theme: KeyboardTheme) {
        self.theme = theme
        empty.textColor = theme.ink.withAlphaComponent(0.5)
        chips.forEach { $0.1.style = .letter(theme) }
    }

    /// `items`: (code, name) in order. Empty: shows `emptyText`.
    func show(_ items: [(String, String)], emptyText: String) {
        chips.forEach { $0.1.removeFromSuperview() }
        chips = items.map { code, name in
            let chip = SoftButton(cornerRadius: 16)
            chip.titleLabel?.font = .flittry(15, .semibold)
            chip.setTitle(name, for: .normal)
            chip.style = .letter(theme)
            chip.accessibilityLabel = name
            chip.addAction(UIAction { [weak self] _ in
                UIImpactFeedbackGenerator(style: .light).impactOccurred(intensity: 0.5)
                self?.onPick?(code)
            }, for: .touchUpInside)
            scroll.addSubview(chip)
            return (code, chip)
        }
        empty.text = emptyText
        empty.isHidden = !items.isEmpty
        resetOffset = true
        setNeedsLayout()
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        scroll.frame = bounds
        empty.frame = bounds
        let pad: CGFloat = 10
        let gap: CGFloat = 8
        let h = min(36, bounds.height - 8)
        var x = pad
        let widths = chips.map { max(64, ceil($0.1.titleLabel?.intrinsicContentSize.width ?? 60) + 28) }
        let total = widths.reduce(pad * 2) { $0 + $1 } + gap * CGFloat(max(0, chips.count - 1))
        for (i, (_, chip)) in chips.enumerated() {
            let w = widths[i]
            // Right to left: the first chip on the right.
            let originX = isRTL ? max(total, bounds.width) - x - w : x
            chip.frame = CGRect(x: originX, y: (bounds.height - h) / 2, width: w, height: h)
            x += w + gap
        }
        scroll.contentSize = CGSize(width: max(total, bounds.width), height: bounds.height)
        if resetOffset {
            resetOffset = false
            // Start at the first chip: the left edge, or the right edge in Arabic.
            scroll.contentOffset = CGPoint(x: isRTL ? max(0, total - bounds.width) : 0, y: 0)
        }
    }

    /// Set by `show`: the next layout scrolls back to the first chip.
    private var resetOffset = true
}

import UIKit

/// The AI consent card (App Store 5.1.1(i), 5.1.2(i)), in place of the keys like the other panels.
/// Shown before the first reply, rewrite or translation while the user hasn't agreed (in the app or
/// here): what is sent, to OpenAI, what never is, how it's protected, then "I agree" / "Not now".
///
///   Send this to OpenAI?
///   ┌ scrolls ───────────────────────────────┐
///   │ To write it, Flittry sends…            │
///   │ Never sent: what you type on the keys… │
///   │ Not used to train AI…                  │
///   │ Change it anytime in the Flittry app…  │
///   └────────────────────────────────────────┘
///   [ Not now ]            [ I agree        ]
///
/// Nothing is sent to the AI until "I agree". The decision is saved in the keyboard and shared
/// with the app (`SharedStore.saveAiConsent`).
final class ConsentPanel: UIView {
    /// Called with the user's answer.
    var onDecide: ((Bool) -> Void)?

    private let title = UILabel()
    private let scroll = UIScrollView()
    private let body = UILabel()
    private let agree = SoftButton(cornerRadius: 14)
    private let notNow = SoftButton(cornerRadius: 14)
    private var theme = KeyboardTheme.light
    private var strings = KeyboardStrings.en

    override init(frame: CGRect) {
        super.init(frame: frame)
        isHidden = true
        title.font = .flittry(17, .bold)
        title.numberOfLines = 1
        title.adjustsFontSizeToFitWidth = true
        title.minimumScaleFactor = 0.8
        title.accessibilityTraits = .header
        body.numberOfLines = 0
        scroll.showsVerticalScrollIndicator = true
        scroll.alwaysBounceVertical = false
        scroll.addSubview(body)
        [agree, notNow].forEach { $0.titleLabel?.font = .flittry(16, .bold) }
        agree.addAction(UIAction { [weak self] _ in self?.onDecide?(true) }, for: .touchUpInside)
        notNow.addAction(UIAction { [weak self] _ in self?.onDecide?(false) }, for: .touchUpInside)
        [title, scroll, notNow, agree].forEach { addSubview($0) }
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    func apply(theme: KeyboardTheme) {
        self.theme = theme
        title.textColor = theme.ink
        agree.style = .primary(theme)
        notNow.style = .function(theme)
        fillBody()
    }

    func show(strings: KeyboardStrings) {
        self.strings = strings
        let s = strings.aiConsent
        let rtl = strings.isRTL
        semanticContentAttribute = rtl ? .forceRightToLeft : .forceLeftToRight
        title.text = s.title
        title.textAlignment = rtl ? .right : .left
        agree.setTitle(s.agree, for: .normal)
        notNow.setTitle(s.notNow, for: .normal)
        fillBody()
        scroll.setContentOffset(.zero, animated: false)
        setNeedsLayout()
    }

    /// The four facts, the first one in full ink, the rest a step quieter.
    private func fillBody() {
        let s = strings.aiConsent
        let paragraph = NSMutableParagraphStyle()
        paragraph.paragraphSpacing = 6
        paragraph.lineSpacing = 1
        paragraph.alignment = strings.isRTL ? .right : .left
        paragraph.baseWritingDirection = strings.isRTL ? .rightToLeft : .leftToRight
        let text = NSMutableAttributedString()
        let parts: [(String, UIColor)] = [
            (s.sent, theme.ink),
            (s.never, theme.ink.withAlphaComponent(0.72)),
            (s.protect, theme.ink.withAlphaComponent(0.72)),
            (s.change, theme.ink.withAlphaComponent(0.55)),
        ]
        for (i, part) in parts.enumerated() {
            text.append(NSAttributedString(string: part.0 + (i < parts.count - 1 ? "\n" : ""), attributes: [
                .font: UIFont.flittry(13.5, i == 0 ? .semibold : .regular),
                .foregroundColor: part.1,
                .paragraphStyle: paragraph,
            ]))
        }
        body.attributedText = text
        body.accessibilityLabel = parts.map(\.0).joined(separator: " ")
        setNeedsLayout()
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        let side: CGFloat = 12
        let width = bounds.width - side * 2
        let button: CGFloat = 42
        let gap: CGFloat = 8
        title.frame = CGRect(x: side, y: 8, width: width, height: 22)
        let buttonsY = bounds.height - button - 6
        scroll.frame = CGRect(x: side, y: title.frame.maxY + 4, width: width, height: max(0, buttonsY - title.frame.maxY - 4 - gap))
        let size = body.sizeThatFits(CGSize(width: width, height: .greatestFiniteMagnitude))
        body.frame = CGRect(x: 0, y: 0, width: width, height: ceil(size.height))
        scroll.contentSize = CGSize(width: width, height: body.frame.height)
        // "I agree" is the wider button, on the trailing side (left in Arabic).
        let small = (width - gap) * 0.4
        let large = width - gap - small
        let rtl = strings.isRTL
        notNow.frame = CGRect(x: rtl ? side + large + gap : side, y: buttonsY, width: small, height: button)
        agree.frame = CGRect(x: rtl ? side : side + small + gap, y: buttonsY, width: large, height: button)
    }
}

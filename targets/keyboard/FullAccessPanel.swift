import UIKit

/// The Full Access setup guide, in place of the keys like the other panels (Houcine, 2026-11-16:
/// a proper guide instead of a one-line note). Shown when an AI action (replies, Translate,
/// Shorten, Expand, Rewrite) is tapped while Full Access is off. A keyboard may not open the app or
/// Settings (App Store 4.4.1), so it shows the way there, step by step:
///
///   Turn on Full Access
///   Flittry's AI needs it to reach the internet. Typing works without it…
///   ┌ 1  Open Settings ──────┐ ┌ 2  General → Keyboard ──┐
///   └────────────────────────┘ └─────────────────────────┘
///   ┌ 3  Keyboards → Flittry ┐ ┌ 4  Allow Full Access ◉ ─┐
///   └────────────────────────┘ └─────────────────────────┘
///   [               Back to the keyboard               ]
final class FullAccessPanel: UIView {
    var onClose: (() -> Void)?

    private let title = UILabel()
    private let scroll = UIScrollView()
    private let lead = UILabel()
    private var steps: [StepCard] = (1...4).map { StepCard(number: $0) }
    private let back = SoftButton(cornerRadius: 14)
    private var theme = KeyboardTheme.light
    private var strings = KeyboardStrings.en

    override init(frame: CGRect) {
        super.init(frame: frame)
        isHidden = true
        title.font = .flittry(17, .bold)
        title.adjustsFontSizeToFitWidth = true
        title.minimumScaleFactor = 0.8
        title.accessibilityTraits = .header
        lead.font = .flittry(13, .regular)
        lead.numberOfLines = 0
        scroll.showsVerticalScrollIndicator = true
        scroll.alwaysBounceVertical = false
        scroll.addSubview(lead)
        steps.forEach { scroll.addSubview($0) }
        steps[3].showsSwitch = true
        back.titleLabel?.font = .flittry(16, .bold)
        back.addAction(UIAction { [weak self] _ in self?.onClose?() }, for: .touchUpInside)
        [title, scroll, back].forEach { addSubview($0) }
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    func apply(theme: KeyboardTheme) {
        self.theme = theme
        title.textColor = theme.ink
        lead.textColor = theme.ink.withAlphaComponent(0.7)
        back.style = .primary(theme)
        steps.forEach { $0.apply(theme: theme) }
    }

    func show(strings: KeyboardStrings) {
        self.strings = strings
        let s = strings.fullAccessGuide
        let rtl = strings.isRTL
        semanticContentAttribute = rtl ? .forceRightToLeft : .forceLeftToRight
        title.text = s.title
        title.textAlignment = rtl ? .right : .left
        lead.text = s.lead
        lead.textAlignment = rtl ? .right : .left
        for (card, text) in zip(steps, s.steps) { card.set(text: text, rtl: rtl) }
        back.setTitle(strings.backToKeys, for: .normal)
        scroll.setContentOffset(.zero, animated: false)
        setNeedsLayout()
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        let side: CGFloat = 12
        let width = bounds.width - side * 2
        let button: CGFloat = 42
        let gap: CGFloat = 8
        title.frame = CGRect(x: side, y: 8, width: width, height: 22)
        let buttonY = bounds.height - button - 6
        back.frame = CGRect(x: side, y: buttonY, width: width, height: button)
        scroll.frame = CGRect(x: side, y: title.frame.maxY + 4, width: width, height: max(0, buttonY - title.frame.maxY - 4 - gap))

        let leadHeight = ceil(lead.sizeThatFits(CGSize(width: width, height: .greatestFiniteMagnitude)).height)
        lead.frame = CGRect(x: 0, y: 0, width: width, height: leadHeight)
        // Two by two, in reading order (right to left in Arabic).
        let cardW = (width - gap) / 2
        let cardH: CGFloat = 40
        let top = lead.frame.maxY + 8
        let rtl = strings.isRTL
        for (i, card) in steps.enumerated() {
            let column = CGFloat(i % 2)
            let row = CGFloat(i / 2)
            let x = rtl ? width - cardW - column * (cardW + gap) : column * (cardW + gap)
            card.frame = CGRect(x: x, y: top + row * (cardH + 6), width: cardW, height: cardH)
        }
        scroll.contentSize = CGSize(width: width, height: (steps.last?.frame.maxY ?? top) + 2)
    }
}

/// One step: its number in an accent circle, then what to tap; the last one shows a switch, on.
private final class StepCard: UIView {
    var showsSwitch = false { didSet { toggle.isHidden = !showsSwitch; setNeedsLayout() } }

    private let badge = UILabel()
    private let label = UILabel()
    /// A drawing of the switch to turn on (not a control: it does nothing here).
    private let toggle = UISwitch()
    private var rtl = false

    init(number: Int) {
        super.init(frame: .zero)
        layer.cornerRadius = 12
        layer.cornerCurve = .continuous
        badge.text = "\(number)"
        badge.font = .flittry(13, .bold)
        badge.textAlignment = .center
        badge.layer.cornerRadius = 11
        badge.layer.masksToBounds = true
        label.font = .flittry(13, .semibold)
        label.numberOfLines = 2
        label.adjustsFontSizeToFitWidth = true
        label.minimumScaleFactor = 0.75
        toggle.isOn = true
        toggle.isUserInteractionEnabled = false
        toggle.isHidden = true
        toggle.transform = CGAffineTransform(scaleX: 0.62, y: 0.62)
        toggle.isAccessibilityElement = false
        [badge, label, toggle].forEach { addSubview($0) }
        isAccessibilityElement = true
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    func apply(theme: KeyboardTheme) {
        backgroundColor = theme.key
        layer.shadowColor = theme.keyShadow.cgColor
        layer.shadowOpacity = 1
        layer.shadowRadius = 0
        layer.shadowOffset = CGSize(width: 0, height: 1)
        badge.backgroundColor = theme.accent
        badge.textColor = theme.onAccent
        label.textColor = theme.ink
        toggle.onTintColor = theme.successBottom
    }

    func set(text: String, rtl: Bool) {
        self.rtl = rtl
        label.text = text
        label.textAlignment = rtl ? .right : .left
        accessibilityLabel = "\(badge.text ?? ""). \(text)"
        setNeedsLayout()
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        let pad: CGFloat = 8
        let size: CGFloat = 22
        let switchW: CGFloat = showsSwitch ? 34 : 0
        let labelW = bounds.width - pad * 2 - size - 7 - (showsSwitch ? switchW + 4 : 0)
        let badgeX = rtl ? bounds.width - pad - size : pad
        badge.frame = CGRect(x: badgeX, y: (bounds.height - size) / 2, width: size, height: size)
        let labelX = rtl ? bounds.width - pad - size - 7 - labelW : pad + size + 7
        label.frame = CGRect(x: labelX, y: 2, width: max(0, labelW), height: bounds.height - 4)
        toggle.center = CGPoint(x: rtl ? pad + switchW / 2 : bounds.width - pad - switchW / 2, y: bounds.midY)
    }
}

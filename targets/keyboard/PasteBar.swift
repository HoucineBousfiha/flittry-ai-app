import UIKit

/// The field in the strip above the keys, where the user pastes the message they got: Flittry
/// writes the replies from it (M5). A Liquid Glass pill with sparkles, the message (or the hint),
/// and ✕ to clear it.
///
/// Static for now: a tap fills in a demo message instead of reading the clipboard (reading it needs
/// Full Access and shows iOS's paste banner, which comes with the real feature).
final class PasteBar: UIView {
    /// Tapped while empty: paste.
    var onPaste: (() -> Void)?
    var onClear: (() -> Void)?
    /// The violet button, once a message is in: Flittry writes the replies.
    var onGenerate: (() -> Void)?

    /// The pasted message, or nil for the hint.
    var message: String? { didSet { update() } }
    var placeholder = "" { didSet { update() } }
    var clearLabel = "" { didSet { clear.accessibilityLabel = clearLabel } }
    var generateLabel = "" { didSet { generate.accessibilityLabel = generateLabel } }
    var isRTL = false { didSet { semanticContentAttribute = isRTL ? .forceRightToLeft : .forceLeftToRight; label.textAlignment = isRTL ? .right : .left; setNeedsLayout() } }

    private let glass: UIVisualEffectView
    private let tint = UIView()
    private let sparkles = UIImageView()
    private let label = UILabel()
    private let clear = UIButton(type: .system)
    private let generate = UIButton(type: .system)
    private var theme = KeyboardTheme.light

    override init(frame: CGRect) {
        if #available(iOS 26.0, *) {
            let effect = UIGlassEffect()
            effect.isInteractive = true
            glass = UIVisualEffectView(effect: effect)
        } else {
            glass = UIVisualEffectView(effect: UIBlurEffect(style: .systemUltraThinMaterial))
        }
        super.init(frame: frame)
        glass.clipsToBounds = true
        glass.layer.cornerCurve = .continuous
        glass.isUserInteractionEnabled = false
        tint.isUserInteractionEnabled = false
        tint.layer.cornerCurve = .continuous
        tint.layer.borderWidth = 1
        addSubview(glass)
        addSubview(tint)

        sparkles.image = UIImage(systemName: "sparkles", withConfiguration: UIImage.SymbolConfiguration(pointSize: 17, weight: .semibold))
        sparkles.contentMode = .center
        label.font = .systemFont(ofSize: 16, weight: .medium)
        label.lineBreakMode = .byTruncatingTail
        clear.setImage(UIImage(systemName: "xmark", withConfiguration: UIImage.SymbolConfiguration(pointSize: 11, weight: .bold)), for: .normal)
        clear.layer.borderWidth = 1.5
        clear.addAction(UIAction { [weak self] _ in self?.onClear?() }, for: .touchUpInside)
        generate.setImage(UIImage(systemName: "wand.and.stars", withConfiguration: UIImage.SymbolConfiguration(pointSize: 13, weight: .bold)), for: .normal)
        generate.tintColor = .white
        generate.addAction(UIAction { [weak self] _ in self?.onGenerate?() }, for: .touchUpInside)
        [sparkles, label, generate, clear].forEach { addSubview($0) }

        isAccessibilityElement = false
        label.isAccessibilityElement = true
        label.accessibilityTraits = .button
        addGestureRecognizer(UITapGestureRecognizer(target: self, action: #selector(tapped)))
        update()
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    @objc private func tapped() {
        if message == nil { onPaste?() }
    }

    func apply(theme: KeyboardTheme) {
        self.theme = theme
        update()
    }

    private func update() {
        let dark = theme.key == KeyboardTheme.dark.key
        // A violet wash so the glass reads as Flittry's, stronger in dark mode.
        tint.backgroundColor = theme.accent.withAlphaComponent(dark ? 0.22 : 0.08)
        tint.layer.borderColor = (dark ? theme.accent.withAlphaComponent(0.45) : UIColor.white.withAlphaComponent(0.9)).cgColor
        sparkles.tintColor = theme.accent
        label.text = message ?? placeholder
        label.textColor = message == nil ? theme.ink.withAlphaComponent(0.55) : theme.ink
        label.accessibilityLabel = message ?? placeholder
        clear.tintColor = theme.ink.withAlphaComponent(0.7)
        clear.layer.borderColor = theme.ink.withAlphaComponent(0.35).cgColor
        // ✕ only does something once there's a message.
        clear.alpha = message == nil ? 0.45 : 1
        clear.isEnabled = message != nil
        generate.backgroundColor = theme.accent
        generate.tintColor = theme.onAccent
        generate.isHidden = message == nil
        setNeedsLayout()
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        let h = bounds.height
        glass.frame = bounds
        tint.frame = bounds
        glass.layer.cornerRadius = h / 2
        tint.layer.cornerRadius = h / 2
        let button: CGFloat = min(26, h - 10)
        clear.layer.cornerRadius = button / 2
        let wand: CGFloat = min(30, h - 8)
        generate.layer.cornerRadius = wand / 2
        let leading: CGFloat = 14
        let iconW: CGFloat = 22
        // Laid out left to right, then mirrored for Arabic.
        var icon = CGRect(x: leading, y: 0, width: iconW, height: h)
        var x = CGRect(x: bounds.width - 8 - button, y: (h - button) / 2, width: button, height: button)
        var wandFrame = CGRect(x: x.minX - 8 - wand, y: (h - wand) / 2, width: wand, height: wand)
        let textEnd = generate.isHidden ? x.minX : wandFrame.minX
        var text = CGRect(x: icon.maxX + 10, y: 0, width: textEnd - 10 - (icon.maxX + 10), height: h)
        if isRTL {
            icon.origin.x = bounds.width - icon.maxX
            x.origin.x = bounds.width - x.maxX
            wandFrame.origin.x = bounds.width - wandFrame.maxX
            text.origin.x = bounds.width - text.maxX
        }
        sparkles.frame = icon
        clear.frame = x
        generate.frame = wandFrame
        label.frame = text
    }
}

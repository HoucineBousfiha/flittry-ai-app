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
    /// The indigo button, once a message is in: Flittry writes the replies.
    var onGenerate: (() -> Void)?
    /// The options button at the end of the field.
    var onOptions: (() -> Void)?
    var optionsLabel = "" { didSet { optionsButton.accessibilityLabel = optionsLabel } }
    /// The options are showing: the button turns indigo and its grid becomes a ✕ (tap to close).
    /// The icon is swapped, not rotated: a rotated button image view gets squashed into a line when
    /// iOS lays the button out again.
    var optionsOpen = false {
        didSet {
            guard optionsOpen != oldValue else { return }
            update()
            let reduce = UIAccessibility.isReduceMotionEnabled
            UIView.transition(with: optionsButton, duration: reduce ? 0 : 0.2, options: [.transitionCrossDissolve, .allowUserInteraction]) {
                self.optionsButton.setImage(self.optionsOpen ? Self.closeIcon : Self.gridIcon, for: .normal)
            }
            guard !reduce else { return }
            optionsButton.transform = CGAffineTransform(scaleX: 0.85, y: 0.85)
            UIView.animate(withDuration: 0.4, delay: 0, usingSpringWithDamping: 0.55, initialSpringVelocity: 0, options: [.allowUserInteraction, .beginFromCurrentState]) {
                self.optionsButton.transform = .identity
            }
        }
    }

    private static let gridIcon = UIImage(systemName: "square.grid.2x2", withConfiguration: UIImage.SymbolConfiguration(pointSize: 12, weight: .bold))
    private static let closeIcon = UIImage(systemName: "xmark", withConfiguration: UIImage.SymbolConfiguration(pointSize: 11, weight: .bold))
    /// The options button's center, in `view`'s coordinates (the options grow out of it).
    func optionsCenter(in view: UIView) -> CGPoint { convert(optionsButton.center, to: view) }

    /// The pasted message, or nil for the hint.
    var message: String? { didSet { update() } }
    var placeholder = "" { didSet { update() } }
    var pasteLabel = "" { didSet { update() } }
    /// Something is on the clipboard: the small Paste button shows (the hint stays the same).
    var canPaste = false { didSet { if canPaste != oldValue { update() } } }
    var clearLabel = "" { didSet { clear.accessibilityLabel = clearLabel } }
    var generateLabel = "" { didSet { update() } }
    var regenerateLabel = "" { didSet { update() } }
    /// Replies are showing: the indigo button writes new ones, with the regenerate icon.
    var regenerates = false { didSet { if regenerates != oldValue { update() } } }
    var isRTL = false { didSet { semanticContentAttribute = isRTL ? .forceRightToLeft : .forceLeftToRight; label.textAlignment = isRTL ? .right : .left; setNeedsLayout() } }

    private let glass: UIVisualEffectView
    private let tint = UIView()
    private let sparkles = UIImageView()
    private let label = UILabel()
    private let clear = SoftButton()
    private let generate = SoftButton()
    /// Lighter than the indigo button on purpose: a soft tinted chip, never a filled one.
    private let pasteChip = SoftButton()
    private let optionsButton = SoftButton()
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
        label.font = .flittry(16, .medium)
        label.lineBreakMode = .byTruncatingTail
        clear.setImage(UIImage(systemName: "xmark", withConfiguration: UIImage.SymbolConfiguration(pointSize: 11, weight: .bold)), for: .normal)
        clear.addAction(UIAction { [weak self] _ in self?.onClear?() }, for: .touchUpInside)
        generate.addAction(UIAction { [weak self] _ in self?.onGenerate?() }, for: .touchUpInside)
        pasteChip.addAction(UIAction { [weak self] _ in self?.onPaste?() }, for: .touchUpInside)
        optionsButton.setImage(Self.gridIcon, for: .normal)
        optionsButton.addAction(UIAction { [weak self] _ in self?.onOptions?() }, for: .touchUpInside)
        [sparkles, label, generate, pasteChip, clear, optionsButton].forEach { addSubview($0) }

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
        // The inside takes the keys' color (white in light, raised slate in dark) so the field
        // stands apart from the keyboard background, with a thin indigo edge.
        tint.backgroundColor = theme.key.withAlphaComponent(dark ? 0.92 : 0.85)
        tint.layer.borderColor = theme.accent.withAlphaComponent(dark ? 0.45 : 0.22).cgColor
        sparkles.tintColor = theme.accent
        label.text = message ?? placeholder
        label.textColor = message == nil ? theme.ink.withAlphaComponent(0.55) : theme.ink
        label.accessibilityLabel = message ?? placeholder
        pasteChip.isHidden = message != nil || !canPaste
        // Icon only: the clipboard says "paste" on its own; VoiceOver still reads the word. A small
        // gray button with a indigo icon: quieter than the indigo one.
        pasteChip.style = .function(theme)
        pasteChip.tintColor = theme.accent
        pasteChip.setImage(UIImage(systemName: "doc.on.clipboard", withConfiguration: UIImage.SymbolConfiguration(pointSize: 12, weight: .semibold)), for: .normal)
        pasteChip.accessibilityLabel = pasteLabel
        clear.style = .function(theme)
        // ✕ only shows once there's a message to clear: a calmer field.
        clear.isHidden = message == nil
        optionsButton.style = optionsOpen ? .primary(theme) : .function(theme)
        generate.style = .primary(theme)
        generate.isHidden = message == nil
        generate.setImage(regenerates ? Self.regenerateIcon : Self.wandIcon, for: .normal)
        generate.accessibilityLabel = regenerates ? regenerateLabel : generateLabel
        setNeedsLayout()
    }

    /// The wand with sparkles: Flittry writes the replies (Houcine's pick; Rewrite has the pencil
    /// on a page, so the two don't look alike).
    private static let wandIcon = UIImage(systemName: "wand.and.stars", withConfiguration: UIImage.SymbolConfiguration(pointSize: 13, weight: .bold))

    /// SF Symbols has no "regenerate with sparkle", so it's drawn here: the two circling arrows
    /// with a small sparkle in the middle. A template image, so it takes the button's tint.
    private static let regenerateIcon: UIImage? = {
        let arrows = UIImage(systemName: "arrow.trianglehead.2.clockwise", withConfiguration: UIImage.SymbolConfiguration(pointSize: 15, weight: .bold))
            ?? UIImage(systemName: "arrow.2.circlepath", withConfiguration: UIImage.SymbolConfiguration(pointSize: 13, weight: .bold))
        let sparkle = UIImage(systemName: "sparkle", withConfiguration: UIImage.SymbolConfiguration(pointSize: 6, weight: .heavy))
        guard let arrows, let sparkle else { return wandIcon }
        let size = arrows.size
        let image = UIGraphicsImageRenderer(size: size).image { _ in
            arrows.draw(at: .zero)
            sparkle.draw(at: CGPoint(x: (size.width - sparkle.size.width) / 2, y: (size.height - sparkle.size.height) / 2))
        }
        return image.withRenderingMode(.alwaysTemplate)
    }()

    override func layoutSubviews() {
        super.layoutSubviews()
        let h = bounds.height
        glass.frame = bounds
        tint.frame = bounds
        glass.layer.cornerRadius = h / 2
        tint.layer.cornerRadius = h / 2
        let button: CGFloat = min(26, h - 10)
        let wand: CGFloat = min(30, h - 8)
        let leading: CGFloat = 14
        let iconW: CGFloat = 22
        let gap: CGFloat = 6
        // Laid out left to right from the end of the field (options, ✕, then the indigo button
        // or the Paste button, which never show together), then mirrored for Arabic.
        func round(_ size: CGFloat, endingAt end: CGFloat) -> CGRect {
            CGRect(x: end - size, y: (h - size) / 2, width: size, height: size)
        }
        var icon = CGRect(x: leading, y: 0, width: iconW, height: h)
        var options = round(button, endingAt: bounds.width - 8)
        var end = options.minX - gap
        var x = round(button, endingAt: end)
        if !clear.isHidden { end = x.minX - gap }
        var wandFrame = round(wand, endingAt: end)
        // The Paste button is the size of the ✕, quieter than the indigo one.
        var chipFrame = round(button, endingAt: end)
        if !generate.isHidden { end = wandFrame.minX } else if !pasteChip.isHidden { end = chipFrame.minX }
        var text = CGRect(x: icon.maxX + 10, y: 0, width: end - 6 - (icon.maxX + 10), height: h)
        if isRTL {
            let width = bounds.width
            func mirror(_ r: inout CGRect) { r.origin.x = width - r.maxX }
            mirror(&icon); mirror(&options); mirror(&x); mirror(&wandFrame); mirror(&chipFrame); mirror(&text)
        }
        sparkles.frame = icon
        // bounds + center: the button bounces (a transform) when the options open or close.
        optionsButton.bounds = CGRect(origin: .zero, size: options.size)
        optionsButton.center = CGPoint(x: options.midX, y: options.midY)
        clear.frame = x
        generate.frame = wandFrame
        pasteChip.frame = chipFrame
        label.frame = text
    }
}

import UIKit

/// Flittry's keyboard look, shared by the keys and every button and card around them: a soft
/// raised surface (a top-to-bottom fill, a light line along the top edge, a soft shadow), the
/// rounded system font, and a press that sinks a little and springs back.

/// How a surface is painted.
struct KeyStyle {
    var top: UIColor
    var bottom: UIColor
    var pressed: UIColor
    var highlight: UIColor
    var ink: UIColor
    var shadow: UIColor

    /// Letter keys, reply cards, the emoji search field.
    static func letter(_ t: KeyboardTheme) -> KeyStyle {
        KeyStyle(top: t.key, bottom: t.keyBottom, pressed: t.keyPressed, highlight: t.keyHighlight, ink: t.ink, shadow: t.keyShadow)
    }
    /// Shift, delete, 123… (cool gray), and the small round tool buttons (✕, flag, back to keys, paste).
    static func function(_ t: KeyboardTheme) -> KeyStyle {
        KeyStyle(top: t.functionKey, bottom: t.functionKeyBottom, pressed: t.functionKeyPressed, highlight: t.keyHighlight.withAlphaComponent(t.keyHighlight.cgColor.alpha * 0.7), ink: t.ink, shadow: t.keyShadow)
    }
    /// The main action: return, write replies, insert a reply. Flittry's indigo button.
    static func primary(_ t: KeyboardTheme) -> KeyStyle {
        KeyStyle(top: t.primaryTop, bottom: t.primaryBottom, pressed: t.primaryBottom, highlight: UIColor.white.withAlphaComponent(0.3), ink: t.onPrimary, shadow: t.primaryBottom.withAlphaComponent(0.45))
    }
    /// Something just worked (copied): green with a white ✓.
    static func success(_ t: KeyboardTheme) -> KeyStyle {
        KeyStyle(top: t.successTop, bottom: t.successBottom, pressed: t.successBottom, highlight: UIColor.white.withAlphaComponent(0.3), ink: .white, shadow: t.successBottom.withAlphaComponent(0.45))
    }
    /// Flittry Plus ("Get Flittry Plus"): royal purple with a gold shine along the top and a soft gold glow.
    static func plus(_ t: KeyboardTheme) -> KeyStyle {
        KeyStyle(top: t.plusTop, bottom: t.plusBottom, pressed: t.plusBottom, highlight: t.gold.withAlphaComponent(0.85), ink: .white, shadow: t.gold.withAlphaComponent(0.5))
    }
    /// The letter bubble above a pressed key and the accents row: a step lighter than the keys.
    static func popup(_ t: KeyboardTheme) -> KeyStyle {
        KeyStyle(top: t.popup, bottom: t.popup.mixed(with: t.keyBottom, 0.5), pressed: t.popup, highlight: t.keyHighlight, ink: t.ink, shadow: t.popupShadow)
    }
}

/// The painted surface, placed behind a view's content. Doesn't take touches.
final class SoftBackground: UIView {
    var style = KeyStyle.letter(.light) { didSet { paint() } }
    var isPressed = false { didSet { if isPressed != oldValue { paint() } } }
    /// nil: fully round ends (a capsule or a circle).
    var cornerRadius: CGFloat? { didSet { setNeedsLayout() } }
    /// Bigger shadows for floating things (popups); keys and cards keep the small one.
    var shadowRadius: CGFloat = 1.5 { didSet { paint() } }
    var shadowOffset: CGFloat = 1.5 { didSet { paint() } }
    var showsShadow = true { didSet { paint() } }
    /// A thin line around the surface (Flittry Plus's gold); nil: none.
    var border: UIColor? { didSet { paint() } }

    private let fill = CAGradientLayer()
    private let outline = CAShapeLayer()
    private let shine = CAGradientLayer()
    private let shineOutline = CAShapeLayer()

    override init(frame: CGRect) {
        super.init(frame: frame)
        isUserInteractionEnabled = false
        backgroundColor = .clear
        fill.cornerCurve = .continuous
        shineOutline.fillColor = nil
        shineOutline.strokeColor = UIColor.black.cgColor
        shineOutline.lineWidth = 1
        shine.mask = shineOutline
        shine.locations = [0, 0.45]
        layer.addSublayer(fill)
        layer.addSublayer(shine)
        outline.fillColor = nil
        outline.lineWidth = 1.5
        layer.addSublayer(outline)
        layer.shadowOpacity = 1
        paint()
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    var radius: CGFloat { cornerRadius ?? min(bounds.width, bounds.height) / 2 }

    private func paint() {
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        fill.colors = isPressed ? [style.pressed.cgColor, style.pressed.cgColor] : [style.top.cgColor, style.bottom.cgColor]
        shine.colors = [style.highlight.cgColor, style.highlight.withAlphaComponent(0).cgColor]
        shine.isHidden = isPressed
        outline.strokeColor = border?.cgColor
        outline.isHidden = border == nil
        layer.shadowColor = style.shadow.cgColor
        layer.shadowOpacity = showsShadow ? 1 : 0
        layer.shadowRadius = isPressed ? shadowRadius / 3 : shadowRadius
        layer.shadowOffset = CGSize(width: 0, height: isPressed ? shadowOffset / 3 : shadowOffset)
        CATransaction.commit()
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        let r = radius
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        fill.frame = bounds
        fill.cornerRadius = r
        shine.frame = bounds
        shineOutline.path = UIBezierPath(roundedRect: bounds.insetBy(dx: 0.5, dy: 0.5), cornerRadius: max(0, r - 0.5)).cgPath
        outline.frame = bounds
        outline.path = UIBezierPath(roundedRect: bounds.insetBy(dx: 0.75, dy: 0.75), cornerRadius: max(0, r - 0.75)).cgPath
        layer.shadowPath = UIBezierPath(roundedRect: bounds, cornerRadius: r).cgPath
        CATransaction.commit()
    }
}

/// A button on a soft surface that sinks when pressed.
final class SoftButton: UIButton {
    let surface = SoftBackground()

    var style = KeyStyle.letter(.light) {
        didSet {
            surface.style = style
            tintColor = style.ink
            setTitleColor(style.ink, for: .normal)
        }
    }

    override init(frame: CGRect) {
        super.init(frame: frame)
        insertSubview(surface, at: 0)
        // The surface shows the press; the icon stays as it is.
        adjustsImageWhenHighlighted = false
    }

    /// nil: round (a circle or a capsule).
    convenience init(cornerRadius: CGFloat?) {
        self.init(frame: .zero)
        surface.cornerRadius = cornerRadius
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    override var isHighlighted: Bool {
        didSet {
            guard isHighlighted != oldValue else { return }
            surface.isPressed = isHighlighted
            springPress(isHighlighted)
        }
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        surface.frame = bounds
        sendSubviewToBack(surface)
    }
}

extension UIView {
    /// Down at once, back up with a small spring (`settle`: quickly, without the spring, for the
    /// keys). Off with Reduce Motion.
    func springPress(_ down: Bool, scale: CGFloat = 0.95, settle: Bool = false) {
        if UIAccessibility.isReduceMotionEnabled { return }
        if down {
            UIView.animate(withDuration: 0.07, delay: 0, options: [.beginFromCurrentState, .allowUserInteraction]) {
                self.transform = CGAffineTransform(scaleX: scale, y: scale)
            }
        } else if settle {
            UIView.animate(withDuration: 0.12, delay: 0, options: [.beginFromCurrentState, .allowUserInteraction, .curveEaseOut]) {
                self.transform = .identity
            }
        } else {
            UIView.animate(withDuration: 0.32, delay: 0, usingSpringWithDamping: 0.5, initialSpringVelocity: 0, options: [.beginFromCurrentState, .allowUserInteraction]) {
                self.transform = .identity
            }
        }
    }
}

extension UIFont {
    /// The rounded system font, as in the app.
    static func flittry(_ size: CGFloat, _ weight: UIFont.Weight) -> UIFont {
        let base = UIFont.systemFont(ofSize: size, weight: weight)
        return base.fontDescriptor.withDesign(.rounded).map { UIFont(descriptor: $0, size: size) } ?? base
    }
}

extension UIColor {
    /// This color moved `amount` (0…1) toward `other`.
    func mixed(with other: UIColor, _ amount: CGFloat) -> UIColor {
        var (r1, g1, b1, a1): (CGFloat, CGFloat, CGFloat, CGFloat) = (0, 0, 0, 0)
        var (r2, g2, b2, a2): (CGFloat, CGFloat, CGFloat, CGFloat) = (0, 0, 0, 0)
        getRed(&r1, green: &g1, blue: &b1, alpha: &a1)
        other.getRed(&r2, green: &g2, blue: &b2, alpha: &a2)
        return UIColor(red: r1 + (r2 - r1) * amount, green: g1 + (g2 - g1) * amount, blue: b1 + (b2 - b1) * amount, alpha: a1 + (a2 - a1) * amount)
    }
}

extension SoftButton {
    /// Turns the button into "Get Flittry Plus" (`on`): royal purple, a gold border, shine and glow,
    /// a gold crown and bold white text. Off: back to `normal`, with `symbol` (nil: no icon).
    func showPlus(_ on: Bool, theme: KeyboardTheme, normal: KeyStyle, symbol: String?, font: UIFont) {
        style = on ? .plus(theme) : normal
        surface.border = on ? theme.gold : nil
        surface.shadowRadius = on ? 7 : 1.5
        surface.shadowOffset = on ? 2 : 1.5
        let config = UIImage.SymbolConfiguration(pointSize: font.pointSize - 1, weight: on ? .bold : .semibold)
        if on {
            setImage(UIImage(systemName: "crown.fill", withConfiguration: config)?.withTintColor(theme.gold, renderingMode: .alwaysOriginal), for: .normal)
        } else {
            setImage(symbol.flatMap { UIImage(systemName: $0, withConfiguration: config) }, for: .normal)
        }
        titleLabel?.font = on ? .flittry(font.pointSize, .bold) : font
    }
}

/// Over a panel's buttons when the feature needs Flittry Plus: the buttons stay in place, blurred and
/// unusable, and "Get Flittry Plus" (purple and gold) sits in the middle. Shown by the panel, which
/// lays it out over its button rows.
final class PlusGate: UIView {
    var onTap: (() -> Void)?
    private let blur = UIVisualEffectView(effect: UIBlurEffect(style: .systemUltraThinMaterial))
    private let button = SoftButton(cornerRadius: 16)
    private var buttonHeight: CGFloat = 44

    override init(frame: CGRect) {
        super.init(frame: frame)
        blur.layer.cornerRadius = 14
        blur.layer.cornerCurve = .continuous
        blur.clipsToBounds = true
        // The blur takes the touches, so nothing under it can be pressed.
        blur.isUserInteractionEnabled = true
        addSubview(blur)
        addSubview(button)
        button.addAction(UIAction { [weak self] _ in self?.onTap?() }, for: .touchUpInside)
        isHidden = true
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    func apply(theme: KeyboardTheme, title: String, rowHeight: CGFloat) {
        buttonHeight = rowHeight
        button.showPlus(true, theme: theme, normal: .plus(theme), symbol: nil, font: .flittry(16, .bold))
        button.setTitle(" " + title, for: .normal)
        button.accessibilityLabel = title
        setNeedsLayout()
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        blur.frame = bounds
        let width = min(bounds.width - 32, max(220, button.intrinsicContentSize.width + 56))
        let height = min(bounds.height - 8, max(44, buttonHeight + 4))
        button.frame = CGRect(x: (bounds.width - width) / 2, y: (bounds.height - height) / 2, width: width, height: height)
    }
}

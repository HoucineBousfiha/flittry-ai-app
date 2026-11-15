import UIKit

/// The tools behind the options button in the paste field. UI only for now: the AI ones come
/// with M5 (Rewrite / Shorten / Expand / Translate are Plus), Moods and Settings after.
enum KeyboardOption: CaseIterable {
    // In the order people reach for them (read like a page, mirrored in Arabic): fix what I
    // wrote, understand what I got, change the tone; then the two length tools side by side, and
    // Settings last, the corner the eye reaches last.
    case rewrite, translate, moods, shorten, expand, settings

    /// The 3D icon (Options.xcassets, from design/keybaord-options-icons via
    /// scripts/make-keyboard-option-icons.py). Nil only if the asset is missing: `symbol` then.
    var art: UIImage? {
        let name: String
        switch self {
        case .rewrite: name = "rewrite"
        case .translate: name = "translate"
        case .moods: name = "moods"
        case .shorten: name = "shorten"
        case .expand: name = "expand"
        case .settings: name = "settings"
        }
        return UIImage(named: "option-\(name)")
    }

    var symbol: UIImage? {
        let config = UIImage.SymbolConfiguration(pointSize: 17, weight: .semibold)
        func image(_ name: String, _ fallback: String) -> UIImage? {
            UIImage(systemName: name, withConfiguration: config) ?? UIImage(systemName: fallback, withConfiguration: config)
        }
        switch self {
        // Pencil on a page, iOS's "write" icon: it's about the user's own message (the violet
        // button in the paste field has the chat bubbles: replies to the message they got).
        case .rewrite: return image("square.and.pencil", "pencil")
        case .shorten: return image("arrow.down.right.and.arrow.up.left", "minus")
        case .expand: return image("arrow.up.left.and.arrow.down.right", "plus")
        case .translate: return image("translate", "globe")
        case .moods: return image("theatermasks", "face.smiling")
        case .settings: return image("gearshape", "gear")
        }
    }
}

/// Opened by the options button: the area under the paste field blurs (the keys or the replies
/// stay faintly visible), and the tools spring out of the button as a grid of soft tiles. A tap
/// on the blur, or on the button again, closes it.
final class OptionsPanel: UIView, UIGestureRecognizerDelegate {
    var onPick: ((KeyboardOption) -> Void)?
    var onDismiss: (() -> Void)?
    private(set) var isOpen = false

    private let blur = UIVisualEffectView(effect: nil)
    private var blurAnimator: UIViewPropertyAnimator?
    private let wash = UIView()
    private var tiles: [OptionTile] = []
    private var theme = KeyboardTheme.light
    private var isRTL = false
    /// Where the options button is, in this view: the tiles grow out of it.
    private var origin = CGPoint.zero

    override init(frame: CGRect) {
        super.init(frame: frame)
        isHidden = true
        blur.isUserInteractionEnabled = false
        wash.isUserInteractionEnabled = false
        // A light blur, like the mood picker: the keys stay faintly visible behind the tiles.
        let animator = UIViewPropertyAnimator(duration: 1, curve: .linear) { [blur] in blur.effect = UIBlurEffect(style: .regular) }
        animator.pausesOnCompletion = true
        animator.fractionComplete = 0.3
        blurAnimator = animator
        [blur, wash].forEach { addSubview($0) }
        tiles = KeyboardOption.allCases.map { option in
            let tile = OptionTile(option: option)
            tile.addAction(UIAction { [weak self] _ in
                UIImpactFeedbackGenerator(style: .light).impactOccurred(intensity: 0.6)
                self?.onPick?(option)
            }, for: .touchUpInside)
            addSubview(tile)
            return tile
        }
        let tap = UITapGestureRecognizer(target: self, action: #selector(backgroundTapped))
        tap.delegate = self
        addGestureRecognizer(tap)
        accessibilityViewIsModal = true
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    deinit { blurAnimator?.stopAnimation(true) }

    @objc private func backgroundTapped() { onDismiss?() }

    /// Only taps on the blur close it; a tile handles its own.
    func gestureRecognizer(_ gestureRecognizer: UIGestureRecognizer, shouldReceive touch: UITouch) -> Bool {
        !(touch.view is OptionTile)
    }

    func apply(theme: KeyboardTheme) {
        self.theme = theme
        let dark = theme.key == KeyboardTheme.dark.key
        wash.backgroundColor = theme.backgroundTop.withAlphaComponent(dark ? 0.45 : 0.4)
        tiles.forEach { $0.apply(theme: theme) }
    }

    func setNames(_ names: [KeyboardOption: String], rtl: Bool) {
        isRTL = rtl
        for tile in tiles { tile.title = names[tile.option] ?? "" }
        setNeedsLayout()
    }

    /// Opens from `point` (the options button's center, in this view's coordinates).
    func open(from point: CGPoint) {
        guard !isOpen else { return }
        isOpen = true
        origin = point
        isHidden = false
        layoutIfNeeded()
        let reduce = UIAccessibility.isReduceMotionEnabled
        blur.alpha = 0
        wash.alpha = 0
        UIView.animate(withDuration: reduce ? 0.15 : 0.22, delay: 0, options: [.curveEaseOut, .beginFromCurrentState]) {
            self.blur.alpha = 1
            self.wash.alpha = 1
        }
        // Each tile flies out of the button, the nearest first, and settles with a small spring.
        let ordered = tiles.sorted { distance($0.center) < distance($1.center) }
        for (i, tile) in ordered.enumerated() {
            tile.alpha = 0
            tile.transform = reduce ? .identity : collapsed(tile)
            UIView.animate(withDuration: reduce ? 0.15 : 0.5, delay: reduce ? 0 : 0.025 * Double(i), usingSpringWithDamping: 0.72, initialSpringVelocity: 0, options: [.allowUserInteraction, .beginFromCurrentState]) {
                tile.alpha = 1
                tile.transform = .identity
            }
        }
        UIAccessibility.post(notification: .screenChanged, argument: tiles.first)
    }

    func close(animated: Bool = true) {
        guard isOpen else { return }
        isOpen = false
        let reduce = UIAccessibility.isReduceMotionEnabled
        guard animated else { isHidden = true; return }
        UIView.animate(withDuration: reduce ? 0.12 : 0.18, delay: 0, options: [.curveEaseIn, .beginFromCurrentState]) {
            self.blur.alpha = 0
            self.wash.alpha = 0
            for tile in self.tiles {
                tile.alpha = 0
                if !reduce { tile.transform = self.collapsed(tile) }
            }
        } completion: { _ in
            if !self.isOpen { self.isHidden = true }
        }
    }

    /// The tile shrunk into the options button.
    private func collapsed(_ tile: UIView) -> CGAffineTransform {
        CGAffineTransform(translationX: origin.x - tile.center.x, y: origin.y - tile.center.y).scaledBy(x: 0.2, y: 0.2)
    }

    private func distance(_ p: CGPoint) -> CGFloat { hypot(p.x - origin.x, p.y - origin.y) }

    override func layoutSubviews() {
        super.layoutSubviews()
        blur.frame = bounds
        wash.frame = bounds
        // Three columns, two rows, filling the keys' area with room to breathe.
        let columns = 3
        let rows = (tiles.count + columns - 1) / columns
        let side: CGFloat = 10
        let gap: CGFloat = 10
        let top: CGFloat = 8
        let bottom: CGFloat = 10
        let w = (bounds.width - side * 2 - gap * CGFloat(columns - 1)) / CGFloat(columns)
        let h = min(96, (bounds.height - top - bottom - gap * CGFloat(rows - 1)) / CGFloat(rows))
        let usedHeight = h * CGFloat(rows) + gap * CGFloat(rows - 1)
        let y0 = top + max(0, (bounds.height - top - bottom - usedHeight) / 2)
        for (i, tile) in tiles.enumerated() {
            let column = i % columns
            let x = isRTL ? bounds.width - side - w - CGFloat(column) * (w + gap) : side + CGFloat(column) * (w + gap)
            // bounds + center: the tiles are transformed while they animate.
            tile.bounds = CGRect(x: 0, y: 0, width: w, height: h)
            tile.center = CGPoint(x: x + w / 2, y: y0 + CGFloat(i / columns) * (h + gap) + h / 2)
        }
    }
}

/// One tool: a soft white tile with its 3D icon and its name under it (the SF Symbol in an
/// indigo-tinted circle only if the icon is missing).
private final class OptionTile: UIControl {
    let option: KeyboardOption
    var title = "" { didSet { label.text = title; accessibilityLabel = title } }
    private let surface = SoftBackground()
    private let badge = UIView()
    private let icon = UIImageView()
    private let label = UILabel()

    init(option: KeyboardOption) {
        self.option = option
        super.init(frame: .zero)
        surface.cornerRadius = 18
        surface.shadowRadius = 4
        surface.shadowOffset = 2
        badge.layer.cornerCurve = .continuous
        icon.image = option.art ?? option.symbol
        icon.contentMode = option.art == nil ? .center : .scaleAspectFit
        badge.isHidden = option.art != nil
        label.font = .flittry(14, .semibold)
        label.textAlignment = .center
        label.adjustsFontSizeToFitWidth = true
        label.minimumScaleFactor = 0.75
        [surface, badge, icon, label].forEach { $0.isUserInteractionEnabled = false; addSubview($0) }
        isAccessibilityElement = true
        accessibilityTraits = .button
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    override var isHighlighted: Bool {
        didSet {
            guard isHighlighted != oldValue else { return }
            surface.isPressed = isHighlighted
            springPress(isHighlighted, scale: 0.94)
        }
    }

    func apply(theme: KeyboardTheme) {
        let dark = theme.key == KeyboardTheme.dark.key
        surface.style = .letter(theme)
        badge.backgroundColor = theme.accent.withAlphaComponent(dark ? 0.22 : 0.12)
        icon.tintColor = theme.accent
        label.textColor = theme.ink
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        surface.frame = bounds
        // The 3D icons carry their own color and depth: bigger, and no circle behind them.
        let size = option.art == nil ? min(40, bounds.height * 0.45) : min(52, bounds.height * 0.56)
        let labelH: CGFloat = 20
        let spacing: CGFloat = option.art == nil ? 6 : 2
        let top = (bounds.height - size - spacing - labelH) / 2
        badge.frame = CGRect(x: (bounds.width - size) / 2, y: top, width: size, height: size)
        badge.layer.cornerRadius = size / 2
        icon.frame = badge.frame
        label.frame = CGRect(x: 6, y: badge.frame.maxY + spacing, width: bounds.width - 12, height: labelH)
    }
}

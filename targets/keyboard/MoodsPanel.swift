import UIKit

/// The mood Flittry writes in: one of the five, or one of the user's own.
enum MoodChoice: Equatable {
    case flittry(Mood)
    case custom(String)
}

/// Moods, opened from the options grid, in the keys' place like the replies:
///
///   Moods                                   [⌨︎]
///   FLITTRY
///   [ Sweet ] [ Playful ] [ Sassy ] [ Chill ] [ Confident ]
///   YOUR MOODS
///   [ Date night ] [ Boss mode ] … [ + Create ]
///
/// The five in the brand order (Sassy in the center), then the account's own moods (made in the
/// app, shared through the App Group), then Create, which opens the app's creator. The mood in
/// use has an indigo ring and a ✓. Sassy is locked under 18, a custom mood is locked when Plus
/// ended: they stay visible, dimmed, with a lock, and say why when tapped.
final class MoodsPanel: UIView {
    var onPick: ((MoodChoice) -> Void)?
    /// A locked mood was tapped: the reason to show.
    var onLocked: ((String) -> Void)?
    var onCreate: (() -> Void)?
    var onClose: (() -> Void)?

    private let title = UILabel()
    private let close = SoftButton()
    private let scroll = UIScrollView()
    private let flittryLabel = UILabel()
    private let customLabel = UILabel()
    private var flittryCells: [MoodCell] = []
    private var customCells: [MoodCell] = []
    private let createCell = MoodCell()
    private var theme = KeyboardTheme.light
    private var strings = KeyboardStrings.en
    private var isRTL = false

    override init(frame: CGRect) {
        super.init(frame: frame)
        title.font = .flittry(16, .bold)
        close.setImage(UIImage(systemName: "keyboard.chevron.compact.down", withConfiguration: UIImage.SymbolConfiguration(pointSize: 15, weight: .semibold)), for: .normal)
        close.addAction(UIAction { [weak self] _ in self?.onClose?() }, for: .touchUpInside)
        for label in [flittryLabel, customLabel] {
            label.font = .flittry(11, .heavy)
            label.isAccessibilityElement = true
            label.accessibilityTraits = .header
        }
        scroll.showsVerticalScrollIndicator = false
        scroll.alwaysBounceVertical = false
        scroll.delaysContentTouches = false
        createCell.addAction(UIAction { [weak self] _ in self?.onCreate?() }, for: .touchUpInside)
        [flittryLabel, customLabel, createCell].forEach { scroll.addSubview($0) }
        [title, close, scroll].forEach { addSubview($0) }
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    func apply(theme: KeyboardTheme) {
        self.theme = theme
        title.textColor = theme.ink
        close.style = .function(theme)
        flittryLabel.textColor = theme.ink.withAlphaComponent(0.5)
        customLabel.textColor = theme.ink.withAlphaComponent(0.5)
        (flittryCells + customCells + [createCell]).forEach { $0.apply(theme: theme) }
    }

    /// Fills the panel: the five (with Sassy locked when `adult` is false) and the user's own.
    func show(custom: [SharedCustomMood], selected: MoodChoice, adult: Bool, appLanguage: String?, strings: KeyboardStrings) {
        self.strings = strings
        isRTL = strings.isRTL
        semanticContentAttribute = isRTL ? .forceRightToLeft : .forceLeftToRight
        title.text = strings.optionNames[.moods]
        title.textAlignment = isRTL ? .right : .left
        close.accessibilityLabel = strings.backToKeys
        flittryLabel.text = strings.flittryMoods.uppercased()
        customLabel.text = strings.yourMoods.uppercased()

        flittryCells.forEach { $0.removeFromSuperview() }
        flittryCells = Mood.allCases.map { mood in
            let cell = MoodCell()
            let locked = mood == .sassy && !adult
            cell.set(art: .flittry(mood), name: mood.name(in: appLanguage), selected: selected == .flittry(mood), locked: locked)
            cell.addAction(UIAction { [weak self] _ in
                guard let self else { return }
                if locked { self.onLocked?(self.strings.adultOnly) } else { self.onPick?(.flittry(mood)) }
            }, for: .touchUpInside)
            return cell
        }
        customCells.forEach { $0.removeFromSuperview() }
        customCells = custom.map { mood in
            let cell = MoodCell()
            cell.set(art: .custom(mood), name: mood.name, selected: selected == .custom(mood.id), locked: mood.isLocked)
            cell.addAction(UIAction { [weak self] _ in
                guard let self else { return }
                if mood.isLocked { self.onLocked?(self.strings.needsPlus) } else { self.onPick?(.custom(mood.id)) }
            }, for: .touchUpInside)
            return cell
        }
        createCell.setCreate(name: strings.createMood)
        (flittryCells + customCells).forEach { scroll.addSubview($0) }
        apply(theme: theme)
        scroll.contentOffset = .zero
        setNeedsLayout()
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        let side: CGFloat = 8
        let gap: CGFloat = 8
        let header: CGFloat = 34
        var closeFrame = CGRect(x: bounds.width - side - 30, y: 2, width: 30, height: 30)
        var titleFrame = CGRect(x: side + 4, y: 2, width: closeFrame.minX - side - 12, height: 30)
        if isRTL {
            closeFrame.origin.x = bounds.width - closeFrame.maxX
            titleFrame.origin.x = bounds.width - titleFrame.maxX
        }
        close.frame = closeFrame
        title.frame = titleFrame
        scroll.frame = CGRect(x: 0, y: header + 2, width: bounds.width, height: bounds.height - header - 2)

        // Five columns: the five Flittry moods fill one row exactly.
        let columns = 5
        let width = bounds.width - side * 2
        let w = (width - gap * CGFloat(columns - 1)) / CGFloat(columns)
        let h = min(82, w * 1.12)
        let labelH: CGFloat = 16
        func x(_ column: Int) -> CGFloat {
            isRTL ? bounds.width - side - w - CGFloat(column) * (w + gap) : side + CGFloat(column) * (w + gap)
        }
        var y: CGFloat = 0
        flittryLabel.frame = CGRect(x: side + 4, y: y, width: width - 8, height: labelH)
        flittryLabel.textAlignment = isRTL ? .right : .left
        y += labelH + 4
        for (i, cell) in flittryCells.enumerated() {
            cell.frame = CGRect(x: x(i), y: y, width: w, height: h)
        }
        y += h + 12
        customLabel.frame = CGRect(x: side + 4, y: y, width: width - 8, height: labelH)
        customLabel.textAlignment = isRTL ? .right : .left
        y += labelH + 4
        for (i, cell) in (customCells + [createCell]).enumerated() {
            cell.frame = CGRect(x: x(i % columns), y: y + CGFloat(i / columns) * (h + gap), width: w, height: h)
        }
        let rows = (customCells.count + 1 + columns - 1) / columns
        y += CGFloat(rows) * h + CGFloat(rows - 1) * gap + 10
        scroll.contentSize = CGSize(width: bounds.width, height: y)
    }
}

/// One mood: a soft tile with its mascot or face and its name. In use: an indigo ring and a ✓.
/// Locked: dimmed, with a lock. Create: a gray tile with a +.
private final class MoodCell: UIControl {
    private let surface = SoftBackground()
    private let art = UIImageView()
    private let label = UILabel()
    private let ring = CAShapeLayer()
    private let badge = UIImageView()
    private let plus = UIImageView()
    private var artScale: CGFloat = 1
    private var isChosen = false
    private var isLocked = false
    private var isCreate = false

    override init(frame: CGRect) {
        super.init(frame: frame)
        surface.cornerRadius = 16
        surface.shadowRadius = 3
        surface.shadowOffset = 2
        art.contentMode = .scaleAspectFit
        label.font = .flittry(12, .semibold)
        label.textAlignment = .center
        label.adjustsFontSizeToFitWidth = true
        label.minimumScaleFactor = 0.7
        ring.fillColor = nil
        ring.lineWidth = 2
        badge.contentMode = .center
        badge.layer.cornerRadius = 9
        badge.clipsToBounds = true
        plus.image = UIImage(systemName: "plus", withConfiguration: UIImage.SymbolConfiguration(pointSize: 18, weight: .bold))
        plus.contentMode = .center
        plus.isHidden = true
        [surface, art, plus, label, badge].forEach { $0.isUserInteractionEnabled = false; addSubview($0) }
        layer.addSublayer(ring)
        isAccessibilityElement = true
        accessibilityTraits = .button
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    override var isHighlighted: Bool {
        didSet {
            guard isHighlighted != oldValue else { return }
            surface.isPressed = isHighlighted
            springPress(isHighlighted, scale: 0.93)
        }
    }

    func set(art moodArt: MoodArt, name: String, selected: Bool, locked: Bool) {
        art.image = moodArt.image
        artScale = moodArt.scale
        label.text = name
        isChosen = selected
        isLocked = locked
        isCreate = false
        accessibilityLabel = name
        accessibilityTraits = selected ? [.button, .selected] : .button
        setNeedsLayout()
    }

    func setCreate(name: String) {
        art.image = nil
        label.text = name
        isChosen = false
        isLocked = false
        isCreate = true
        accessibilityLabel = name
        accessibilityTraits = .button
        setNeedsLayout()
    }

    private var theme = KeyboardTheme.light

    func apply(theme: KeyboardTheme) {
        self.theme = theme
        surface.style = isCreate ? .function(theme) : .letter(theme)
        label.textColor = theme.ink.withAlphaComponent(isLocked ? 0.45 : 1)
        art.alpha = isLocked ? 0.4 : 1
        plus.tintColor = theme.accent
        plus.isHidden = !isCreate
        ring.strokeColor = theme.accent.cgColor
        ring.isHidden = !isChosen
        let symbol = isChosen ? "checkmark" : isLocked ? "lock.fill" : nil
        badge.isHidden = symbol == nil
        badge.image = symbol.flatMap { UIImage(systemName: $0, withConfiguration: UIImage.SymbolConfiguration(pointSize: 9, weight: .heavy)) }
        badge.backgroundColor = isChosen ? theme.primaryTop : theme.functionKeyBottom
        badge.tintColor = isChosen ? theme.onPrimary : theme.ink
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        apply(theme: theme)
        surface.frame = bounds
        ring.frame = bounds
        ring.path = UIBezierPath(roundedRect: bounds.insetBy(dx: -2, dy: -2), cornerRadius: 18).cgPath
        let labelH: CGFloat = 16
        let box = min(bounds.width * 0.66, bounds.height - labelH - 12)
        let artCenter = CGPoint(x: bounds.midX, y: 6 + box / 2)
        let side = box * artScale
        art.bounds = CGRect(x: 0, y: 0, width: side, height: side)
        art.center = artCenter
        plus.frame = CGRect(x: artCenter.x - box / 2, y: artCenter.y - box / 2, width: box, height: box)
        label.frame = CGRect(x: 4, y: bounds.height - labelH - 6, width: bounds.width - 8, height: labelH)
        let rtl = superview?.superview?.semanticContentAttribute == .forceRightToLeft
        badge.frame = CGRect(x: rtl ? 5 : bounds.width - 23, y: 5, width: 18, height: 18)
    }
}

import UIKit

/// Moods panel → Order: which moods the space bar's slider shows, and in what order.
///
///   Space bar moods                 [Restore] [Done]
///   ON THE SPACE BAR · HOLD TO MOVE
///   [ 1 ] [ 2 ] [ 3 ] [ 4 ] [ 5 ]          ← tap: remove · hold and drag: move
///   TAP TO ADD
///   [ Sweet ] [ Date night ] …             ← scrolls sideways
///
/// Every change is saved at once (`onChange`); Restore goes back to the five Flittry moods in the
/// brand order. At most 5, at least 1.
final class SpaceBarEditor: UIView {
    var onChange: (([MoodChoice]) -> Void)?
    var onDone: (() -> Void)?
    /// A short note to show ("The space bar holds 5 moods…").
    var onNote: ((String) -> Void)?

    private let title = UILabel()
    private let restore = SoftButton(cornerRadius: nil)
    private let done = SoftButton(cornerRadius: nil)
    private let onBarLabel = UILabel()
    private let addLabel = UILabel()
    private let row = UIView()
    private var placeholders: [UIView] = []
    private var slots: [EditorTile] = []
    private let addScroll = UIScrollView()
    private var addTiles: [EditorTile] = []

    private var order: [MoodChoice] = []
    private var available: [MoodChoice] = []
    private var defaults: [MoodChoice] = []
    private var art: (MoodChoice) -> MoodArt = { _ in MoodArt(image: nil, scale: 1) }
    private var name: (MoodChoice) -> String = { _ in "" }
    private var strings = KeyboardStrings.en
    private var theme = KeyboardTheme.light
    private var isRTL = false
    /// The slot being dragged, and where the finger took it.
    private var dragging: EditorTile?
    private var dragStartX: CGFloat = 0

    override init(frame: CGRect) {
        super.init(frame: frame)
        title.font = .flittry(16, .bold)
        title.adjustsFontSizeToFitWidth = true
        title.minimumScaleFactor = 0.75
        for button in [restore, done] {
            button.titleLabel?.font = .flittry(14, .semibold)
            button.contentEdgeInsets = UIEdgeInsets(top: 0, left: 14, bottom: 0, right: 14)
        }
        restore.setImage(UIImage(systemName: "arrow.counterclockwise", withConfiguration: UIImage.SymbolConfiguration(pointSize: 12, weight: .bold)), for: .normal)
        restore.addAction(UIAction { [weak self] _ in self?.restoreDefaults() }, for: .touchUpInside)
        done.addAction(UIAction { [weak self] _ in self?.onDone?() }, for: .touchUpInside)
        for label in [onBarLabel, addLabel] {
            label.font = .flittry(11, .heavy)
            label.adjustsFontSizeToFitWidth = true
            label.minimumScaleFactor = 0.8
            label.accessibilityTraits = .header
        }
        placeholders = (0..<SpaceBarList.max).map { _ in
            let view = UIView()
            view.isUserInteractionEnabled = false
            view.layer.cornerRadius = 14
            view.layer.cornerCurve = .continuous
            view.layer.borderWidth = 1.5
            return view
        }
        placeholders.forEach { row.addSubview($0) }
        addScroll.showsHorizontalScrollIndicator = false
        addScroll.delaysContentTouches = false
        addScroll.alwaysBounceHorizontal = true
        [title, restore, done, onBarLabel, row, addLabel, addScroll].forEach { addSubview($0) }
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    func apply(theme: KeyboardTheme) {
        self.theme = theme
        title.textColor = theme.ink
        restore.style = .letter(theme)
        done.style = .primary(theme)
        onBarLabel.textColor = theme.ink.withAlphaComponent(0.5)
        addLabel.textColor = theme.ink.withAlphaComponent(0.5)
        // Empty places on the bar: a soft outline, like a slot waiting for a mood.
        placeholders.forEach {
            $0.layer.borderColor = theme.ink.withAlphaComponent(0.14).cgColor
            $0.backgroundColor = theme.ink.withAlphaComponent(0.03)
        }
        (slots + addTiles).forEach { $0.apply(theme: theme) }
    }

    /// `order`: the space bar now; `available`: every mood that can be used; `defaults`: Restore.
    func show(order: [MoodChoice], available: [MoodChoice], defaults: [MoodChoice], art: @escaping (MoodChoice) -> MoodArt, name: @escaping (MoodChoice) -> String, strings: KeyboardStrings) {
        self.order = Array(order.prefix(SpaceBarList.max))
        self.available = available
        self.defaults = defaults
        self.art = art
        self.name = name
        self.strings = strings
        isRTL = strings.isRTL
        title.text = strings.spaceBarTitle
        title.textAlignment = isRTL ? .right : .left
        restore.setTitle(" " + strings.restore, for: .normal)
        done.setTitle(strings.orderDone, for: .normal)
        onBarLabel.text = strings.onSpaceBar.uppercased()
        addLabel.text = strings.tapToAdd.uppercased()
        [onBarLabel, addLabel].forEach { $0.textAlignment = isRTL ? .right : .left }
        rebuild(animated: false)
    }

    // MARK: Changes

    private func add(_ choice: MoodChoice) {
        guard order.count < SpaceBarList.max else {
            UINotificationFeedbackGenerator().notificationOccurred(.warning)
            onNote?(strings.spaceBarFull)
            return
        }
        UIImpactFeedbackGenerator(style: .light).impactOccurred(intensity: 0.6)
        order.append(choice)
        changed()
    }

    private func remove(_ choice: MoodChoice) {
        guard order.count > 1 else {
            UINotificationFeedbackGenerator().notificationOccurred(.warning)
            onNote?(strings.keepOneMood)
            return
        }
        UIImpactFeedbackGenerator(style: .light).impactOccurred(intensity: 0.5)
        order.removeAll { $0 == choice }
        changed()
    }

    private func move(_ choice: MoodChoice, by step: Int) {
        guard let from = order.firstIndex(of: choice) else { return }
        let to = min(max(from + step, 0), order.count - 1)
        guard to != from else { return }
        order.insert(order.remove(at: from), at: to)
        UISelectionFeedbackGenerator().selectionChanged()
        changed()
    }

    private func restoreDefaults() {
        guard order != defaults else { return }
        UIImpactFeedbackGenerator(style: .medium).impactOccurred(intensity: 0.6)
        order = defaults
        changed()
    }

    private func changed() {
        onChange?(order)
        rebuild(animated: true)
    }

    // MARK: Tiles

    private func rebuild(animated: Bool) {
        let old = Dictionary(uniqueKeysWithValues: (slots + addTiles).map { ($0.choice, $0.convert($0.bounds, to: self)) })
        (slots + addTiles).forEach { $0.removeFromSuperview() }
        slots = order.map { choice in
            let tile = EditorTile(choice: choice, art: art(choice), name: name(choice), onBar: true)
            tile.accessibilityHint = strings.slotHint
            tile.addAction(UIAction { [weak self] _ in self?.remove(choice) }, for: .touchUpInside)
            let hold = UILongPressGestureRecognizer(target: self, action: #selector(drag(_:)))
            hold.minimumPressDuration = 0.2
            tile.addGestureRecognizer(hold)
            tile.accessibilityCustomActions = [
                UIAccessibilityCustomAction(name: strings.moveEarlier) { [weak self] _ in self?.move(choice, by: -1); return true },
                UIAccessibilityCustomAction(name: strings.moveLater) { [weak self] _ in self?.move(choice, by: 1); return true },
            ]
            row.addSubview(tile)
            return tile
        }
        addTiles = available.filter { !order.contains($0) }.map { choice in
            let tile = EditorTile(choice: choice, art: art(choice), name: name(choice), onBar: false)
            tile.addAction(UIAction { [weak self] _ in self?.add(choice) }, for: .touchUpInside)
            addScroll.addSubview(tile)
            return tile
        }
        apply(theme: theme)
        restore.isEnabled = order != defaults
        restore.alpha = restore.isEnabled ? 1 : 0.5
        setNeedsLayout()
        layoutIfNeeded()
        // Each mood glides from where it was (from the list to the bar, and back).
        guard animated, !UIAccessibility.isReduceMotionEnabled else { return }
        for tile in slots + addTiles {
            guard let was = old[tile.choice] else {
                tile.alpha = 0
                tile.transform = CGAffineTransform(scaleX: 0.6, y: 0.6)
                UIView.animate(withDuration: 0.35, delay: 0, usingSpringWithDamping: 0.7, initialSpringVelocity: 0) {
                    tile.alpha = 1
                    tile.transform = .identity
                }
                continue
            }
            let now = tile.convert(tile.bounds, to: self)
            tile.transform = CGAffineTransform(translationX: was.midX - now.midX, y: was.midY - now.midY)
            UIView.animate(withDuration: 0.4, delay: 0, usingSpringWithDamping: 0.78, initialSpringVelocity: 0, options: [.allowUserInteraction]) {
                tile.transform = .identity
            }
        }
    }

    /// Hold a mood on the bar and drag it along: the others make room.
    @objc private func drag(_ gesture: UILongPressGestureRecognizer) {
        guard let tile = gesture.view as? EditorTile else { return }
        let x = gesture.location(in: row).x
        switch gesture.state {
        case .began:
            dragging = tile
            dragStartX = x - tile.center.x
            row.bringSubviewToFront(tile)
            UIImpactFeedbackGenerator(style: .medium).impactOccurred(intensity: 0.7)
            UIView.animate(withDuration: 0.15) { tile.transform = CGAffineTransform(scaleX: 1.1, y: 1.1) }
        case .changed:
            tile.center.x = min(max(x - dragStartX, slotFrame(0).midX), slotFrame(SpaceBarList.max - 1).midX)
            // The place under it: nearest slot center among the moods on the bar.
            let target = (0..<order.count).min { abs(slotFrame($0).midX - tile.center.x) < abs(slotFrame($1).midX - tile.center.x) } ?? 0
            if let from = order.firstIndex(of: tile.choice), target != from {
                order.insert(order.remove(at: from), at: target)
                slots.insert(slots.remove(at: from), at: target)
                UISelectionFeedbackGenerator().selectionChanged()
                UIView.animate(withDuration: 0.22, delay: 0, options: [.beginFromCurrentState, .curveEaseOut]) {
                    for (i, other) in self.slots.enumerated() where other !== tile {
                        other.center = CGPoint(x: self.slotFrame(i).midX, y: self.slotFrame(i).midY)
                    }
                }
            }
        default:
            dragging = nil
            let index = order.firstIndex(of: tile.choice) ?? 0
            UIView.animate(withDuration: 0.3, delay: 0, usingSpringWithDamping: 0.7, initialSpringVelocity: 0) {
                tile.transform = .identity
                tile.center = CGPoint(x: self.slotFrame(index).midX, y: self.slotFrame(index).midY)
            }
            onChange?(order)
        }
    }

    // MARK: Layout

    private var tileSize: CGSize {
        let w = (bounds.width - 16 - 8 * CGFloat(SpaceBarList.max - 1)) / CGFloat(SpaceBarList.max)
        return CGSize(width: w, height: min(66, w * 0.95))
    }

    /// Place `i` on the bar, in the row's coordinates (first place on the right in Arabic).
    private func slotFrame(_ i: Int) -> CGRect {
        let size = tileSize
        let x = 8 + CGFloat(i) * (size.width + 8)
        return CGRect(x: isRTL ? row.bounds.width - x - size.width : x, y: 0, width: size.width, height: size.height)
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        let side: CGFloat = 8
        let header: CGFloat = 34
        let buttonH: CGFloat = 30
        let doneW = ceil(done.intrinsicContentSize.width)
        let restoreW = ceil(restore.intrinsicContentSize.width)
        var doneFrame = CGRect(x: bounds.width - side - doneW, y: 2, width: doneW, height: buttonH)
        var restoreFrame = CGRect(x: doneFrame.minX - 8 - restoreW, y: 2, width: restoreW, height: buttonH)
        var titleFrame = CGRect(x: side + 4, y: 2, width: restoreFrame.minX - side - 12, height: buttonH)
        if isRTL {
            let w = bounds.width
            func mirror(_ r: inout CGRect) { r.origin.x = w - r.maxX }
            mirror(&doneFrame); mirror(&restoreFrame); mirror(&titleFrame)
        }
        done.frame = doneFrame
        restore.frame = restoreFrame
        title.frame = titleFrame
        let size = tileSize
        var y = header + 4
        onBarLabel.frame = CGRect(x: side + 4, y: y, width: bounds.width - side * 2 - 8, height: 14)
        y += 18
        row.frame = CGRect(x: 0, y: y, width: bounds.width, height: size.height)
        for (i, placeholder) in placeholders.enumerated() { placeholder.frame = slotFrame(i) }
        for (i, tile) in slots.enumerated() where tile !== dragging {
            tile.bounds = CGRect(origin: .zero, size: size)
            tile.center = CGPoint(x: slotFrame(i).midX, y: slotFrame(i).midY)
        }
        y += size.height + 10
        addLabel.frame = CGRect(x: side + 4, y: y, width: bounds.width - side * 2 - 8, height: 14)
        y += 18
        addScroll.frame = CGRect(x: 0, y: y, width: bounds.width, height: min(size.height, bounds.height - y))
        let contentW = side * 2 + CGFloat(addTiles.count) * size.width + CGFloat(max(0, addTiles.count - 1)) * 8
        addScroll.contentSize = CGSize(width: max(contentW, bounds.width), height: addScroll.bounds.height)
        for (i, tile) in addTiles.enumerated() {
            let x = side + CGFloat(i) * (size.width + 8)
            tile.bounds = CGRect(origin: .zero, size: size)
            tile.center = CGPoint(x: (isRTL ? addScroll.contentSize.width - x - size.width : x) + size.width / 2, y: size.height / 2)
        }
        if isRTL, addScroll.contentOffset.x == 0, contentW > bounds.width {
            addScroll.contentOffset.x = addScroll.contentSize.width - bounds.width
        }
    }
}

/// A mood in the editor: its picture and name on a soft tile. On the bar it has a small ✕ (tap to
/// remove); in the list, a small + (tap to add).
private final class EditorTile: UIControl {
    let choice: MoodChoice
    private let surface = SoftBackground()
    private let art = UIImageView()
    private let label = UILabel()
    private let badge = UIImageView()
    private let artScale: CGFloat
    private let onBar: Bool

    init(choice: MoodChoice, art moodArt: MoodArt, name: String, onBar: Bool) {
        self.choice = choice
        self.onBar = onBar
        artScale = moodArt.scale
        super.init(frame: .zero)
        surface.cornerRadius = 14
        surface.shadowRadius = 3
        surface.shadowOffset = 2
        art.image = moodArt.image
        art.contentMode = .scaleAspectFit
        label.text = name
        label.font = .flittry(11, .semibold)
        label.textAlignment = .center
        label.adjustsFontSizeToFitWidth = true
        label.minimumScaleFactor = 0.7
        badge.image = UIImage(systemName: onBar ? "xmark" : "plus", withConfiguration: UIImage.SymbolConfiguration(pointSize: 7, weight: .heavy))
        badge.contentMode = .center
        badge.layer.cornerRadius = 8
        badge.clipsToBounds = true
        [surface, art, label, badge].forEach { $0.isUserInteractionEnabled = false; addSubview($0) }
        isAccessibilityElement = true
        accessibilityLabel = name
        accessibilityTraits = .button
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    override var isHighlighted: Bool {
        didSet {
            guard isHighlighted != oldValue else { return }
            surface.isPressed = isHighlighted
        }
    }

    func apply(theme: KeyboardTheme) {
        surface.style = onBar ? .letter(theme) : .function(theme)
        label.textColor = theme.ink
        // ✕ (remove) is red, like the app's delete color; + (add) is the accent.
        badge.backgroundColor = onBar ? UIColor(hex: 0xF2354B) : theme.primaryTop
        badge.tintColor = .white
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        surface.frame = bounds
        let labelH: CGFloat = 14
        let box = min(bounds.width * 0.6, bounds.height - labelH - 10)
        let side = box * artScale
        art.bounds = CGRect(x: 0, y: 0, width: side, height: side)
        art.center = CGPoint(x: bounds.midX, y: 5 + box / 2)
        label.frame = CGRect(x: 3, y: bounds.height - labelH - 4, width: bounds.width - 6, height: labelH)
        let rtl = effectiveUserInterfaceLayoutDirection == .rightToLeft
        badge.frame = CGRect(x: rtl ? 3 : bounds.width - 19, y: 3, width: 16, height: 16)
    }
}

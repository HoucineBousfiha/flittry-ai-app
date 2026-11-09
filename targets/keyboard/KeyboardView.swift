import UIKit

protocol KeyboardViewDelegate: AnyObject {
    func keyboardView(_ view: KeyboardView, insert text: String)
    func keyboardViewSpace(_ view: KeyboardView)
    func keyboardViewDelete(_ view: KeyboardView)
    func keyboardViewReturn(_ view: KeyboardView)
    func keyboardViewNextKeyboard(_ view: KeyboardView)
}

enum KeyKind: Equatable {
    case character(String)
    case shift, delete, space, returnKey
    /// Switches to a page: 123, #+= or ABC.
    case page(KeyboardPage)
    /// Shown instead of the emoji key on iPhones that need it (no system globe under the keyboard).
    case globe
    /// Placeholders from the design: the emoji keyboard comes with M4, the mood button with M5.
    case emoji, mic
}

enum KeyboardPage: Equatable {
    case letters, numbers, symbols
}

private enum ShiftState {
    case off, once, locked
}

/// The keys, drawn and laid out by hand so they match Apple's sizes, and one touch handler for the
/// whole keyboard: a tap in the gap between keys still hits the nearest key, and several fingers
/// can type at once.
final class KeyboardView: UIView {
    weak var delegate: KeyboardViewDelegate?

    var theme = KeyboardTheme.light { didSet { applyTheme() } }
    var returnTitle = "return" { didSet { if returnTitle != oldValue { rebuild() } } }
    var returnIsProminent = false { didSet { if returnIsProminent != oldValue { applyTheme() } } }
    var showsGlobe = false { didSet { if showsGlobe != oldValue { rebuild() } } }

    private var page = KeyboardPage.letters
    private var shift = ShiftState.off
    private var lastShiftTap = Date.distantPast

    private var keys: [KeyKind] = []
    private var keyViews: [KeyView] = []
    private let background = CAGradientLayer()
    private let popup = KeyPopupView()

    // Mood slider: hold the space bar (or slide on it), then slide between the moods.
    private let blur = UIVisualEffectView(effect: nil)
    private let moodBar = MoodBarView()
    private let moodName = UILabel()
    private var moodMode = false
    private var spaceTouch: ObjectIdentifier?
    private var spaceStartX: CGFloat = 0
    private var moodAtStart = Mood.center
    private var holdTimer: Timer?
    private let tick = UISelectionFeedbackGenerator()
    /// Finger travel (pt) to move to the next mood.
    private static let moodStep: CGFloat = 44
    private static let holdDelay: TimeInterval = 0.3
    private static let moodKey = "flittry.keyboardMood"
    /// The keyboard opens on the last mood used.
    private var currentMood: Int {
        get { (UserDefaults.standard.object(forKey: Self.moodKey) as? Int).map { min(max($0, 0), Mood.allCases.count - 1) } ?? Mood.center }
        set { UserDefaults.standard.set(newValue, forKey: Self.moodKey) }
    }

    /// Which key each finger is on.
    private var touchKeys: [ObjectIdentifier: Int] = [:]
    private var deleteTimer: Timer?
    private let haptics = UIImpactFeedbackGenerator(style: .light)

    // Sizes, in points (portrait iPhone).
    private static let keyHeight: CGFloat = 43
    private static let landscapeKeyHeight: CGFloat = 32
    private static let rowGap: CGFloat = 11
    private static let keyGap: CGFloat = 6
    private static let sideInset: CGFloat = 3
    private static let topInset: CGFloat = 8
    private static let bottomInset: CGFloat = 4

    static func height(landscape: Bool) -> CGFloat {
        let key = landscape ? landscapeKeyHeight : keyHeight
        let gap = landscape ? rowGap - 4 : rowGap
        return topInset + key * 4 + gap * 3 + bottomInset
    }

    override init(frame: CGRect) {
        super.init(frame: frame)
        layer.addSublayer(background)
        isMultipleTouchEnabled = true
        popup.isHidden = true
        blur.isUserInteractionEnabled = false
        blur.isHidden = true
        moodBar.alpha = 0
        moodName.alpha = 0
        moodName.textAlignment = .center
        moodName.font = .systemFont(ofSize: 20, weight: .bold).rounded
        rebuild()
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    // MARK: Keys

    private func rows() -> [[KeyKind]] {
        let chars: [String]
        switch page {
        case .letters: chars = ["qwertyuiop", "asdfghjkl", "zxcvbnm"]
        case .numbers: chars = ["1234567890", "-/:;()$&@\"", ".,?!'"]
        case .symbols: chars = ["[]{}#%^*+=", "_\\|~<>€£¥•", ".,?!'"]
        }
        let row = { (text: String) in text.map { KeyKind.character(String($0)) } }
        let thirdLeft: KeyKind = page == .letters ? .shift : .page(page == .numbers ? .symbols : .numbers)
        let bottomLeft: KeyKind = .page(page == .letters ? .numbers : .letters)
        return [
            row(chars[0]),
            row(chars[1]),
            [thirdLeft] + row(chars[2]) + [.delete],
            [bottomLeft, showsGlobe ? .globe : .emoji, .space, .returnKey, .mic],
        ]
    }

    private func rebuild() {
        keyViews.forEach { $0.removeFromSuperview() }
        keys = rows().flatMap { $0 }
        keyViews = keys.map { _ in KeyView() }
        keyViews.forEach { addSubview($0) }
        // Above the keys: the blur, the space bar again, the mood bar and its name, then the popup.
        [blur, moodBar, moodName, popup].forEach { addSubview($0) }
        if let space = keys.firstIndex(of: .space) { insertSubview(keyViews[space], aboveSubview: blur) }
        moodMode = false
        holdTimer?.invalidate()
        spaceTouch = nil
        touchKeys.removeAll()
        stopDeleteRepeat()
        applyTheme()
        setNeedsLayout()
    }

    private func title(for kind: KeyKind) -> String? {
        switch kind {
        case .character(let c): return shift == .off ? c : c.uppercased()
        case .returnKey: return returnTitle
        case .page(.letters): return "ABC"
        case .page(.numbers): return "123"
        case .page(.symbols): return "#+="
        default: return nil
        }
    }

    private func symbol(for kind: KeyKind) -> String? {
        switch kind {
        case .shift: return shift == .locked ? "capslock.fill" : shift == .once ? "shift.fill" : "shift"
        case .delete: return "delete.left"
        case .globe: return "globe"
        case .emoji: return "face.smiling"
        case .mic: return "mic"
        default: return nil
        }
    }

    private func isFunctionKey(_ kind: KeyKind) -> Bool {
        switch kind {
        case .character, .space: return false
        case .returnKey: return !returnIsProminent
        default: return true
        }
    }

    private func applyTheme() {
        background.colors = [theme.backgroundTop.cgColor, theme.backgroundBottom.cgColor]
        popup.apply(theme: theme)
        moodBar.apply(theme: theme)
        moodName.textColor = theme.ink
        for (i, kind) in keys.enumerated() {
            let view = keyViews[i]
            let prominent = kind == .returnKey && returnIsProminent
            view.configure(
                title: title(for: kind),
                symbol: symbol(for: kind),
                arrow: kind == .space,
                isCharacter: { if case .character = kind { return true } else { return false } }(),
                color: prominent ? theme.accent : isFunctionKey(kind) ? theme.functionKey : theme.key,
                pressedColor: prominent ? theme.accent.withAlphaComponent(0.8) : isFunctionKey(kind) ? theme.functionKeyPressed : theme.keyPressed,
                ink: prominent ? theme.onAccent : theme.ink,
                accent: theme.accent,
                shadow: theme.keyShadow
            )
            view.accessibilityLabel = accessibilityName(for: kind)
        }
    }

    private func accessibilityName(for kind: KeyKind) -> String {
        switch kind {
        case .character(let c): return shift == .off ? c : c.uppercased()
        case .shift: return "shift"
        case .delete: return "delete"
        case .space: return "space"
        case .returnKey: return returnTitle
        case .page(let p): return p == .letters ? "letters" : p == .numbers ? "numbers" : "symbols"
        case .globe: return "next keyboard"
        case .emoji: return "emoji"
        case .mic: return "moods"
        }
    }

    // MARK: Layout

    override func layoutSubviews() {
        super.layoutSubviews()
        background.frame = bounds
        blur.frame = bounds
        let landscape = bounds.width > 500
        let keyH = landscape ? Self.landscapeKeyHeight : Self.keyHeight
        let rowGap = landscape ? Self.rowGap - 4 : Self.rowGap
        let gap = Self.keyGap
        let inner = bounds.width - Self.sideInset * 2
        let keyW = (inner - gap * 9) / 10
        let allRows = rows()
        var index = 0

        for (r, row) in allRows.enumerated() {
            let y = Self.topInset + CGFloat(r) * (keyH + rowGap)
            var widths: [CGFloat]
            switch r {
            case 0, 1:
                widths = Array(repeating: keyW, count: row.count)
            case 2:
                let side = keyW * 1.3
                let middle = row.count - 2
                let room = inner - side * 2 - keyW * 0.4 - gap * CGFloat(middle + 1)
                let width = page == .letters ? keyW : room / CGFloat(middle)
                widths = [side] + Array(repeating: width, count: middle) + [side]
            default:
                let fixed: [CGFloat] = [keyW * 1.25, keyW * 1.2, 0, keyW * 1.9, keyW * 0.9]
                let space = inner - fixed.reduce(0, +) - gap * 4
                widths = fixed.enumerated().map { $0.offset == 2 ? space : $0.element }
            }
            let total = widths.reduce(0, +) + gap * CGFloat(widths.count - 1) + (r == 2 ? keyW * 0.4 : 0)
            var x = Self.sideInset + (inner - total) / 2
            for (k, width) in widths.enumerated() {
                keyViews[index].frame = CGRect(x: x, y: y, width: width, height: keyH)
                x += width + gap
                // A little extra room after shift and before delete.
                if r == 2, k == 0 || k == widths.count - 2 { x += keyW * 0.2 }
                index += 1
            }
        }

        if let space = keys.firstIndex(of: .space) {
            let spaceY = keyViews[space].frame.minY
            let barH = min(82, spaceY - 40)
            moodBar.frame = CGRect(x: Self.sideInset + 3, y: spaceY - 34 - barH, width: inner - 6, height: barH)
            moodName.frame = CGRect(x: 0, y: spaceY - 31, width: bounds.width, height: 26)
        }
    }

    // MARK: Touches

    /// The key under a finger: the one containing it (gaps included), else the nearest.
    private func keyIndex(at point: CGPoint) -> Int? {
        let halfGap = Self.keyGap / 2
        if let hit = keyViews.firstIndex(where: { $0.frame.insetBy(dx: -halfGap, dy: -Self.rowGap / 2).contains(point) }) {
            return hit
        }
        guard bounds.contains(point) else { return nil }
        return keyViews.indices.min { distance(point, keyViews[$0].frame) < distance(point, keyViews[$1].frame) }
    }

    private func distance(_ p: CGPoint, _ r: CGRect) -> CGFloat {
        let dx = max(r.minX - p.x, 0, p.x - r.maxX)
        let dy = max(r.minY - p.y, 0, p.y - r.maxY)
        return dx * dx + dy * dy
    }

    override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent?) {
        for touch in touches {
            let point = touch.location(in: self)
            guard let i = keyIndex(at: point) else { continue }
            touchKeys[ObjectIdentifier(touch)] = i
            if keys[i] == .space, spaceTouch == nil {
                spaceTouch = ObjectIdentifier(touch)
                spaceStartX = point.x
                holdTimer?.invalidate()
                holdTimer = Timer.scheduledTimer(withTimeInterval: Self.holdDelay, repeats: false) { [weak self] _ in self?.startMoodMode() }
            }
            press(i)
        }
    }

    override func touchesMoved(_ touches: Set<UITouch>, with event: UIEvent?) {
        // A finger sliding over the letters moves to the key under it, as on Apple's keyboard.
        for touch in touches {
            let id = ObjectIdentifier(touch)
            if id == spaceTouch {
                let dx = touch.location(in: self).x - spaceStartX
                if !moodMode, abs(dx) > 12 { startMoodMode() }
                if moodMode { slideMood(by: dx) }
                continue
            }
            guard let current = touchKeys[id], case .character = keys[current],
                  let next = keyIndex(at: touch.location(in: self)), next != current, case .character = keys[next] else { continue }
            release(current, commit: false)
            touchKeys[id] = next
            press(next, feedback: false)
        }
    }

    override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent?) {
        for touch in touches {
            // A held or slid space bar picks a mood instead of typing a space.
            let wasSliding = endSpaceTouch(touch)
            if let i = touchKeys.removeValue(forKey: ObjectIdentifier(touch)) { release(i, commit: !wasSliding) }
        }
    }

    override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent?) {
        for touch in touches {
            _ = endSpaceTouch(touch)
            if let i = touchKeys.removeValue(forKey: ObjectIdentifier(touch)) { release(i, commit: false) }
        }
    }

    // MARK: Mood slider

    /// Ends the space bar touch; true if it was choosing a mood.
    private func endSpaceTouch(_ touch: UITouch) -> Bool {
        guard ObjectIdentifier(touch) == spaceTouch else { return false }
        spaceTouch = nil
        holdTimer?.invalidate()
        guard moodMode else { return false }
        stopMoodMode()
        return true
    }

    private func startMoodMode() {
        guard !moodMode, spaceTouch != nil else { return }
        moodMode = true
        popup.isHidden = true
        moodAtStart = currentMood
        moodBar.select(moodAtStart, animated: false)
        moodName.text = Mood.allCases[moodAtStart].name
        tick.prepare()
        haptics.impactOccurred(intensity: 0.7)
        if let space = keys.firstIndex(of: .space) { keyViews[space].isActive = true }
        blur.isHidden = false
        moodBar.transform = CGAffineTransform(translationX: 0, y: 10).scaledBy(x: 0.94, y: 0.94)
        UIView.animate(withDuration: 0.2, delay: 0, options: [.curveEaseOut, .beginFromCurrentState]) {
            self.blur.effect = UIBlurEffect(style: .systemUltraThinMaterial)
            self.moodBar.alpha = 1
            self.moodBar.transform = .identity
            self.moodName.alpha = 1
        }
    }

    private func slideMood(by dx: CGFloat) {
        let index = min(Mood.allCases.count - 1, max(0, moodAtStart + Int((dx / Self.moodStep).rounded())))
        guard index != moodBar.selected else { return }
        moodBar.select(index, animated: true)
        moodName.text = Mood.allCases[index].name
        tick.selectionChanged()
        tick.prepare()
    }

    private func stopMoodMode() {
        moodMode = false
        currentMood = moodBar.selected
        if let space = keys.firstIndex(of: .space) { keyViews[space].isActive = false }
        UIView.animate(withDuration: 0.22, delay: 0, options: [.curveEaseOut, .beginFromCurrentState]) {
            self.blur.effect = nil
            self.moodBar.alpha = 0
            self.moodBar.transform = CGAffineTransform(translationX: 0, y: 10).scaledBy(x: 0.94, y: 0.94)
            self.moodName.alpha = 0
        } completion: { _ in
            if !self.moodMode { self.blur.isHidden = true }
        }
    }

    private func press(_ i: Int, feedback: Bool = true) {
        guard i < keys.count else { return }
        let kind = keys[i]
        keyViews[i].isPressed = true
        if feedback {
            UIDevice.current.playInputClick()
            haptics.impactOccurred(intensity: 0.5)
        }
        switch kind {
        case .character:
            popup.show(text: title(for: kind) ?? "", above: keyViews[i].frame, in: bounds)
        case .delete:
            delegate?.keyboardViewDelete(self)
            startDeleteRepeat()
        case .shift:
            tapShift()
        default:
            break
        }
    }

    private func release(_ i: Int, commit: Bool) {
        guard i < keys.count else { return }
        let kind = keys[i]
        keyViews[i].isPressed = false
        if case .character = kind { popup.isHidden = true }
        if kind == .delete { stopDeleteRepeat() }
        guard commit else { return }

        switch kind {
        case .character:
            let text = title(for: kind) ?? ""
            delegate?.keyboardView(self, insert: text)
            if shift == .once { setShift(.off) }
            // After an apostrophe on the 123 page, back to letters (like Apple's keyboard).
            if page != .letters, text == "'" { setPage(.letters) }
        case .space:
            delegate?.keyboardViewSpace(self)
            if page != .letters { setPage(.letters) }
        case .returnKey:
            delegate?.keyboardViewReturn(self)
        case .page(let p):
            setPage(p)
        case .globe:
            delegate?.keyboardViewNextKeyboard(self)
        case .shift, .delete, .emoji, .mic:
            break
        }
    }

    // MARK: Shift, pages, delete

    private func tapShift() {
        let now = Date()
        if now.timeIntervalSince(lastShiftTap) < 0.35, shift == .once {
            setShift(.locked)
        } else {
            setShift(shift == .off ? .once : .off)
        }
        lastShiftTap = now
    }

    private func setShift(_ state: ShiftState) {
        guard state != shift else { return }
        shift = state
        applyTheme()
    }

    /// Capitals at the start of a sentence; never undoes caps lock.
    func setAutoShift(_ on: Bool) {
        guard shift != .locked, page == .letters else { return }
        setShift(on ? .once : .off)
    }

    private func setPage(_ next: KeyboardPage) {
        guard next != page else { return }
        page = next
        if next != .letters { shift = .off }
        rebuild()
    }

    private func startDeleteRepeat() {
        stopDeleteRepeat()
        deleteTimer = Timer.scheduledTimer(withTimeInterval: 0.45, repeats: false) { [weak self] _ in
            guard let self else { return }
            self.deleteTimer = Timer.scheduledTimer(withTimeInterval: 0.09, repeats: true) { [weak self] _ in
                guard let self else { return }
                self.delegate?.keyboardViewDelete(self)
            }
        }
    }

    private func stopDeleteRepeat() {
        deleteTimer?.invalidate()
        deleteTimer = nil
    }
}

// MARK: - Key

/// One key: a rounded rect with a label, an SF Symbol, or the mood-slider arrow (space bar).
final class KeyView: UIView {
    private let label = UILabel()
    private let icon = UIImageView()
    private let arrow = SpaceArrowView()
    private var color = UIColor.white
    private var pressedColor = UIColor.lightGray

    var isPressed = false { didSet { backgroundColor = isPressed ? pressedColor : color } }
    /// The space bar while choosing a mood: outlined and glowing in the accent color.
    var isActive = false {
        didSet {
            layer.borderWidth = isActive ? 1.5 : 0
            layer.shadowRadius = isActive ? 7 : 0
            layer.shadowOffset = isActive ? .zero : CGSize(width: 0, height: 1)
            layer.shadowColor = (isActive ? accentColor : shadowColor).cgColor
            layer.shadowOpacity = isActive ? 0.55 : 1
        }
    }
    private var accentColor = UIColor.purple
    private var shadowColor = UIColor.gray

    override init(frame: CGRect) {
        super.init(frame: frame)
        isUserInteractionEnabled = false
        isAccessibilityElement = true
        accessibilityTraits = .keyboardKey
        layer.cornerRadius = 8
        layer.cornerCurve = .continuous
        layer.shadowOffset = CGSize(width: 0, height: 1)
        layer.shadowRadius = 0
        layer.shadowOpacity = 1
        label.textAlignment = .center
        label.adjustsFontSizeToFitWidth = true
        label.minimumScaleFactor = 0.6
        icon.contentMode = .center
        [label, icon, arrow].forEach { addSubview($0) }
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    func configure(title: String?, symbol: String?, arrow showArrow: Bool, isCharacter: Bool, color: UIColor, pressedColor: UIColor, ink: UIColor, accent: UIColor, shadow: UIColor) {
        self.color = color
        self.pressedColor = pressedColor
        accentColor = accent
        shadowColor = shadow
        layer.borderColor = accent.cgColor
        backgroundColor = isPressed ? pressedColor : color
        layer.shadowColor = (isActive ? accent : shadow).cgColor
        label.text = title
        label.textColor = ink
        label.font = isCharacter ? .systemFont(ofSize: 23, weight: .regular) : .systemFont(ofSize: 16, weight: .regular)
        label.isHidden = title == nil
        let config = UIImage.SymbolConfiguration(pointSize: 19, weight: .regular)
        icon.image = symbol.flatMap { UIImage(systemName: $0, withConfiguration: config) }
        icon.tintColor = ink
        icon.isHidden = symbol == nil
        arrow.isHidden = !showArrow
        arrow.color = accent
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        label.frame = bounds.insetBy(dx: 4, dy: 0)
        icon.frame = bounds
        arrow.frame = CGRect(x: bounds.width * 0.11, y: bounds.midY - 6, width: bounds.width * 0.78, height: 12)
        layer.shadowPath = UIBezierPath(roundedRect: bounds, cornerRadius: layer.cornerRadius).cgPath
    }
}

/// The double arrow on the space bar: hold and slide to switch moods (M5).
final class SpaceArrowView: UIView {
    var color = UIColor.purple { didSet { setNeedsDisplay() } }

    override init(frame: CGRect) {
        super.init(frame: frame)
        backgroundColor = .clear
        isOpaque = false
        contentMode = .redraw
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    override func draw(_ rect: CGRect) {
        let midY = bounds.midY
        let head: CGFloat = 9
        color.setFill()
        color.setStroke()
        let line = UIBezierPath()
        line.move(to: CGPoint(x: head - 1, y: midY))
        line.addLine(to: CGPoint(x: bounds.width - head + 1, y: midY))
        line.lineWidth = 2.5
        line.lineCapStyle = .round
        line.stroke()
        for left in [true, false] {
            let tip = left ? CGFloat(0) : bounds.width
            let base = left ? head : bounds.width - head
            let triangle = UIBezierPath()
            triangle.move(to: CGPoint(x: tip, y: midY))
            triangle.addLine(to: CGPoint(x: base, y: midY - 5))
            triangle.addLine(to: CGPoint(x: base, y: midY + 5))
            triangle.close()
            triangle.fill()
        }
    }
}

/// The bubble that shows the letter above the finger.
final class KeyPopupView: UIView {
    private let label = UILabel()

    override init(frame: CGRect) {
        super.init(frame: frame)
        isUserInteractionEnabled = false
        layer.cornerRadius = 10
        layer.cornerCurve = .continuous
        layer.shadowOffset = CGSize(width: 0, height: 2)
        layer.shadowRadius = 4
        layer.shadowOpacity = 0.25
        label.textAlignment = .center
        label.font = .systemFont(ofSize: 34, weight: .regular)
        addSubview(label)
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    func apply(theme: KeyboardTheme) {
        backgroundColor = theme.key
        label.textColor = theme.ink
        layer.shadowColor = theme.keyShadow.cgColor
    }

    /// Above the key; on the top row it stays inside the keyboard (iOS clips anything above it).
    func show(text: String, above key: CGRect, in bounds: CGRect) {
        label.text = text
        let width = key.width + 18
        let height = key.height + 38
        var x = key.midX - width / 2
        x = min(max(x, bounds.minX + 2), bounds.maxX - width - 2)
        let y = max(key.maxY - height, bounds.minY)
        frame = CGRect(x: x, y: y, width: width, height: height)
        label.frame = CGRect(x: 0, y: 4, width: width, height: height * 0.55)
        superview?.bringSubviewToFront(self)
        isHidden = false
    }
}

private extension UIFont {
    /// The rounded design of the system font, like the app's titles.
    var rounded: UIFont {
        guard let descriptor = fontDescriptor.withDesign(.rounded) else { return self }
        return UIFont(descriptor: descriptor, size: pointSize)
    }
}

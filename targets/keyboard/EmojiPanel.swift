import UIKit

protocol EmojiPanelDelegate: AnyObject {
    func emojiPanel(_ panel: EmojiPanelView, insert emoji: String)
    func emojiPanelDelete(_ panel: EmojiPanelView)
    /// ABC: back to the letters.
    func emojiPanelShowLetters(_ panel: EmojiPanelView)
    /// The search field was tapped.
    func emojiPanelStartSearch(_ panel: EmojiPanelView)
}

/// The emoji keyboard, laid out like Apple's: a search field on top, the emojis in a grid that
/// scrolls sideways through the categories (Frequently Used first), and a bar with ABC, the
/// category icons and delete. Long-press an emoji with skin tones to pick one.
final class EmojiPanelView: UIView {
    weak var delegate: EmojiPanelDelegate?

    var theme = KeyboardTheme.light { didSet { applyTheme() } }
    var strings = KeyboardStrings.en { didSet { if strings.code != oldValue.code { applyStrings() } } }

    private var sections: [EmojiCategory] = []
    private let searchPill = UIControl()
    private let searchSurface = SoftBackground()
    private let searchIcon = UIImageView()
    private let searchPlaceholder = UILabel()
    private let titleLabel = UILabel()
    private let layout = UICollectionViewFlowLayout()
    private lazy var grid = UICollectionView(frame: .zero, collectionViewLayout: layout)
    private let bar = UIView()
    private let lettersButton = UIButton(type: .system)
    private let deleteButton = UIButton(type: .system)
    private var categoryButtons: [UIButton] = []
    private let categoryHighlight = UIView()
    private let tonePicker = TonePickerView()
    /// Two people (handshake, couples…): a tone for each, Apple's way; stays open until a pick.
    private let twoTonePicker = TwoTonePickerView()
    private var toneItem: EmojiItem?
    private var deleteTimer: Timer?
    private var currentSection = 0
    private let haptics = UIImpactFeedbackGenerator(style: .light)

    static let categoryIcons: [String: String] = [
        "recents": "clock", "people": "face.smiling", "nature": "pawprint", "food": "fork.knife",
        "activity": "soccerball", "travel": "car", "objects": "lightbulb", "symbols": "heart", "flags": "flag",
    ]

    private var landscape: Bool { bounds.width > 500 }

    override init(frame: CGRect) {
        super.init(frame: frame)
        searchSurface.cornerRadius = 12
        searchPill.addSubview(searchSurface)
        searchPill.addTarget(self, action: #selector(startSearch), for: .touchUpInside)
        searchPill.isAccessibilityElement = true
        searchPill.accessibilityTraits = .searchField
        searchIcon.image = UIImage(systemName: "magnifyingglass", withConfiguration: UIImage.SymbolConfiguration(pointSize: 14, weight: .medium))
        searchIcon.contentMode = .center
        searchIcon.isUserInteractionEnabled = false
        searchPlaceholder.font = .flittry(16, .medium)
        searchPlaceholder.isUserInteractionEnabled = false
        [searchIcon, searchPlaceholder].forEach { searchPill.addSubview($0) }

        titleLabel.font = .flittry(12, .bold)

        layout.scrollDirection = .horizontal
        layout.minimumLineSpacing = 0
        layout.minimumInteritemSpacing = 0
        grid.backgroundColor = .clear
        grid.showsHorizontalScrollIndicator = false
        grid.dataSource = self
        grid.delegate = self
        grid.register(EmojiCell.self, forCellWithReuseIdentifier: EmojiCell.id)
        grid.delaysContentTouches = false
        let hold = UILongPressGestureRecognizer(target: self, action: #selector(holdEmoji(_:)))
        hold.minimumPressDuration = 0.35
        grid.addGestureRecognizer(hold)

        lettersButton.titleLabel?.font = .flittry(16, .semibold)
        lettersButton.addTarget(self, action: #selector(showLetters), for: .touchUpInside)
        deleteButton.setImage(UIImage(systemName: "delete.left", withConfiguration: UIImage.SymbolConfiguration(pointSize: 18)), for: .normal)
        deleteButton.addTarget(self, action: #selector(deleteDown), for: .touchDown)
        deleteButton.addTarget(self, action: #selector(deleteUp), for: [.touchUpInside, .touchUpOutside, .touchCancel])
        categoryHighlight.layer.cornerRadius = 8
        categoryHighlight.layer.cornerCurve = .continuous
        bar.addSubview(categoryHighlight)
        [lettersButton, deleteButton].forEach { bar.addSubview($0) }

        tonePicker.isHidden = true
        twoTonePicker.isHidden = true
        twoTonePicker.onPick = { [weak self] item, emoji in
            guard let self else { return }
            EmojiData.shared.setPreferred(emoji, for: item)
            self.insert(emoji)
            self.grid.reloadData()
        }
        [searchPill, titleLabel, grid, bar, tonePicker, twoTonePicker].forEach { addSubview($0) }
        applyStrings()
        applyTheme()
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    /// Loads the list the first time, and refreshes Frequently Used each time the panel opens.
    func prepare() {
        EmojiData.shared.load { [weak self] in self?.reload() }
    }

    /// Lets go of its copy of the list (memory warning, panel hidden); `prepare` loads it again.
    func clear() {
        sections = []
        grid.reloadData()
    }

    private func reload() {
        let data = EmojiData.shared
        let recents = data.recents.compactMap { emoji in data.item(for: emoji).map { EmojiItem(emoji: emoji, names: $0.names, search: $0.search, tones: []) } }
        sections = (recents.isEmpty ? [] : [EmojiCategory(id: "recents", items: recents)]) + data.categories
        rebuildCategoryButtons()
        grid.reloadData()
        grid.layoutIfNeeded()
        grid.setContentOffset(CGPoint(x: -grid.adjustedContentInset.left, y: 0), animated: false)
        setCurrentSection(0, force: true)
    }

    // MARK: Layout

    override func layoutSubviews() {
        super.layoutSubviews()
        let w = bounds.width
        let side: CGFloat = 6
        let top: CGFloat = landscape ? 36 : 48
        let barH: CGFloat = landscape ? 34 : 42
        let pillH: CGFloat = landscape ? 28 : 36
        searchPill.frame = CGRect(x: side, y: (top - pillH) / 2 + 2, width: w - side * 2, height: pillH)
        searchSurface.frame = searchPill.bounds
        let rtl = strings.isRTL
        searchIcon.frame = CGRect(x: rtl ? searchPill.bounds.width - 32 : 4, y: 0, width: 28, height: pillH)
        searchPlaceholder.frame = CGRect(x: rtl ? 8 : 32, y: 0, width: searchPill.bounds.width - 40, height: pillH)
        searchPlaceholder.textAlignment = rtl ? .right : .left
        titleLabel.frame = CGRect(x: 12, y: top + 2, width: w - 24, height: 16)
        titleLabel.textAlignment = rtl ? .right : .left
        let gridTop = top + 20
        let gridH = bounds.height - gridTop - barH
        grid.frame = CGRect(x: 0, y: gridTop, width: w, height: max(0, gridH))
        let rows: CGFloat = landscape ? 3 : 4
        let cell = floor(max(0, gridH) / rows)
        if layout.itemSize.height != cell, cell > 0 {
            layout.itemSize = CGSize(width: cell + 2, height: cell)
            layout.sectionInset = UIEdgeInsets(top: 0, left: 8, bottom: 0, right: 8)
            layout.invalidateLayout()
        }
        bar.frame = CGRect(x: 0, y: bounds.height - barH, width: w, height: barH)
        twoTonePicker.frame = bounds
        layoutBar()
    }

    private func layoutBar() {
        let h = bar.bounds.height
        let w = bar.bounds.width
        let edge: CGFloat = 46
        let rtl = strings.isRTL
        lettersButton.frame = CGRect(x: rtl ? w - edge - 4 : 4, y: 0, width: edge, height: h)
        deleteButton.frame = CGRect(x: rtl ? 4 : w - edge - 4, y: 0, width: edge, height: h)
        let room = w - (edge + 8) * 2
        let count = CGFloat(max(1, categoryButtons.count))
        let step = room / count
        for (i, button) in categoryButtons.enumerated() {
            let slot = rtl ? Int(count) - 1 - i : i
            button.frame = CGRect(x: edge + 8 + CGFloat(slot) * step, y: 0, width: step, height: h)
        }
        placeHighlight(animated: false)
    }

    private func rebuildCategoryButtons() {
        categoryButtons.forEach { $0.removeFromSuperview() }
        categoryButtons = sections.enumerated().map { i, section in
            let button = UIButton(type: .system)
            let config = UIImage.SymbolConfiguration(pointSize: 15, weight: .medium)
            button.setImage(UIImage(systemName: Self.categoryIcons[section.id] ?? "circle", withConfiguration: config), for: .normal)
            button.tag = i
            button.accessibilityLabel = strings.categories[section.id]
            button.addTarget(self, action: #selector(jumpToCategory(_:)), for: .touchUpInside)
            bar.addSubview(button)
            return button
        }
        applyTheme()
        layoutBar()
    }

    private func setCurrentSection(_ section: Int, force: Bool = false) {
        guard force || section != currentSection, sections.indices.contains(section) else { return }
        currentSection = section
        titleLabel.text = (strings.categories[sections[section].id] ?? "").uppercased()
        placeHighlight(animated: !force)
    }

    private func placeHighlight(animated: Bool) {
        guard categoryButtons.indices.contains(currentSection) else { categoryHighlight.isHidden = true; return }
        categoryHighlight.isHidden = false
        let button = categoryButtons[currentSection]
        let size = min(button.frame.width, bar.bounds.height) - 6
        let frame = CGRect(x: button.frame.midX - size / 2, y: (bar.bounds.height - size) / 2, width: size, height: size)
        if animated {
            UIView.animate(withDuration: 0.18) { self.categoryHighlight.frame = frame }
        } else {
            categoryHighlight.frame = frame
        }
        for (i, b) in categoryButtons.enumerated() { b.tintColor = i == currentSection ? theme.ink : theme.ink.withAlphaComponent(0.5) }
    }

    // MARK: Theme and text

    private func applyTheme() {
        searchSurface.style = .letter(theme)
        searchIcon.tintColor = theme.ink.withAlphaComponent(0.5)
        searchPlaceholder.textColor = theme.ink.withAlphaComponent(0.45)
        titleLabel.textColor = theme.ink.withAlphaComponent(0.55)
        lettersButton.setTitleColor(theme.ink, for: .normal)
        deleteButton.tintColor = theme.ink
        categoryHighlight.backgroundColor = theme.functionKey
        tonePicker.apply(theme: theme)
        twoTonePicker.apply(theme: theme)
        placeHighlight(animated: false)
    }

    private func applyStrings() {
        searchPlaceholder.text = strings.searchEmoji
        searchPill.accessibilityLabel = strings.searchEmoji
        lettersButton.setTitle(strings.lettersKey, for: .normal)
        deleteButton.accessibilityLabel = strings.deleteKey
        let direction: UISemanticContentAttribute = strings.isRTL ? .forceRightToLeft : .forceLeftToRight
        semanticContentAttribute = direction
        grid.semanticContentAttribute = direction
        for (i, b) in categoryButtons.enumerated() where sections.indices.contains(i) { b.accessibilityLabel = strings.categories[sections[i].id] }
        if sections.indices.contains(currentSection) { titleLabel.text = (strings.categories[sections[currentSection].id] ?? "").uppercased() }
        grid.reloadData()
        setNeedsLayout()
    }

    // MARK: Actions

    @objc private func startSearch() { delegate?.emojiPanelStartSearch(self) }
    @objc private func showLetters() { delegate?.emojiPanelShowLetters(self) }

    @objc private func jumpToCategory(_ sender: UIButton) {
        let section = sender.tag
        guard sections.indices.contains(section), !sections[section].items.isEmpty else { return }
        // The section's first column at the leading edge (the right edge in Arabic).
        guard let first = layout.layoutAttributesForItem(at: IndexPath(item: 0, section: section)) else { return }
        let inset = layout.sectionInset.left
        let maxX = max(0, grid.contentSize.width - grid.bounds.width)
        let x = strings.isRTL ? first.frame.maxX + inset - grid.bounds.width : first.frame.minX - inset
        grid.setContentOffset(CGPoint(x: min(max(0, x), maxX), y: 0), animated: false)
        setCurrentSection(section)
    }

    /// Held delete repeats, like the letter keys.
    @objc private func deleteDown() {
        haptics.impactOccurred(intensity: 0.5)
        delegate?.emojiPanelDelete(self)
        deleteTimer?.invalidate()
        deleteTimer = Timer.scheduledTimer(withTimeInterval: 0.45, repeats: false) { [weak self] _ in
            self?.deleteTimer = Timer.scheduledTimer(withTimeInterval: 0.09, repeats: true) { [weak self] _ in
                guard let self else { return }
                self.delegate?.emojiPanelDelete(self)
            }
        }
    }

    @objc private func deleteUp() {
        deleteTimer?.invalidate()
        deleteTimer = nil
    }

    private func insert(_ emoji: String) {
        haptics.impactOccurred(intensity: 0.5)
        EmojiData.shared.addRecent(emoji)
        delegate?.emojiPanel(self, insert: emoji)
    }

    /// Long press: shows the skin tones above the emoji; slide to one and let go to type it.
    @objc private func holdEmoji(_ gesture: UILongPressGestureRecognizer) {
        let point = gesture.location(in: grid)
        switch gesture.state {
        case .began:
            guard let indexPath = grid.indexPathForItem(at: point), let cell = grid.cellForItem(at: indexPath) else { return }
            let item = sections[indexPath.section].items[indexPath.item]
            guard !item.tones.isEmpty else { return }
            if item.pairs.count == 25 {
                // Two people: the two-tone picker opens and stays until the user picks.
                haptics.impactOccurred(intensity: 0.6)
                twoTonePicker.show(item: item, selected: EmojiData.shared.preferred(item))
                bringSubviewToFront(twoTonePicker)
                return
            }
            toneItem = item
            haptics.impactOccurred(intensity: 0.6)
            let anchor = grid.convert(cell.frame, to: self)
            tonePicker.show(options: [item.emoji] + item.tones, selected: EmojiData.shared.preferred(item), above: anchor, in: bounds)
            bringSubviewToFront(tonePicker)
        case .changed:
            guard toneItem != nil else { return }
            tonePicker.select(at: gesture.location(in: tonePicker))
        case .ended:
            guard let item = toneItem else { return }
            if let choice = tonePicker.choice {
                EmojiData.shared.setPreferred(choice, for: item)
                insert(choice)
                grid.reloadData()
            }
            hideTones()
        default:
            hideTones()
        }
    }

    private func hideTones() {
        toneItem = nil
        tonePicker.isHidden = true
    }
}

extension EmojiPanelView: UICollectionViewDataSource, UICollectionViewDelegate {
    func numberOfSections(in collectionView: UICollectionView) -> Int { sections.count }

    func collectionView(_ collectionView: UICollectionView, numberOfItemsInSection section: Int) -> Int { sections[section].items.count }

    func collectionView(_ collectionView: UICollectionView, cellForItemAt indexPath: IndexPath) -> UICollectionViewCell {
        let cell = collectionView.dequeueReusableCell(withReuseIdentifier: EmojiCell.id, for: indexPath) as! EmojiCell
        let item = sections[indexPath.section].items[indexPath.item]
        // Frequently Used keeps the exact emoji typed; elsewhere, the user's skin tone.
        let shown = sections[indexPath.section].id == "recents" ? item.emoji : EmojiData.shared.preferred(item)
        cell.configure(emoji: shown, size: layout.itemSize.height, name: EmojiCell.name(of: item, language: strings.code))
        return cell
    }

    func collectionView(_ collectionView: UICollectionView, didSelectItemAt indexPath: IndexPath) {
        let section = sections[indexPath.section]
        let item = section.items[indexPath.item]
        insert(section.id == "recents" ? item.emoji : EmojiData.shared.preferred(item))
    }

    func scrollViewDidScroll(_ scrollView: UIScrollView) {
        // The category whose emojis fill the left side of the grid (the right side in Arabic).
        let edge = strings.isRTL ? scrollView.bounds.maxX - 30 : scrollView.bounds.minX + 30
        let probe = CGPoint(x: edge, y: grid.bounds.midY)
        if let indexPath = grid.indexPathForItem(at: probe) ?? grid.indexPathsForVisibleItems.min() {
            setCurrentSection(indexPath.section)
        }
    }
}

/// One emoji in the grid: drawn by iOS's emoji font.
final class EmojiCell: UICollectionViewCell {
    static let id = "EmojiCell"
    private let label = UILabel()

    override init(frame: CGRect) {
        super.init(frame: frame)
        label.textAlignment = .center
        contentView.addSubview(label)
        isAccessibilityElement = true
        accessibilityTraits = .keyboardKey
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    func configure(emoji: String, size: CGFloat, name: String) {
        label.text = emoji
        label.font = .systemFont(ofSize: max(20, size * 0.72))
        accessibilityLabel = name
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        label.frame = contentView.bounds
    }

    override var isHighlighted: Bool {
        didSet { label.transform = isHighlighted ? CGAffineTransform(scaleX: 1.18, y: 1.18) : .identity }
    }

    static func name(of item: EmojiItem, language: String) -> String {
        let index = ["en": 0, "fr": 1, "ar": 2][language] ?? 0
        return item.names.indices.contains(index) && !item.names[index].isEmpty ? item.names[index] : (item.names.first ?? item.emoji)
    }
}

/// The skin-tone bubble shown above a held emoji: the default yellow, then light to dark.
final class TonePickerView: UIView {
    private var labels: [UILabel] = []
    private let selection = UIView()
    private(set) var choice: String?
    private var options: [String] = []
    private static let cell: CGFloat = 42

    override init(frame: CGRect) {
        super.init(frame: frame)
        layer.cornerRadius = 12
        layer.cornerCurve = .continuous
        layer.shadowOffset = CGSize(width: 0, height: 2)
        layer.shadowRadius = 6
        layer.shadowOpacity = 1
        selection.layer.cornerRadius = 8
        selection.layer.cornerCurve = .continuous
        addSubview(selection)
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    func apply(theme: KeyboardTheme) {
        backgroundColor = theme.popup
        layer.shadowColor = theme.popupShadow.cgColor
        selection.backgroundColor = theme.accent.withAlphaComponent(0.25)
    }

    func show(options: [String], selected: String, above anchor: CGRect, in container: CGRect) {
        self.options = options
        labels.forEach { $0.removeFromSuperview() }
        labels = options.map { emoji in
            let label = UILabel()
            label.text = emoji
            label.font = .systemFont(ofSize: 30)
            label.textAlignment = .center
            addSubview(label)
            return label
        }
        let w = Self.cell * CGFloat(options.count) + 8
        let h = Self.cell + 8
        let x = min(max(4, anchor.midX - w / 2), container.width - w - 4)
        let y = max(2, anchor.minY - h - 4)
        frame = CGRect(x: x, y: y, width: w, height: h)
        for (i, label) in labels.enumerated() { label.frame = CGRect(x: 4 + CGFloat(i) * Self.cell, y: 4, width: Self.cell, height: Self.cell) }
        isHidden = false
        highlight(options.firstIndex(of: selected) ?? 0)
    }

    func select(at point: CGPoint) {
        let i = Int((point.x - 4) / Self.cell)
        highlight(min(max(0, i), options.count - 1))
    }

    private func highlight(_ i: Int) {
        guard labels.indices.contains(i) else { return }
        choice = options[i]
        selection.frame = labels[i].frame
    }
}

/// Two people with a tone each (🫱🏻‍🫲🏿, couples, holding hands), like Apple's keyboard: a card over
/// the emojis with the plain yellow one, a big preview, and a row of five tones for each person.
/// Tapping a tone changes the preview; tapping the preview (or the yellow one) types it; tapping
/// outside the card closes it.
final class TwoTonePickerView: UIView, UIGestureRecognizerDelegate {
    var onPick: ((EmojiItem, String) -> Void)?
    private let card = UIView()
    private let plain = UIButton(type: .custom)
    private let preview = UIButton(type: .custom)
    private let rows: [[UIButton]] = (0..<2).map { _ in (0..<5).map { _ in UIButton(type: .custom) } }
    private let marks = [UIView(), UIView()]
    private var item: EmojiItem?
    /// Person 1's tone and person 2's (0 light … 4 dark).
    private var a = 0
    private var b = 0

    override init(frame: CGRect) {
        super.init(frame: frame)
        backgroundColor = UIColor.black.withAlphaComponent(0.18)
        card.layer.cornerRadius = 16
        card.layer.cornerCurve = .continuous
        card.layer.shadowOffset = CGSize(width: 0, height: 4)
        card.layer.shadowRadius = 12
        card.layer.shadowOpacity = 1
        card.accessibilityViewIsModal = true
        addSubview(card)
        for mark in marks {
            mark.layer.cornerRadius = 10
            mark.layer.cornerCurve = .continuous
            mark.isUserInteractionEnabled = false
            card.addSubview(mark)
        }
        for button in [plain, preview] + rows.flatMap({ $0 }) {
            button.titleLabel?.font = .systemFont(ofSize: 30)
            card.addSubview(button)
        }
        preview.titleLabel?.font = .systemFont(ofSize: 46)
        plain.addAction(UIAction { [weak self] _ in self?.pick(plain: true) }, for: .touchUpInside)
        preview.addAction(UIAction { [weak self] _ in self?.pick(plain: false) }, for: .touchUpInside)
        for (row, buttons) in rows.enumerated() {
            for (i, button) in buttons.enumerated() {
                button.addAction(UIAction { [weak self] _ in self?.choose(row: row, tone: i) }, for: .touchUpInside)
            }
        }
        let outside = UITapGestureRecognizer(target: self, action: #selector(close))
        outside.delegate = self
        addGestureRecognizer(outside)
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    func apply(theme: KeyboardTheme) {
        card.backgroundColor = theme.popup
        card.layer.shadowColor = theme.popupShadow.cgColor
        marks.forEach { $0.backgroundColor = theme.accent.withAlphaComponent(0.25) }
    }

    /// Opens on `item`, starting from the version the user picked last (else both light).
    func show(item: EmojiItem, selected: String) {
        self.item = item
        if let index = item.pairs.firstIndex(of: selected) {
            a = index / 5
            b = index % 5
        } else if let tone = item.tones.firstIndex(of: selected) {
            a = tone
            b = tone
        } else {
            a = 0
            b = 0
        }
        plain.setTitle(item.emoji, for: .normal)
        plain.accessibilityLabel = item.emoji
        refresh()
        isHidden = false
        UIAccessibility.post(notification: .screenChanged, argument: preview)
    }

    private func refresh() {
        guard let item, item.pairs.count == 25 else { return }
        let current = item.pairs[a * 5 + b]
        preview.setTitle(current, for: .normal)
        preview.accessibilityLabel = current
        // Row 1 changes person 1 (keeping person 2), row 2 the other way round.
        for (i, button) in rows[0].enumerated() {
            let emoji = item.pairs[i * 5 + b]
            button.setTitle(emoji, for: .normal)
            button.accessibilityLabel = emoji
            button.accessibilityTraits = i == a ? [.button, .selected] : .button
        }
        for (i, button) in rows[1].enumerated() {
            let emoji = item.pairs[a * 5 + i]
            button.setTitle(emoji, for: .normal)
            button.accessibilityLabel = emoji
            button.accessibilityTraits = i == b ? [.button, .selected] : .button
        }
        setNeedsLayout()
    }

    private func choose(row: Int, tone: Int) {
        if row == 0 { a = tone } else { b = tone }
        UISelectionFeedbackGenerator().selectionChanged()
        refresh()
    }

    private func pick(plain: Bool) {
        guard let item, item.pairs.count == 25 else { return }
        onPick?(item, plain ? item.emoji : item.pairs[a * 5 + b])
        close()
    }

    @objc private func close() {
        isHidden = true
        item = nil
    }

    func gestureRecognizer(_ gestureRecognizer: UIGestureRecognizer, shouldReceive touch: UITouch) -> Bool {
        !card.frame.contains(touch.location(in: self))
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        let cell: CGFloat = 44
        let pad: CGFloat = 8
        let width = cell * 5 + pad * 2
        let height = pad + 56 + 6 + cell + 4 + cell + pad
        card.frame = CGRect(x: (bounds.width - width) / 2, y: max(4, (bounds.height - height) / 2 - 10), width: width, height: height)
        card.layer.shadowPath = UIBezierPath(roundedRect: card.bounds, cornerRadius: 16).cgPath
        plain.frame = CGRect(x: pad, y: pad + 6, width: cell, height: cell)
        preview.frame = CGRect(x: (width - 72) / 2, y: pad, width: 72, height: 56)
        for (row, buttons) in rows.enumerated() {
            let y = pad + 56 + 6 + CGFloat(row) * (cell + 4)
            for (i, button) in buttons.enumerated() { button.frame = CGRect(x: pad + CGFloat(i) * cell, y: y, width: cell, height: cell) }
        }
        marks[0].frame = rows[0][a].frame
        marks[1].frame = rows[1][b].frame
    }
}

// MARK: - Search (shown above the letter keys while searching)

/// The search field while searching, like Apple's: a pill with a magnifier, the query (typed with
/// Flittry's own keys), a blinking caret, and ✕ to clear once something is typed.
final class EmojiSearchBarView: UIView {
    var onClear: (() -> Void)?
    private let icon = UIImageView()
    private let label = UILabel()
    private let caret = UIView()
    private let close = UIButton(type: .system)
    private var placeholder = ""
    private var hasQuery = false
    private var isRTL = false
    private var theme = KeyboardTheme.light
    private let surface = SoftBackground()

    override init(frame: CGRect) {
        super.init(frame: frame)
        addSubview(surface)
        icon.image = UIImage(systemName: "magnifyingglass", withConfiguration: UIImage.SymbolConfiguration(pointSize: 18, weight: .regular))
        icon.contentMode = .center
        label.font = .flittry(19, .medium)
        caret.layer.cornerRadius = 1
        close.setImage(UIImage(systemName: "xmark.circle.fill", withConfiguration: UIImage.SymbolConfiguration(pointSize: 19)), for: .normal)
        close.isHidden = true
        close.addTarget(self, action: #selector(closeTapped), for: .touchUpInside)
        [icon, label, caret, close].forEach { addSubview($0) }
        isAccessibilityElement = false
        label.isAccessibilityElement = true
        label.accessibilityTraits = .searchField
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    func apply(theme: KeyboardTheme) {
        self.theme = theme
        surface.style = .letter(theme)
        icon.tintColor = theme.ink.withAlphaComponent(0.5)
        caret.backgroundColor = theme.accent
        close.tintColor = theme.ink.withAlphaComponent(0.4)
    }

    /// `placeholder`: what the empty field says (emoji search by default; Translate's language search).
    func set(query: String, strings: KeyboardStrings, placeholder: String? = nil) {
        self.placeholder = placeholder ?? strings.searchEmoji
        isRTL = strings.isRTL
        close.accessibilityLabel = strings.clear
        hasQuery = !query.isEmpty
        close.isHidden = !hasQuery
        label.text = query.isEmpty ? placeholder : query
        label.textColor = query.isEmpty ? theme.ink.withAlphaComponent(0.45) : theme.ink
        label.accessibilityValue = query
        label.accessibilityLabel = placeholder
        setNeedsLayout()
    }

    func startBlinking() {
        caret.layer.removeAllAnimations()
        let blink = CABasicAnimation(keyPath: "opacity")
        blink.fromValue = 1
        blink.toValue = 0
        blink.duration = 0.5
        blink.autoreverses = true
        blink.repeatCount = .infinity
        blink.timingFunction = CAMediaTimingFunction(name: .easeInEaseOut)
        caret.layer.add(blink, forKey: "blink")
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        let h = bounds.height
        let w = bounds.width
        surface.frame = bounds
        icon.frame = CGRect(x: isRTL ? w - 40 : 8, y: 0, width: 32, height: h)
        close.frame = CGRect(x: isRTL ? 4 : w - 42, y: 0, width: 38, height: h)
        let textX: CGFloat = isRTL ? 44 : 42
        let room = w - 42 - 44
        let typed = hasQuery
        let textW = min(room, label.intrinsicContentSize.width)
        label.textAlignment = isRTL ? .right : .left
        label.frame = CGRect(x: textX, y: 0, width: room, height: h)
        // The caret sits after the text typed (before the placeholder when empty).
        let caretX: CGFloat
        if isRTL {
            caretX = textX + room - (typed ? textW : 0) - 3
        } else {
            caretX = textX + (typed ? textW : 0) + 1
        }
        caret.frame = CGRect(x: caretX, y: h * 0.22, width: 2, height: h * 0.56)
    }

    @objc private func closeTapped() { onClear?() }
}

/// The row of results above the search field (Frequently Used while nothing is typed).
final class EmojiResultsView: UIView, UICollectionViewDataSource, UICollectionViewDelegate {
    var onPick: ((String) -> Void)?
    private var items: [String] = []
    private var names: [String] = []
    private let layout = UICollectionViewFlowLayout()
    private lazy var list = UICollectionView(frame: .zero, collectionViewLayout: layout)
    private let empty = UILabel()

    override init(frame: CGRect) {
        super.init(frame: frame)
        layout.scrollDirection = .horizontal
        layout.minimumLineSpacing = 0
        layout.sectionInset = UIEdgeInsets(top: 0, left: 8, bottom: 0, right: 8)
        list.backgroundColor = .clear
        list.showsHorizontalScrollIndicator = false
        list.dataSource = self
        list.delegate = self
        list.register(EmojiCell.self, forCellWithReuseIdentifier: EmojiCell.id)
        empty.font = .systemFont(ofSize: 14, weight: .medium)
        empty.textAlignment = .center
        empty.isHidden = true
        [list, empty].forEach { addSubview($0) }
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    func apply(theme: KeyboardTheme) {
        empty.textColor = theme.ink.withAlphaComponent(0.5)
    }

    func show(_ emojis: [String], names: [String], emptyText: String?, rtl: Bool) {
        items = emojis
        self.names = names
        empty.text = emptyText
        empty.isHidden = emptyText == nil
        list.semanticContentAttribute = rtl ? .forceRightToLeft : .forceLeftToRight
        list.reloadData()
        list.setContentOffset(.zero, animated: false)
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        list.frame = bounds
        empty.frame = bounds
        // Big emojis, about seven across, as in Apple's search results.
        let side = bounds.height
        if layout.itemSize.height != side, side > 0 {
            layout.itemSize = CGSize(width: (side * 1.17).rounded(), height: side)
            layout.invalidateLayout()
        }
    }

    func collectionView(_ collectionView: UICollectionView, numberOfItemsInSection section: Int) -> Int { items.count }

    func collectionView(_ collectionView: UICollectionView, cellForItemAt indexPath: IndexPath) -> UICollectionViewCell {
        let cell = collectionView.dequeueReusableCell(withReuseIdentifier: EmojiCell.id, for: indexPath) as! EmojiCell
        cell.configure(emoji: items[indexPath.item], size: layout.itemSize.height, name: names.indices.contains(indexPath.item) ? names[indexPath.item] : items[indexPath.item])
        return cell
    }

    func collectionView(_ collectionView: UICollectionView, didSelectItemAt indexPath: IndexPath) {
        onPick?(items[indexPath.item])
    }
}

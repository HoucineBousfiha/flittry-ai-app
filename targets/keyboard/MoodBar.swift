import UIKit

/// The five moods, in the order they are always shown (Sassy in the center, brand rule).
enum Mood: String, CaseIterable {
    case sweet, playful, sassy, chill, confident

    static let center = 2

    /// The mood's name in the app's language (from the shared settings), else the iPhone's
    /// language, else English.
    func name(in appLanguage: String?) -> String {
        let names: [String: [Mood: String]] = [
            "en": [.sweet: "Sweet", .playful: "Playful", .sassy: "Sassy", .chill: "Chill", .confident: "Confident"],
            "fr": [.sweet: "Tendre", .playful: "Espiègle", .sassy: "Rebelle", .chill: "Cool", .confident: "Confiant"],
            "ar": [.sweet: "لطيف", .playful: "مرح", .sassy: "جريء", .chill: "هادئ", .confident: "واثق"],
        ]
        let language = KeyboardStrings.language(appLanguage: appLanguage)
        return names[language]?[self] ?? rawValue.capitalized
    }
}

/// The glass bar of moods shown while the space bar is held (the user's space-bar moods, up to 5):
/// a rounded highlight glides to the selected mood, which is in color and a little bigger; the
/// others are gray.
final class MoodBarView: UIView {
    private let glass: UIVisualEffectView
    private let highlight = UIView()
    private var slots: [MoodSlot] = []
    private(set) var selected = Mood.center

    override init(frame: CGRect) {
        if #available(iOS 26.0, *) {
            glass = UIVisualEffectView(effect: UIGlassEffect())
        } else {
            glass = UIVisualEffectView(effect: UIBlurEffect(style: .systemThinMaterial))
        }
        super.init(frame: frame)
        isUserInteractionEnabled = false
        glass.layer.cornerRadius = 26
        glass.layer.cornerCurve = .continuous
        glass.clipsToBounds = true
        // Bigger mascots may run past the bar's edges: they are cut there, never drawn over the keys.
        clipsToBounds = true
        layer.cornerRadius = 26
        layer.cornerCurve = .continuous
        addSubview(glass)
        highlight.layer.cornerRadius = 20
        highlight.layer.cornerCurve = .continuous
        highlight.layer.borderWidth = 1.5
        highlight.layer.shadowOffset = CGSize(width: 0, height: 4)
        highlight.layer.shadowRadius = 7
        highlight.layer.shadowOpacity = 0.28
        addSubview(highlight)
        setMoods(Mood.allCases.map { MoodArt.flittry($0) })
    }

    /// The moods to show, in order (their pictures).
    func setMoods(_ arts: [MoodArt]) {
        slots.forEach { $0.removeFromSuperview() }
        slots = arts.map { MoodSlot(art: $0) }
        slots.forEach { addSubview($0) }
        selected = min(selected, max(0, slots.count - 1))
        setNeedsLayout()
    }

    var count: Int { slots.count }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    func apply(theme: KeyboardTheme) {
        highlight.backgroundColor = theme.key.withAlphaComponent(0.85)
        highlight.layer.borderColor = theme.accent.withAlphaComponent(0.6).cgColor
        highlight.layer.shadowColor = theme.accent.cgColor
        if #unavailable(iOS 26.0) {
            glass.layer.borderWidth = 1.5
            glass.layer.borderColor = UIColor.white.withAlphaComponent(theme.key == KeyboardTheme.light.key ? 0.95 : 0.18).cgColor
        }
    }

    /// Five fill the bar; fewer keep the same width, centered.
    private var slotWidth: CGFloat { (bounds.width - 12) / CGFloat(max(slots.count, SpaceBarList.max)) }
    private var firstX: CGFloat { bounds.midX - slotWidth * CGFloat(slots.count) / 2 }

    override func layoutSubviews() {
        super.layoutSubviews()
        glass.frame = bounds
        let w = slotWidth
        for (i, slot) in slots.enumerated() {
            slot.bounds = CGRect(x: 0, y: 0, width: w, height: bounds.height - 12)
            slot.center = CGPoint(x: firstX + w * (CGFloat(i) + 0.5), y: bounds.midY)
        }
        placeHighlight()
    }

    private func placeHighlight() {
        highlight.frame = CGRect(x: firstX + slotWidth * CGFloat(selected), y: 6, width: slotWidth, height: bounds.height - 12)
    }

    func select(_ index: Int, animated: Bool) {
        selected = index
        let changes = {
            self.placeHighlight()
            for (i, slot) in self.slots.enumerated() { slot.setSelected(i == index) }
        }
        if animated {
            UIView.animate(withDuration: 0.14, delay: 0, options: [.curveEaseOut, .beginFromCurrentState], animations: changes)
        } else {
            changes()
        }
    }
}

/// One mood in the bar: the gray picture, with the color one fading in (and growing) when selected.
private final class MoodSlot: UIView {
    private let gray = UIImageView()
    private let color = UIImageView()
    private let scale: CGFloat

    init(art: MoodArt) {
        scale = art.scale
        super.init(frame: .zero)
        gray.image = art.gray
        color.image = art.image
        [gray, color].forEach {
            $0.contentMode = .scaleAspectFit
            addSubview($0)
        }
        setSelected(false)
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    override func layoutSubviews() {
        super.layoutSubviews()
        // The images' ball fills 70% of the square (scripts/make-keyboard-mascots.py): a 56 pt ball,
        // big enough to recognize each mood even in gray. Edges past the bar are cut off on purpose.
        let side: CGFloat = 56 / 0.7 * scale
        let frame = CGRect(x: bounds.midX - side / 2, y: bounds.midY - side / 2, width: side, height: side)
        gray.frame = frame
        color.frame = frame
    }

    func setSelected(_ on: Bool) {
        color.alpha = on ? 1 : 0
        transform = on ? CGAffineTransform(scaleX: 1.12, y: 1.12) : .identity
    }
}

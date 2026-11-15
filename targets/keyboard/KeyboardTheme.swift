import UIKit

/// Flittry's colors for the keyboard, from the app theme (src/theme/index.ts). Light and dark.
struct KeyboardTheme {
    let backgroundTop: UIColor
    let backgroundBottom: UIColor
    /// Letter keys: a soft "puffy" fill, `key` at the top shading to `keyBottom`.
    let key: UIColor
    let keyBottom: UIColor
    let keyPressed: UIColor
    /// Shift, delete, 123, globe, emoji: gray, a step quieter than the letters.
    let functionKey: UIColor
    let functionKeyBottom: UIColor
    let functionKeyPressed: UIColor
    /// The light line along a key's top edge that makes it look raised.
    let keyHighlight: UIColor
    /// The return key: Flittry's indigo button gradient (primaryGradient in src/theme).
    let primaryTop: UIColor
    let primaryBottom: UIColor
    let onPrimary: UIColor
    /// Done / copied: a calm green, top to bottom.
    let successTop: UIColor
    let successBottom: UIColor
    /// Flittry Plus: a royal purple, top to bottom, and the gold of its crown, border and glow.
    /// Only on "Get Flittry Plus": the one place the keyboard uses gold.
    let plusTop: UIColor
    let plusBottom: UIColor
    let gold: UIColor
    let ink: UIColor
    let accent: UIColor
    let onAccent: UIColor
    let keyShadow: UIColor
    /// The letter bubble above a pressed key: lighter than the keys, like iOS.
    let popup: UIColor
    let popupShadow: UIColor
    /// The chosen mood's name on the space bar: the ink, faded to a quiet secondary gray.
    let spaceMoodAlpha: CGFloat

    // Unisex palette: cool slate neutrals (no gray or pink tint) and one accent, a deep
    // indigo close to Flittry’s violet. Color lives in the accent and the mascots only.
    static let light = KeyboardTheme(
        backgroundTop: UIColor(hex: 0xF2F3F6),
        backgroundBottom: UIColor(hex: 0xE5E7EC),
        key: UIColor(hex: 0xFFFFFF),
        keyBottom: UIColor(hex: 0xF5F6F8),
        keyPressed: UIColor(hex: 0xE2E4EA),
        functionKey: UIColor(hex: 0xD8DBE2),
        functionKeyBottom: UIColor(hex: 0xCCD0D8),
        functionKeyPressed: UIColor(hex: 0xFFFFFF),
        keyHighlight: UIColor.white,
        primaryTop: UIColor(hex: 0x5A55EE),
        primaryBottom: UIColor(hex: 0x4338CA),
        onPrimary: .white,
        successTop: UIColor(hex: 0x2FBF71),
        successBottom: UIColor(hex: 0x1F9D57),
        plusTop: UIColor(hex: 0x7C3AED),
        plusBottom: UIColor(hex: 0x5B21B6),
        gold: UIColor(hex: 0xF5B83D),
        ink: UIColor(hex: 0x1C1E26),
        accent: UIColor(hex: 0x4F46E5),
        onAccent: .white,
        keyShadow: UIColor(red: 28 / 255, green: 32 / 255, blue: 48 / 255, alpha: 0.22),
        popup: UIColor(hex: 0xFFFFFF),
        popupShadow: UIColor(red: 20 / 255, green: 24 / 255, blue: 40 / 255, alpha: 0.3),
        spaceMoodAlpha: 0.45
    )

    static let dark = KeyboardTheme(
        backgroundTop: UIColor(hex: 0x1D1F26),
        backgroundBottom: UIColor(hex: 0x14151A),
        key: UIColor(hex: 0x3A3D47),
        keyBottom: UIColor(hex: 0x30333C),
        keyPressed: UIColor(hex: 0x4D515D),
        functionKey: UIColor(hex: 0x2A2C34),
        functionKeyBottom: UIColor(hex: 0x23252C),
        functionKeyPressed: UIColor(hex: 0x3A3D47),
        keyHighlight: UIColor.white.withAlphaComponent(0.1),
        primaryTop: UIColor(hex: 0x6366F1),
        primaryBottom: UIColor(hex: 0x4F46E5),
        onPrimary: .white,
        successTop: UIColor(hex: 0x34C77B),
        successBottom: UIColor(hex: 0x22A762),
        plusTop: UIColor(hex: 0x8B5CF6),
        plusBottom: UIColor(hex: 0x6D28D9),
        gold: UIColor(hex: 0xFFD36B),
        ink: UIColor(hex: 0xF1F2F5),
        accent: UIColor(hex: 0x8B93F8),
        onAccent: UIColor(hex: 0x14151A),
        keyShadow: UIColor(white: 0, alpha: 0.5),
        popup: UIColor(hex: 0x4A4D59),
        popupShadow: UIColor(white: 0, alpha: 0.55),
        spaceMoodAlpha: 0.5
    )
}

extension UIColor {
    convenience init(hex: UInt32) {
        self.init(
            red: CGFloat((hex >> 16) & 0xFF) / 255,
            green: CGFloat((hex >> 8) & 0xFF) / 255,
            blue: CGFloat(hex & 0xFF) / 255,
            alpha: 1
        )
    }
}

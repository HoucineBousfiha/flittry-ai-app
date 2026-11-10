import UIKit

/// Flittry's colors for the keyboard, from the app theme (src/theme/index.ts). Light and dark.
struct KeyboardTheme {
    let backgroundTop: UIColor
    let backgroundBottom: UIColor
    let key: UIColor
    let keyPressed: UIColor
    let functionKey: UIColor
    let functionKeyPressed: UIColor
    let ink: UIColor
    let accent: UIColor
    let onAccent: UIColor
    let keyShadow: UIColor
    /// The letter bubble above a pressed key: lighter than the keys, like iOS.
    let popup: UIColor
    let popupShadow: UIColor
    /// The chosen mood's mascot behind the space bar: just visible, never in the way of typing.
    let spaceMascotAlpha: CGFloat

    static let light = KeyboardTheme(
        backgroundTop: UIColor(hex: 0xF3EDFF),
        backgroundBottom: UIColor(hex: 0xE8DFFF),
        key: UIColor(hex: 0xFFFFFF),
        keyPressed: UIColor(hex: 0xE4DEF5),
        functionKey: UIColor(hex: 0xD5D3E0),
        functionKeyPressed: UIColor(hex: 0xFFFFFF),
        ink: UIColor(hex: 0x2A1B5E),
        accent: UIColor(hex: 0x7A4DF0),
        onAccent: .white,
        keyShadow: UIColor(red: 120 / 255, green: 110 / 255, blue: 160 / 255, alpha: 0.35),
        popup: UIColor(hex: 0xFFFFFF),
        popupShadow: UIColor(red: 60 / 255, green: 40 / 255, blue: 120 / 255, alpha: 0.35),
        spaceMascotAlpha: 0.2
    )

    static let dark = KeyboardTheme(
        backgroundTop: UIColor(hex: 0x221845),
        backgroundBottom: UIColor(hex: 0x170D30),
        key: UIColor(hex: 0x3A2F63),
        keyPressed: UIColor(hex: 0x5A4D8C),
        functionKey: UIColor(hex: 0x2A2149),
        functionKeyPressed: UIColor(hex: 0x3A2F63),
        ink: UIColor(hex: 0xF3EFFF),
        accent: UIColor(hex: 0xB9A2FF),
        onAccent: UIColor(hex: 0x170D30),
        keyShadow: UIColor(white: 0, alpha: 0.4),
        popup: UIColor(hex: 0x5E5190),
        popupShadow: UIColor(white: 0, alpha: 0.55),
        spaceMascotAlpha: 0.26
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

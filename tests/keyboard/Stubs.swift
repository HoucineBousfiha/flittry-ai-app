// Stand-ins for the few keyboard types that live in UIKit files, so the plain logic compiles on
// the Mac. Must match the real ones (checked by `npm run test:keyboard`: see main.swift).

/// Same cases, same order, as `KeyboardOption` in targets/keyboard/OptionsPanel.swift.
enum KeyboardOption: CaseIterable {
    case rewrite, translate, moods, shorten, expand, settings
}

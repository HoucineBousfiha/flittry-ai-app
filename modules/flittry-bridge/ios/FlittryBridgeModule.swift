import ExpoModulesCore

/// The app's side of the bridge with the Flittry keyboard extension.
///
/// - Settings the keyboard needs (languages, default mood, 18+…) are written as one JSON string to
///   the shared App Group, under `flittry.settings`.
/// - The keyboard writes `flittry.keyboardStatus` there each time it opens (only possible with Full
///   Access, an iOS rule), which tells the app whether Full Access is on.
/// - The keyboard writes `flittry.spaceBarMoods` when the user reorders the space bar's moods there.
/// - The keyboard writes `flittry.aiConsentKeyboard` when the user agrees (or not) to the AI there.
/// - The keyboard writes `flittry.spiceKeyboard` when the user picks Sassy's spice there.
/// - Chat Memory's conversations live in `flittry.chatMemory` (JSON list), written by the keyboard
///   and by the app's Write sheet (`targets/keyboard/ChatMemory.swift`, `src/lib/chatMemoryStore.ts`).
/// - The guest token is shared through the Keychain (expo-secure-store with `accessGroup`), not here.
///
/// Keep the keys in step with `targets/keyboard/SharedStore.swift`.
public class FlittryBridgeModule: Module {
    /// `group.<app bundle id>`, the same in app.json and the keyboard target.
    private static var appGroup: String { "group.\(Bundle.main.bundleIdentifier ?? "")" }
    private static var keyboardBundleId: String { "\(Bundle.main.bundleIdentifier ?? "").keyboard" }
    private static let settingsKey = "flittry.settings"
    private static let statusKey = "flittry.keyboardStatus"
    /// The space bar's moods as last changed in the keyboard (JSON `{ ids, at }`).
    private static let spaceBarKey = "flittry.spaceBarMoods"
    /// The AI consent decision made in the keyboard (JSON `{ given, version, at }`).
    private static let aiConsentKey = "flittry.aiConsentKeyboard"
    /// Sassy's spice picked in the keyboard (JSON `{ level, at }`).
    private static let spiceKey = "flittry.spiceKeyboard"
    /// Writing languages and texting style changed in the keyboard's Settings panel (`SharedStore.saveEdits`).
    private static let editsKey = "flittry.keyboardEdits"
    /// Chat Memory's saved conversations (JSON `[SavedChat]`), shared by the keyboard and the app.
    private static let chatMemoryKey = "flittry.chatMemory"

    public func definition() -> ModuleDefinition {
        Name("FlittryBridge")

        Constant("appGroup") { Self.appGroup }

        /// Saves the settings for the keyboard. False if the App Group isn't set up in this build.
        Function("setSettings") { (json: String) -> Bool in
            guard let shared = Self.sharedDefaults() else { return false }
            shared.set(json, forKey: Self.settingsKey)
            return true
        }

        Function("getSettings") { () -> String? in
            Self.sharedDefaults()?.string(forKey: Self.settingsKey)
        }

        /// The space bar's moods if the user reordered them in the keyboard, else nil.
        Function("getKeyboardSpaceBar") { () -> String? in
            Self.sharedDefaults()?.string(forKey: Self.spaceBarKey)
        }

        /// The AI consent decision made in the keyboard, else nil.
        Function("getKeyboardAiConsent") { () -> String? in
            Self.sharedDefaults()?.string(forKey: Self.aiConsentKey)
        }

        /// Sassy's spice picked in the keyboard, else nil.
        Function("getKeyboardSpice") { () -> String? in
            Self.sharedDefaults()?.string(forKey: Self.spiceKey)
        }

        /// The writing languages and texting style changed in the keyboard, else nil.
        Function("getKeyboardEdits") { () -> String? in
            Self.sharedDefaults()?.string(forKey: Self.editsKey)
        }

        /// Chat Memory's saved conversations, else nil.
        Function("getChatMemory") { () -> String? in
            Self.sharedDefaults()?.string(forKey: Self.chatMemoryKey)
        }

        /// Saves Chat Memory's conversations (nil or empty: deletes them). False without the App Group.
        Function("setChatMemory") { (json: String?) -> Bool in
            guard let shared = Self.sharedDefaults() else { return false }
            if let json, !json.isEmpty { shared.set(json, forKey: Self.chatMemoryKey) } else { shared.removeObject(forKey: Self.chatMemoryKey) }
            return true
        }

        /// Whether the keyboard is added in iOS Settings, and what it last reported about Full Access.
        Function("getStatus") { () -> [String: Any] in
            let reported = Self.sharedDefaults()?.dictionary(forKey: Self.statusKey)
            let lastOpenedAt = reported?["at"] as? Double
            let fullAccess = reported?["fullAccess"] as? Bool
            // iOS lists the keyboards the user added; if it ever stops doing so, a report from the
            // keyboard still proves it was added.
            let added: Bool
            if let keyboards = UserDefaults.standard.array(forKey: "AppleKeyboards") as? [String] {
                added = keyboards.contains(Self.keyboardBundleId)
            } else {
                added = lastOpenedAt != nil
            }
            // Missing keys mean "unknown".
            var status: [String: Any] = ["added": added]
            if added, let fullAccess { status["fullAccess"] = fullAccess }
            if let lastOpenedAt { status["lastOpenedAt"] = lastOpenedAt }
            return status
        }
    }

    /// Nil when the build has no App Group entitlement (an older development build).
    private static func sharedDefaults() -> UserDefaults? {
        guard FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: appGroup) != nil else { return nil }
        return UserDefaults(suiteName: appGroup)
    }
}

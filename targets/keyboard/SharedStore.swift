import Foundation
import Security

/// The settings the app shares with the keyboard (written by `src/lib/keyboard.ts`).
/// Every field is optional so an older or newer app version never breaks decoding.
struct SharedSettings: Decodable {
    var v: Int?
    var appLanguage: String?
    var writingLanguages: [String]?
    var defaultMood: String?
    var adult: Bool?
    var spice: String?
    var name: String?
    var gender: String?
    var onboardingDone: Bool?
    /// The app's public Sentry DSN, so the keyboard can send reports (`ReportSender`).
    var sentryDsn: String?
    /// "development" or "production", to keep test reports apart in Sentry.
    var environment: String?
    /// The app's Crash reports switch (Settings → Privacy & data). Nil (older app): on.
    var crashReports: Bool?
    /// The account's own moods, newest first (empty for guests).
    var customMoods: [SharedCustomMood]?
    /// The space bar's moods in order, as last set in the app (nil: the default five).
    var spaceBarMoods: SpaceBarList?
    /// The AI consent decision made in the app (nil: never asked there).
    var aiConsent: AiConsent?
    /// Flittry's server (the AI replies: `RepliesClient`). In development, the Mac's dev server.
    var apiUrl: String?
    /// When the spice level was last changed in the app (ms); the keyboard's own pick wins if newer.
    var spiceAt: Double?
    /// The texting style picked in the app (the keyboard's Settings panel shows and changes it).
    var textingStyle: TextingStyleChoice?
    /// Flittry Plus, as the app knows it (nil: an older app, or not known yet).
    var plus: Bool?
    /// The Chat Memory switch as set in the app (the keyboard's own wins if newer: `ChatMemory.choice`).
    var chatMemory: ChatMemoryChoice?
    /// "Forget my conversations" in the app (ms): saved conversations from before are deleted.
    var chatMemoryClearedAt: Double?
    /// When the app wrote these settings (ms): a change made in the keyboard after it wins.
    var at: Double?
}

/// The texting style, as the app and the server keep it.
struct TextingStyleChoice: Codable, Equatable {
    /// "haha" or "lol".
    var laugh: String
    var emojis: Bool
    /// "long" or "short".
    var length: String
    /// "sweet" or "chaotic".
    var vibe: String

    static let standard = TextingStyleChoice(laugh: "haha", emojis: true, length: "short", vibe: "sweet")
}

/// Writing languages and texting style changed in the keyboard's Settings panel, and when (ms).
/// Saved in the keyboard's own storage (so they work without Full Access) and in the App Group
/// (with Full Access), where the app takes them when it opens (`adoptKeyboardEditsIfNewer`).
struct KeyboardEdits: Codable, Equatable {
    var writingLanguages: [String]?
    var textingStyle: TextingStyleChoice?
    /// The Chat Memory switch (nil: never changed in the keyboard).
    var chatMemory: Bool?
    var at: Double
}

/// Sassy's spice level as picked in the keyboard (the chips in the replies header), and when (ms).
/// The newest of this and the app's wins; the app adopts it when it opens (`readKeyboardSpice`).
struct SpiceChoice: Codable, Equatable {
    var level: String
    var at: Double

    static let levels = ["teasing", "bold", "fire"]
}

/// Whether the user agreed that their message is sent to OpenAI (App Store 5.1.1(i), 5.1.2(i)).
/// The app and the keyboard each keep their last decision; the newest wins. Nothing is sent to the
/// AI unless it agreed to the current version. Same shape as `AiConsentRecord` in
/// `src/lib/aiDisclosure.ts`.
struct AiConsent: Codable, Equatable {
    var given: Bool
    var version: Int
    /// When the user decided (ms).
    var at: Double

    /// Keep in step with `AI_CONSENT_VERSION` in `src/lib/aiDisclosure.ts`.
    static let version = 1

    var isValid: Bool { given && version == Self.version }
}

/// The space bar's moods (hold it and slide): up to 5 ids, "sweet"… or "custom:<id>", and when
/// they were set (ms). The app and the keyboard each keep one; the newest wins
/// (`src/lib/spaceBarMoods.ts`).
struct SpaceBarList: Codable, Equatable {
    var ids: [String]
    var at: Double

    static let max = 5
    /// The five in the brand order (Sassy in the center).
    static let defaultIds = Mood.allCases.map(\.rawValue)
}

/// One of the user's own moods (made in the app's creator).
struct SharedCustomMood: Decodable, Equatable {
    var id: String
    var name: String
    /// The Flittry mood it's built on ("sweet"…): its collection, and the mascot if no face.
    var mascot: String
    /// One of the 96 faces bundled in Faces.xcassets (`face-<id>`), or nil.
    var face: String?
    /// Kept but not usable (the Plus subscription ended).
    var locked: Bool?

    var base: Mood { Mood(rawValue: mascot) ?? .playful }
    var isLocked: Bool { locked == true }
}

/// The keyboard's side of the bridge with the app, through their shared App Group
/// (`group.<app bundle id>`). Keys must match `modules/flittry-bridge/ios/FlittryBridgeModule.swift`
/// and `src/lib/backend.ts`.
///
/// iOS only lets a keyboard use the App Group and the shared Keychain with Full Access. Without
/// it, everything here returns nil and the keyboard falls back to its own defaults: typing never
/// depends on it.
enum SharedStore {
    /// This extension is `<app bundle id>.keyboard`.
    static let appBundleId: String = {
        let own = Bundle.main.bundleIdentifier ?? ""
        return own.hasSuffix(".keyboard") ? String(own.dropLast(".keyboard".count)) : own
    }()
    static let appGroup = "group.\(appBundleId)"

    private static let settingsKey = "flittry.settings"
    private static let statusKey = "flittry.keyboardStatus"
    private static let tokenKey = "flittry.guestToken"
    private static let spaceBarKey = "flittry.spaceBarMoods"
    /// The AI consent decision made in the keyboard (the app reads it: `getKeyboardAiConsent`).
    private static let aiConsentKey = "flittry.aiConsentKeyboard"
    /// Sassy's spice picked in the keyboard (the app reads it: `getKeyboardSpice`).
    private static let spiceKey = "flittry.spiceKeyboard"
    private static let editsKey = "flittry.keyboardEdits"
    /// The keyboard's own appearance (Settings panel): "device", "light" or "dark". Its own storage only.
    private static let appearanceKey = "flittry.keyboardAppearance"

    private static var defaults: UserDefaults? {
        guard FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: appGroup) != nil else { return nil }
        return UserDefaults(suiteName: appGroup)
    }

    /// The app's latest settings, or nil if they can't be read (no Full Access, or the app was
    /// never opened).
    static func settings() -> SharedSettings? {
        guard let json = defaults?.string(forKey: settingsKey), let data = json.data(using: .utf8) else { return nil }
        return try? JSONDecoder().decode(SharedSettings.self, from: data)
    }

    /// The space bar's moods as last changed in the keyboard: in the App Group (the app reads it),
    /// or only in the keyboard's own storage without Full Access.
    static func keyboardSpaceBar() -> SpaceBarList? {
        let lists = [defaults?.string(forKey: spaceBarKey), UserDefaults.standard.string(forKey: spaceBarKey)]
            .compactMap { $0?.data(using: .utf8) }
            .compactMap { try? JSONDecoder().decode(SpaceBarList.self, from: $0) }
        return lists.max { $0.at < $1.at }
    }

    static func saveSpaceBar(_ list: SpaceBarList) {
        guard let data = try? JSONEncoder().encode(list), let json = String(data: data, encoding: .utf8) else { return }
        UserDefaults.standard.set(json, forKey: spaceBarKey)
        defaults?.set(json, forKey: spaceBarKey)
    }

    /// The newest AI consent decision: the app's (from its settings) or the keyboard's own (in the
    /// App Group, or only in the keyboard's storage without Full Access).
    static func aiConsent(app: AiConsent?) -> AiConsent? {
        let own = [defaults?.string(forKey: aiConsentKey), UserDefaults.standard.string(forKey: aiConsentKey)]
            .compactMap { $0?.data(using: .utf8) }
            .compactMap { try? JSONDecoder().decode(AiConsent.self, from: $0) }
        return (own + [app].compactMap { $0 }).max { $0.at < $1.at }
    }

    /// Saves a decision made in the keyboard; the app adopts it the next time it opens.
    static func saveAiConsent(given: Bool) {
        let consent = AiConsent(given: given, version: AiConsent.version, at: Date().timeIntervalSince1970 * 1000)
        guard let data = try? JSONEncoder().encode(consent), let json = String(data: data, encoding: .utf8) else { return }
        UserDefaults.standard.set(json, forKey: aiConsentKey)
        defaults?.set(json, forKey: aiConsentKey)
    }

    /// The spice level picked in the keyboard: in the App Group, or only in its own storage
    /// without Full Access.
    static func keyboardSpice() -> SpiceChoice? {
        let saved = [defaults?.string(forKey: spiceKey), UserDefaults.standard.string(forKey: spiceKey)]
            .compactMap { $0?.data(using: .utf8) }
            .compactMap { try? JSONDecoder().decode(SpiceChoice.self, from: $0) }
        return saved.max { $0.at < $1.at }
    }

    static func saveSpice(_ level: String) {
        let choice = SpiceChoice(level: level, at: Date().timeIntervalSince1970 * 1000)
        guard let data = try? JSONEncoder().encode(choice), let json = String(data: data, encoding: .utf8) else { return }
        UserDefaults.standard.set(json, forKey: spiceKey)
        defaults?.set(json, forKey: spiceKey)
    }

    /// The changes made in the keyboard's Settings panel: the newest of its own storage and the App Group.
    static func keyboardEdits() -> KeyboardEdits? {
        [defaults?.string(forKey: editsKey), UserDefaults.standard.string(forKey: editsKey)]
            .compactMap { $0?.data(using: .utf8) }
            .compactMap { try? JSONDecoder().decode(KeyboardEdits.self, from: $0) }
            .max { $0.at < $1.at }
    }

    /// Saves a change from the Settings panel. The other fields keep their current value (the
    /// newest of the keyboard's and the app's), so a new time never brings back an older choice.
    static func saveEdits(writingLanguages: [String]? = nil, textingStyle: TextingStyleChoice? = nil, chatMemory: Bool? = nil, settings: SharedSettings?) {
        let edits = KeyboardEdits(
            writingLanguages: writingLanguages ?? Self.writingLanguages(settings: settings),
            textingStyle: textingStyle ?? Self.textingStyle(settings: settings),
            chatMemory: chatMemory ?? ChatMemory.choice(settings: settings)?.on,
            at: Date().timeIntervalSince1970 * 1000
        )
        guard let data = try? JSONEncoder().encode(edits), let json = String(data: data, encoding: .utf8) else { return }
        UserDefaults.standard.set(json, forKey: editsKey)
        defaults?.set(json, forKey: editsKey)
    }

    /// The writing languages to type with: the keyboard's own change if it's newer than the app's settings.
    static func writingLanguages(settings: SharedSettings?) -> [String]? {
        if let edits = keyboardEdits(), let codes = edits.writingLanguages, !codes.isEmpty, edits.at > (settings?.at ?? 0) { return codes }
        return settings?.writingLanguages
    }

    /// The texting style: the keyboard's own change if it's newer than the app's settings.
    static func textingStyle(settings: SharedSettings?) -> TextingStyleChoice? {
        if let edits = keyboardEdits(), let style = edits.textingStyle, edits.at > (settings?.at ?? 0) { return style }
        return settings?.textingStyle
    }

    /// Auto-correct, from the keyboard's Settings panel: off by default (the fix is only suggested).
    /// The keyboard's own storage, like the appearance.
    static var autocorrect: Bool {
        get { UserDefaults.standard.bool(forKey: "flittry.keyboardAutocorrect") }
        set { UserDefaults.standard.set(newValue, forKey: "flittry.keyboardAutocorrect") }
    }

    /// The keyboard's appearance picked in its Settings panel ("device", "light", "dark").
    static var appearance: String {
        get { UserDefaults.standard.string(forKey: appearanceKey) ?? "device" }
        set { UserDefaults.standard.set(newValue, forKey: appearanceKey) }
    }

    /// Tells the app the keyboard opened, and whether it has Full Access (shown on the keyboard
    /// check and Home). Only lands with Full Access, since the App Group is read-only without it.
    static func reportOpened(hasFullAccess: Bool) {
        guard hasFullAccess, let defaults else { return }
        defaults.set(["fullAccess": true, "at": Date().timeIntervalSince1970 * 1000], forKey: statusKey)
    }

    /// The guest token the app saved in the shared Keychain group (expo-secure-store's layout:
    /// service `app:no-auth`, account and generic = the key). Nil without Full Access.
    static func guestToken() -> String? { keychainValue(tokenKey) }

    /// This iPhone's key (`flittry.deviceKey`, made by the app): the server counts the free replies
    /// per iPhone with it, so deleting one's data doesn't reset them. Nil until the app made it.
    static func deviceKey() -> String? { keychainValue("flittry.deviceKey") }

    private static func keychainValue(_ name: String) -> String? {
        let key = Data(name.utf8)
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: "app:no-auth",
            kSecAttrAccount as String: key,
            kSecAttrGeneric as String: key,
            kSecAttrAccessGroup as String: appGroup,
            kSecMatchLimit as String: kSecMatchLimitOne,
            kSecReturnData as String: true,
        ]
        var item: CFTypeRef?
        guard SecItemCopyMatching(query as CFDictionary, &item) == errSecSuccess, let data = item as? Data else { return nil }
        return String(data: data, encoding: .utf8)
    }
}

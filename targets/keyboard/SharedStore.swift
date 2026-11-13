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
    /// The account's own moods, newest first (empty for guests).
    var customMoods: [SharedCustomMood]?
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

    /// Tells the app the keyboard opened, and whether it has Full Access (shown on the keyboard
    /// check and Home). Only lands with Full Access, since the App Group is read-only without it.
    static func reportOpened(hasFullAccess: Bool) {
        guard hasFullAccess, let defaults else { return }
        defaults.set(["fullAccess": true, "at": Date().timeIntervalSince1970 * 1000], forKey: statusKey)
    }

    /// The guest token the app saved in the shared Keychain group (expo-secure-store's layout:
    /// service `app:no-auth`, account and generic = the key). Nil without Full Access.
    static func guestToken() -> String? {
        let key = Data(tokenKey.utf8)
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

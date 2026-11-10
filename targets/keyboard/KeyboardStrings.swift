import Foundation

/// The keyboard's own text, in the app's language (from the shared settings), else the iPhone's
/// language, else English. Same three languages as the app.
struct KeyboardStrings {
    let code: String
    let searchEmoji: String
    let noEmojiFound: String
    let done: String
    /// The ✕ in the emoji search field.
    let clear: String
    let deleteKey: String
    let lettersKey: String
    /// Emoji category titles, by id (see Emoji.json).
    let categories: [String: String]

    var isRTL: Bool { code == "ar" }

    /// "en", "fr" or "ar".
    static func language(appLanguage: String?) -> String {
        let supported = ["en", "fr", "ar"]
        if let appLanguage, supported.contains(appLanguage) { return appLanguage }
        return Locale.preferredLanguages.lazy.map { String($0.prefix(2)) }.first { supported.contains($0) } ?? "en"
    }

    static func current(appLanguage: String?) -> KeyboardStrings {
        switch language(appLanguage: appLanguage) {
        case "fr": return .fr
        case "ar": return .ar
        default: return .en
        }
    }

    static let en = KeyboardStrings(
        code: "en",
        searchEmoji: "Search Emoji",
        noEmojiFound: "No emoji found",
        done: "done",
        clear: "Clear",
        deleteKey: "delete",
        lettersKey: "ABC",
        categories: [
            "recents": "Frequently Used",
            "people": "Smileys & People",
            "nature": "Animals & Nature",
            "food": "Food & Drink",
            "activity": "Activity",
            "travel": "Travel & Places",
            "objects": "Objects",
            "symbols": "Symbols",
            "flags": "Flags",
        ]
    )

    static let fr = KeyboardStrings(
        code: "fr",
        searchEmoji: "Rechercher un emoji",
        noEmojiFound: "Aucun emoji trouvé",
        done: "OK",
        clear: "Effacer",
        deleteKey: "supprimer",
        lettersKey: "ABC",
        categories: [
            "recents": "Fréquemment utilisés",
            "people": "Émoticônes et personnes",
            "nature": "Animaux et nature",
            "food": "Nourriture et boissons",
            "activity": "Activités",
            "travel": "Voyages et lieux",
            "objects": "Objets",
            "symbols": "Symboles",
            "flags": "Drapeaux",
        ]
    )

    static let ar = KeyboardStrings(
        code: "ar",
        searchEmoji: "ابحث عن إيموجي",
        noEmojiFound: "لم يتم العثور على إيموجي",
        done: "تم",
        clear: "مسح",
        deleteKey: "حذف",
        lettersKey: "ABC",
        categories: [
            "recents": "الأكثر استخدامًا",
            "people": "الوجوه والأشخاص",
            "nature": "الحيوانات والطبيعة",
            "food": "الطعام والشراب",
            "activity": "الأنشطة",
            "travel": "السفر والأماكن",
            "objects": "الأشياء",
            "symbols": "الرموز",
            "flags": "الأعلام",
        ]
    )
}

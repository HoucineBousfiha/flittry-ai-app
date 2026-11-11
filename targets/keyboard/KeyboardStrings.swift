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
    /// The field above the keys, where the user pastes the message they got.
    let pastePlaceholder: String
    /// Pasted by the field until the real paste comes (M5).
    let demoMessage: String
    /// The violet button in the paste field.
    let generate: String
    /// While the replies are being written: "Sassy is writing…".
    let writing: (String) -> String
    /// Back from the replies to the keys.
    let backToKeys: String
    /// Emoji category titles, by id (see Emoji.json).
    let categories: [String: String]
    /// The flag in the replies header (also: long-press a reply).
    let report: String
    let reportTitle: String
    let reportReasons: [ReportReason: String]
    let reportCancel: String
    let reportSent: String
    let reportFailed: String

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
        pastePlaceholder: "Paste your message…",
        demoMessage: "so… what are we? 👀",
        generate: "Write replies",
        writing: { "\($0) is writing…" },
        backToKeys: "Back to the keyboard",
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
        ],
        report: "Report",
        reportTitle: "What’s wrong with it?",
        reportReasons: [.offensive: "Offensive", .sexual: "Too explicit", .harassment: "Bullying", .harmful: "Harmful", .wrong: "Makes no sense", .other: "Something else"],
        reportCancel: "Cancel",
        reportSent: "Thanks, we’ll look into it.",
        reportFailed: "Couldn’t send. Check Full Access and your connection."
    )

    static let fr = KeyboardStrings(
        code: "fr",
        searchEmoji: "Rechercher un emoji",
        noEmojiFound: "Aucun emoji trouvé",
        done: "OK",
        clear: "Effacer",
        deleteKey: "supprimer",
        lettersKey: "ABC",
        pastePlaceholder: "Colle ton message…",
        demoMessage: "bon… on est quoi, nous ? 👀",
        generate: "Écrire des réponses",
        writing: { "\($0) écrit…" },
        backToKeys: "Retour au clavier",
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
        ],
        report: "Signaler",
        reportTitle: "Qu’est-ce qui ne va pas ?",
        reportReasons: [.offensive: "Offensant", .sexual: "Trop explicite", .harassment: "Harcèlement", .harmful: "Nuisible", .wrong: "Incohérent", .other: "Autre chose"],
        reportCancel: "Annuler",
        reportSent: "Merci, on s’en occupe.",
        reportFailed: "Échec de l’envoi. Vérifie l’accès complet et ta connexion."
    )

    static let ar = KeyboardStrings(
        code: "ar",
        searchEmoji: "ابحث عن إيموجي",
        noEmojiFound: "لم يتم العثور على إيموجي",
        done: "تم",
        clear: "مسح",
        deleteKey: "حذف",
        lettersKey: "ABC",
        pastePlaceholder: "الصق رسالتك…",
        demoMessage: "إذن… ما وضعنا بالضبط؟ 👀",
        generate: "اكتب ردودًا",
        writing: { "\($0) يكتب…" },
        backToKeys: "العودة إلى لوحة المفاتيح",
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
        ],
        report: "إبلاغ",
        reportTitle: "ما المشكلة؟",
        reportReasons: [.offensive: "مسيء", .sexual: "صريح جدًا", .harassment: "تنمّر", .harmful: "مؤذٍ", .wrong: "غير منطقي", .other: "شيء آخر"],
        reportCancel: "إلغاء",
        reportSent: "شكرًا، سنهتم بالأمر.",
        reportFailed: "تعذّر الإرسال. تحقّق من الوصول الكامل ومن اتصالك."
    )
}

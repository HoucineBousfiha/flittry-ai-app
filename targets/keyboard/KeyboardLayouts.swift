import Foundation

/// One language's letter keys. The keyboard cycles between the user's writing languages (up to 3,
/// picked in the app) with the language key. Codes match `src/components/onboarding/languages.ts`.
struct KeyboardLayout: Equatable {
    let code: String
    /// On the language key.
    let label: String
    /// Shown on the space bar for a moment after switching.
    let name: String
    /// Letter rows, top to bottom; the last one gets shift (if any) and delete. 3 or 4 rows.
    let rows: [String]
    /// The shift layer, for scripts where shift gives other letters (Hindi, Thai, Korean);
    /// nil means shift gives capitals.
    var shiftedRows: [String]? = nil
    /// Arabic and Urdu have no shift key: the last row only gets delete.
    var hasShift = true
    /// Letters have capitals (Latin, Cyrillic): drives automatic capitals.
    var hasCase = true
    /// Long-press alternatives for this language; the shared Latin ones are used where missing.
    var accents: [String: [String]] = [:]
    var usesLatinAccents = true
    /// Korean: jamo are joined into syllables as they're typed.
    var composesHangul = false

    /// The keys of one row. Split by Unicode scalar, so a vowel sign (Hindi, Thai) is its own key.
    static func keys(_ row: String) -> [String] { row.unicodeScalars.map { String($0) } }

    func upper(_ text: String) -> String {
        hasCase ? text.uppercased(with: Locale(identifier: code)) : text
    }

    static func == (a: KeyboardLayout, b: KeyboardLayout) -> Bool { a.code == b.code }
}

extension KeyboardLayout {
    private static let qwerty = ["qwertyuiop", "asdfghjkl", "zxcvbnm"]

    /// Every language the keyboard can type, by writing-language code. Chinese and Japanese are
    /// missing on purpose: they need a conversion engine (pinyin or kana to characters), so the
    /// user switches to Apple's keyboard for them with the globe.
    static let all: [String: KeyboardLayout] = {
        let list: [KeyboardLayout] = [
            KeyboardLayout(code: "en", label: "EN", name: "English", rows: qwerty),
            KeyboardLayout(code: "fr", label: "FR", name: "Français", rows: ["azertyuiop", "qsdfghjklm", "wxcvbn'"]),
            KeyboardLayout(code: "de", label: "DE", name: "Deutsch", rows: ["qwertzuiopü", "asdfghjklöä", "yxcvbnm"]),
            KeyboardLayout(code: "nl", label: "NL", name: "Nederlands", rows: qwerty),
            KeyboardLayout(code: "it", label: "IT", name: "Italiano", rows: qwerty),
            KeyboardLayout(code: "es", label: "ES", name: "Español", rows: ["qwertyuiop", "asdfghjklñ", "zxcvbnm"]),
            KeyboardLayout(code: "pt-BR", label: "PT", name: "Português (Brasil)", rows: qwerty),
            KeyboardLayout(code: "pt-PT", label: "PT", name: "Português (Portugal)", rows: qwerty),
            KeyboardLayout(
                code: "pl", label: "PL", name: "Polski", rows: qwerty,
                accents: ["a": ["ą"], "c": ["ć"], "e": ["ę"], "l": ["ł"], "n": ["ń"], "o": ["ó"], "s": ["ś"], "z": ["ż", "ź"]]
            ),
            KeyboardLayout(code: "sv", label: "SV", name: "Svenska", rows: ["qwertyuiopå", "asdfghjklöä", "zxcvbnm"]),
            KeyboardLayout(code: "tr", label: "TR", name: "Türkçe", rows: ["qwertyuıopğü", "asdfghjklşi", "zxcvbnmöç"]),
            KeyboardLayout(code: "id", label: "ID", name: "Bahasa Indonesia", rows: qwerty),
            KeyboardLayout(
                code: "vi", label: "VI", name: "Tiếng Việt", rows: qwerty,
                accents: [
                    "a": ["à", "á", "ả", "ã", "ạ", "ă", "ằ", "ắ", "ẳ", "ẵ", "ặ", "â", "ầ", "ấ", "ẩ", "ẫ", "ậ"],
                    "e": ["è", "é", "ẻ", "ẽ", "ẹ", "ê", "ề", "ế", "ể", "ễ", "ệ"],
                    "i": ["ì", "í", "ỉ", "ĩ", "ị"],
                    "o": ["ò", "ó", "ỏ", "õ", "ọ", "ô", "ồ", "ố", "ổ", "ỗ", "ộ", "ơ", "ờ", "ớ", "ở", "ỡ", "ợ"],
                    "u": ["ù", "ú", "ủ", "ũ", "ụ", "ư", "ừ", "ứ", "ử", "ữ", "ự"],
                    "y": ["ỳ", "ý", "ỷ", "ỹ", "ỵ"],
                    "d": ["đ"],
                ]
            ),
            KeyboardLayout(
                code: "ru", label: "РУ", name: "Русский", rows: ["йцукенгшщзх", "фывапролджэ", "ячсмитьбю"],
                accents: ["е": ["ё"], "ь": ["ъ"]], usesLatinAccents: false
            ),
            KeyboardLayout(
                code: "uk", label: "УК", name: "Українська", rows: ["йцукенгшщзх", "фівапролджє", "ячсмитьбю"],
                accents: ["г": ["ґ"], "і": ["ї"], "ь": ["'"]], usesLatinAccents: false
            ),
            KeyboardLayout(
                // Apple's Arabic layout, key for key.
                code: "ar", label: "ع", name: "العربية", rows: ["ضصثقفغعهخحج", "شسيبلاتنمكة", "ءظطذدزروى"],
                hasShift: false, hasCase: false,
                accents: ["ا": ["أ", "إ", "آ"], "ء": ["أ", "إ", "ؤ", "ئ"], "ي": ["ئ"], "ى": ["ئ"], "و": ["ؤ"], "ه": ["ة"]],
                usesLatinAccents: false
            ),
            KeyboardLayout(
                // Phonetic layout: each letter sits on the Latin key that sounds like it.
                code: "ur", label: "اُر", name: "اردو", rows: ["قوعرتےءیہپ", "اسدفگحجکل", "زشچطبنم"],
                hasShift: false, hasCase: false,
                accents: [
                    "ر": ["ڑ"], "ت": ["ٹ", "ث"], "د": ["ڈ", "ذ"], "ن": ["ں"], "ہ": ["ھ", "ۃ"], "ی": ["ئ", "ي"],
                    "ا": ["آ", "أ"], "س": ["ص", "ث"], "ز": ["ذ", "ژ", "ض", "ظ"], "ح": ["خ"], "ء": ["ؤ", "ئ"],
                    "ط": ["ظ"], "ع": ["غ"], "ے": ["ۓ"],
                ],
                usesLatinAccents: false
            ),
            KeyboardLayout(
                // InScript, India's standard layout; shift gives the full vowels and aspirated letters.
                code: "hi", label: "हि", name: "हिन्दी", rows: ["ौैाीूबहगदजड", "ोे्िुपरकतचट", "ंमनवलस,.य"],
                shiftedRows: ["औऐआईऊभङघधझढ", "ओएअइउफऱखथछठ", "ँणऩऴळशष।य"],
                hasCase: false, usesLatinAccents: false
            ),
            KeyboardLayout(
                // Kedmanee, Thailand's standard layout: four rows of letters.
                code: "th", label: "ไท", name: "ไทย", rows: ["ๅ/-ภถุึคตจขช", "ๆไำพะัีรนยบล", "ฟหกดเ้่าสวง", "ผปแอิืทมใฝ"],
                shiftedRows: ["+๑๒๓๔ู฿๕๖๗๘๙", "๐\"ฎฑธํ๊ณฯญฐ,", "ฤฆฏโฌ็๋ษศซ.", "()ฉฮฺ์?ฒฬฦ"],
                hasCase: false, usesLatinAccents: false
            ),
            KeyboardLayout(
                // Dubeolsik, Korea's standard layout; shift gives the double consonants and ㅒ ㅖ.
                code: "ko", label: "한", name: "한국어", rows: ["ㅂㅈㄷㄱㅅㅛㅕㅑㅐㅔ", "ㅁㄴㅇㄹㅎㅗㅓㅏㅣ", "ㅋㅌㅊㅍㅠㅜㅡ"],
                shiftedRows: ["ㅃㅉㄸㄲㅆㅛㅕㅑㅒㅖ", "ㅁㄴㅇㄹㅎㅗㅓㅏㅣ", "ㅋㅌㅊㅍㅠㅜㅡ"],
                hasCase: false, usesLatinAccents: false, composesHangul: true
            ),
        ]
        return Dictionary(uniqueKeysWithValues: list.map { ($0.code, $0) })
    }()

    /// The layouts for the user's writing languages, in their order. Without them (no Full Access,
    /// or the app never opened), the iPhone's own languages; English if none can be typed.
    static func forWritingLanguages(_ codes: [String]?) -> [KeyboardLayout] {
        let picked = (codes ?? []).compactMap { all[$0] }
        if !picked.isEmpty { return Array(picked.prefix(3)) }
        var device: [KeyboardLayout] = []
        for identifier in Locale.preferredLanguages {
            let parts = identifier.split(separator: "-").map(String.init)
            let candidates = [parts.prefix(2).joined(separator: "-"), parts.first ?? ""]
            if let layout = candidates.lazy.compactMap({ all[$0] }).first, !device.contains(layout) { device.append(layout) }
            if device.count == 3 { break }
        }
        return device.isEmpty ? [all["en"]!] : device
    }
}

/// Shift, as on Apple's keyboard: a tap gives one capital, a quick second tap locks capitals
/// (caps lock), and a tap while on (or locked) turns it off. Plain logic, tested on the Mac
/// (`npm run test:keyboard`).
enum ShiftState {
    case off, once, locked

    /// A tap on shift. `quick`: within 0.35 s of the previous tap.
    func tapped(quick: Bool) -> ShiftState {
        if quick, self == .once { return .locked }
        return self == .off ? .once : .off
    }

    /// After a letter is typed: one capital only, caps lock stays.
    var afterLetter: ShiftState { self == .once ? .off : self }
}

/// Joins Korean jamo into syllables as they are typed (ㅎ + ㅏ + ㄴ → 한), as Apple's keyboard does.
/// Each call returns how many characters to delete before the cursor and what to insert.
struct HangulComposer {
    private static let initials = Array("ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ").map(String.init)
    private static let vowels = Array("ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ").map(String.init)
    private static let finals = [""] + Array("ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ").map(String.init)
    private static let vowelPairs: [String: String] = ["ㅗㅏ": "ㅘ", "ㅗㅐ": "ㅙ", "ㅗㅣ": "ㅚ", "ㅜㅓ": "ㅝ", "ㅜㅔ": "ㅞ", "ㅜㅣ": "ㅟ", "ㅡㅣ": "ㅢ"]
    private static let finalPairs: [String: String] = [
        "ㄱㅅ": "ㄳ", "ㄴㅈ": "ㄵ", "ㄴㅎ": "ㄶ", "ㄹㄱ": "ㄺ", "ㄹㅁ": "ㄻ", "ㄹㅂ": "ㄼ",
        "ㄹㅅ": "ㄽ", "ㄹㅌ": "ㄾ", "ㄹㅍ": "ㄿ", "ㄹㅎ": "ㅀ", "ㅂㅅ": "ㅄ",
    ]

    private var initial: Int?
    private var vowel: Int?
    private var final = 0

    var isComposing: Bool { initial != nil || vowel != nil }

    /// The character being built.
    var current: String { Self.render(initial, vowel, final) }

    static func isJamo(_ text: String) -> Bool { initials.contains(text) || vowels.contains(text) }

    mutating func reset() {
        initial = nil
        vowel = nil
        final = 0
    }

    private static func render(_ i: Int?, _ v: Int?, _ f: Int) -> String {
        switch (i, v) {
        case let (i?, v?): return String(UnicodeScalar(0xAC00 + (i * 21 + v) * 28 + f)!)
        case let (i?, nil): return initials[i]
        case let (nil, v?): return vowels[v]
        default: return ""
        }
    }

    /// The pair a compound splits into (ㄳ → ㄱ, ㅅ), if it is one.
    private static func split(_ compound: String, in pairs: [String: String]) -> (String, String)? {
        guard let pair = pairs.first(where: { $0.value == compound })?.key else { return nil }
        let parts = Array(pair).map(String.init)
        return (parts[0], parts[1])
    }

    mutating func input(_ jamo: String) -> (delete: Int, insert: String) {
        let replacing = isComposing ? 1 : 0
        if let v = Self.vowels.firstIndex(of: jamo) {
            if initial != nil, vowel == nil {
                vowel = v
                return (replacing, current)
            }
            if let current = vowel, final == 0, let pair = Self.vowelPairs[Self.vowels[current] + jamo], let combined = Self.vowels.firstIndex(of: pair) {
                vowel = combined
                return (replacing, self.current)
            }
            if initial != nil, vowel != nil, final != 0 {
                // The last consonant moves on to start the next syllable (한 + ㅏ → 하나).
                let finalJamo = Self.finals[final]
                var keep = 0
                var moving = finalJamo
                if let (first, second) = Self.split(finalJamo, in: Self.finalPairs) {
                    keep = Self.finals.firstIndex(of: first) ?? 0
                    moving = second
                }
                let previous = Self.render(initial, vowel, keep)
                initial = Self.initials.firstIndex(of: moving)
                vowel = v
                final = 0
                return (1, previous + current)
            }
            reset()
            vowel = v
            return (0, current)
        }
        guard Self.initials.contains(jamo) else { return (0, jamo) }
        if initial != nil, vowel != nil {
            if final == 0, let f = Self.finals.firstIndex(of: jamo) {
                final = f
                return (1, current)
            }
            if final != 0, let pair = Self.finalPairs[Self.finals[final] + jamo], let f = Self.finals.firstIndex(of: pair) {
                final = f
                return (1, current)
            }
        }
        reset()
        initial = Self.initials.firstIndex(of: jamo)
        return (0, current)
    }

    /// Delete while composing removes the last jamo only (한 → 하 → ㅎ).
    mutating func backspace() -> (delete: Int, insert: String) {
        guard isComposing else { return (1, "") }
        if final != 0 {
            if let (first, _) = Self.split(Self.finals[final], in: Self.finalPairs) {
                final = Self.finals.firstIndex(of: first) ?? 0
            } else {
                final = 0
            }
        } else if let v = vowel {
            if let (first, _) = Self.split(Self.vowels[v], in: Self.vowelPairs) {
                vowel = Self.vowels.firstIndex(of: first)
            } else {
                vowel = nil
            }
        } else {
            initial = nil
        }
        return (1, current)
    }
}

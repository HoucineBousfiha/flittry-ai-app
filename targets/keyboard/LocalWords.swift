import Foundation

/// Common Moroccan Darija and Arabizi words, written in Latin letters. Apple's spell checker doesn't
/// know them, so without this list they'd be offered "fixes" (or changed by auto-correct). Decided
/// with Houcine, 2026-11-16: a small built-in list, kept in the keyboard (no network, tiny memory).
/// A word with Arabizi digits between letters (3la, 7biba, m3ak) is treated as known too.
/// Plain Foundation, tested on the Mac (`npm run test:keyboard`).
enum LocalWords {
    static let darija: Set<String> = [
        "3adi", "3ady", "3afak", "3afakom", "3andi", "3aych", "3aychin", "3eib", "3erfti", "3ib",
        "3jbatni", "3jbek", "3jbni", "3la", "3lach", "3lache", "3lih", "3liha", "3lik", "3likom",
        "3liya", "3ndek", "3ndha", "3ndi", "3ndk", "3ndna", "3ndo", "3omri", "3ref", "3rft",
        "3teni", "3tih", "3tini", "3yalat", "3zizi", "7biba", "7bibi", "7chouma", "7it", "7na",
        "7obi", "7ta", "9bel", "9bl", "9dert", "9ra", "9raya", "9rit", "a3tini", "ach",
        "achno", "afak", "aji", "ajiw", "alach", "b3d", "b7al", "b7alek", "b7alk", "ba3d",
        "bach", "baraka", "barakallah", "bash", "bax", "bch7al", "bchhal", "bchwiya", "bechwiya", "bezaf",
        "bgha", "bghat", "bghina", "bghit", "bghiti", "bhal", "bikhir", "blach", "bnat", "bsa7",
        "bsr3a", "bsse7", "bzaf", "bzzaf", "ch7al", "chal", "chefti", "chft", "chhal", "chi",
        "chno", "chnou", "chnu", "chofti", "chokran", "chouf", "choufi", "choukran", "chrb", "chreb",
        "chwia", "chwiya", "daba", "dba", "dghiya", "dghya", "dial", "diali", "dir", "dirha",
        "diro", "dkhel", "dkhlt", "drari", "dyal", "dyalek", "dyalha", "dyalhom", "dyali", "dyalk",
        "dyalkom", "dyalna", "dyalo", "elli", "emta", "ewa", "fabor", "fabour", "faya9", "fayn",
        "fe9", "fen", "fhamt", "fhemt", "fhmt", "fhmti", "fi9", "fih", "fiha", "fik",
        "fikom", "fin", "fiya", "fkkr", "flous", "flouss", "ga3", "gae", "gelsi", "ghad",
        "ghadi", "ghandir", "ghanji", "ghanmchi", "ghda", "ghedda", "ghi", "ghir", "gles", "gless",
        "habibi", "hada", "hadak", "hadi", "hadik", "hado", "hadou", "hamdolah", "hamdoullah", "hamdullah",
        "hanaya", "hania", "hanya", "hbiba", "hchouma", "hdar", "hder", "hhh", "hhhh", "hhhhh",
        "hiya", "hmdlh", "hna", "hobi", "homa", "howa", "hta", "huma", "imta", "inchallah",
        "inshallah", "iwa", "jat", "jaw", "jib", "jibi", "jibli", "jina", "jit", "kan9ra",
        "kanbghi", "kanbghiha", "kanbghik", "kanchouf", "kandir", "kandiro", "kandirou", "kanfker", "kanhdar", "kanhder",
        "kanhdro", "kankhdem", "kanmout", "kay3jbni", "kayn", "kayna", "kaynin", "khdem", "khdma", "khdmt",
        "khedma", "khod", "khodi", "khoti", "khoud", "khouya", "khoya", "khraj", "khrej", "khrjt",
        "khtek", "khti", "kif", "kifach", "kifash", "kifeh", "kifkif", "kima", "kla", "kli",
        "kol", "kolchi", "koulchi", "kulchi", "l9e", "l9it", "l9itha", "l9raya", "labas", "lalla",
        "lbareh", "lbarh", "lbas", "lhih", "lhiha", "llah", "lli", "lmdrasa", "lmhm", "lmohim",
        "lwalid", "lwalida", "lyom", "lyoum", "m3a", "m3ah", "m3aha", "m3ak", "m3ana", "m3aya",
        "ma3a", "ma3ndich", "ma3reftch", "ma3rftch", "mabghitch", "mabghitsh", "mabrok", "mabrouk", "machi", "makaynch",
        "makaynsh", "mashi", "matkhafch", "matkhafsh", "maymknch", "mbrouk", "mcha", "mchat", "mchaw", "mchi",
        "mchina", "mchit", "mdrasa", "melli", "meskin", "mezyan", "mezyana", "mlli", "mn", "mnin",
        "mochkil", "mohim", "momkin", "mouchkil", "mra", "mrc", "mrci", "msa", "mskin", "mskina",
        "mumkin", "mzian", "mzyan", "mzyana", "n3es", "n3ess", "n3ref", "n3ss", "n9der", "n9ra",
        "nchalah", "nchallah", "nchouf", "ndir", "ndiro", "ndirou", "nfekker", "nji", "nkhdem", "nmchi",
        "nqder", "nshallah", "nta", "nti", "ntia", "ntoma", "ntouma", "ok3", "qbel", "rah",
        "raha", "rahna", "rahom", "rak", "raki", "rani", "rj3", "rje3", "s3a", "s7i7",
        "sa7", "sa7bi", "sa7bti", "safi", "sahbi", "sahbti", "salamo", "sba7", "sbah", "shwiya",
        "sidi", "skhoun", "slm", "sm3t", "sm7li", "sma7li", "smah", "smahli", "sme3", "sme7",
        "stenna", "tbarkallah", "tbarkellah", "tbarklah", "tema", "temma", "tesbah", "tfo", "tfou", "tkellem",
        "tl3", "tla", "tlo3", "tsba7", "tsbe7", "tsenna", "tsennani", "tsna", "tsnani", "wa3er",
        "wa3r", "wa9ila", "wach", "wakha", "wakhka", "wakhkha", "walah", "wallah", "walo", "walou",
        "waxa", "wayli", "wech", "wela", "wellah", "wesh", "wili", "wla", "wlad", "wlh",
        "yak", "yakma", "yala", "yallah", "yemken", "ymken", "zouin", "zouina", "zwin", "zwina",
    ]

    /// The digits Arabizi uses for Arabic letters (2 ء, 3 ع, 5 خ, 6 ط, 7 ح, 8 ق, 9 ق).
    private static let arabiziDigits: Set<Character> = ["2", "3", "5", "6", "7", "8", "9"]

    /// A word the spell checker should leave alone: a listed word, or letters mixed with Arabizi digits.
    static func isLocal(_ word: String) -> Bool {
        let lower = word.lowercased()
        if darija.contains(lower) { return true }
        let hasLetter = lower.contains { $0.isLetter }
        return hasLetter && lower.contains { arabiziDigits.contains($0) }
    }
}

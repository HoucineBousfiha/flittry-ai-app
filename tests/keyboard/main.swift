// Tests for the Flittry keyboard's plain logic (no UIKit), run on the Mac:
//   npm run test:keyboard
// It compiles this file with the keyboard's logic files (layouts, shift, Hangul, strings, crash note
// lines) for macOS and runs them. It never builds or runs the app. Kept outside `targets/keyboard`,
// so it's never part of the keyboard itself.
import Foundation

var failures = 0
var passed = 0

func check(_ condition: @autoclosure () -> Bool, _ what: String, file: StaticString = #file, line: UInt = #line) {
    if condition() {
        passed += 1
    } else {
        failures += 1
        print("✗ \(what) (line \(line))")
    }
}

func section(_ name: String, _ body: () -> Void) {
    let before = failures
    body()
    print(failures == before ? "✓ \(name)" : "✗ \(name)")
}

// MARK: Layouts

section("every layout has 3 or 4 rows of keys, and a label and a name") {
    for (code, layout) in KeyboardLayout.all {
        check((3...4).contains(layout.rows.count), "\(code): 3 or 4 rows")
        check(!layout.label.isEmpty && !layout.name.isEmpty, "\(code): label and name")
        check(layout.rows.allSatisfy { !KeyboardLayout.keys($0).isEmpty }, "\(code): no empty row")
        if let shifted = layout.shiftedRows { check(shifted.count == layout.rows.count, "\(code): shift layer has as many rows") }
    }
}

section("keys are split by Unicode scalar (a vowel sign is its own key)") {
    check(KeyboardLayout.keys("qwe") == ["q", "w", "e"], "Latin row")
    check(KeyboardLayout.keys("कि").count == 2, "Hindi letter + vowel sign = 2 keys")
}

section("Arabic has no shift key and no capitals; Latin layouts do") {
    let ar = KeyboardLayout.all["ar"]!
    check(!ar.hasShift, "Arabic: no shift")
    check(ar.upper("ب") == "ب", "Arabic letters unchanged by upper()")
    check(KeyboardLayout.all["en"]!.hasShift && KeyboardLayout.all["en"]!.hasCase, "English: shift and capitals")
}

section("capitals follow the language (Turkish dotted i)") {
    check(KeyboardLayout.all["tr"]!.upper("i") == "İ", "Turkish i → İ")
    check(KeyboardLayout.all["en"]!.upper("i") == "I", "English i → I")
}

section("French is AZERTY, German QWERTZ") {
    check(KeyboardLayout.all["fr"]!.rows[0].hasPrefix("azerty"), "French AZERTY")
    check(KeyboardLayout.all["de"]!.rows[0].hasPrefix("qwertz"), "German QWERTZ")
}

section("the user's writing languages, in order, at most 3; unknown ones skipped") {
    check(KeyboardLayout.forWritingLanguages(["fr", "ar"]).map(\.code) == ["fr", "ar"], "in order")
    check(KeyboardLayout.forWritingLanguages(["en", "fr", "ar", "es"]).count == 3, "at most 3")
    check(KeyboardLayout.forWritingLanguages(["zh-Hans", "fr"]).map(\.code) == ["fr"], "no Chinese layout: skipped")
    check(!KeyboardLayout.forWritingLanguages(nil).isEmpty, "nothing shared: the iPhone's languages, or English")
}

// MARK: Shift

section("shift: a tap gives one capital, then lowercase again") {
    let once = ShiftState.off.tapped(quick: false)
    check(once == .once, "off → once")
    check(once.afterLetter == .off, "one letter → off")
}

section("shift: a quick double tap locks capitals (caps lock), which stay") {
    let locked = ShiftState.off.tapped(quick: false).tapped(quick: true)
    check(locked == .locked, "double tap → locked")
    check(locked.afterLetter == .locked, "caps lock stays after letters")
    check(locked.tapped(quick: false) == .off, "a tap turns caps lock off")
}

section("shift: a slow second tap turns it off (no lock)") {
    check(ShiftState.once.tapped(quick: false) == .off, "slow tap → off")
    check(ShiftState.off.afterLetter == .off, "off stays off")
}

// MARK: Korean

section("Korean jamo join into syllables as they're typed (ㅎ + ㅏ + ㄴ → 한)") {
    var hangul = HangulComposer()
    var text = ""
    for jamo in ["ㅎ", "ㅏ", "ㄴ"] {
        let (delete, insert) = hangul.input(jamo)
        text = String(text.dropLast(delete)) + insert
    }
    check(text == "한", "ㅎㅏㄴ → 한 (got \(text))")
}

// MARK: Strings and right-to-left

section("only Arabic reads right to left; the three languages are there") {
    check(KeyboardStrings.forCode("ar").isRTL, "Arabic: RTL")
    check(!KeyboardStrings.forCode("fr").isRTL && !KeyboardStrings.forCode("en").isRTL, "French and English: LTR")
    check(KeyboardStrings.forCode("xx").code == "en", "any other language: English")
    check(KeyboardStrings.forCode("fr").backToKeys != KeyboardStrings.forCode("en").backToKeys, "French is translated")
    check(KeyboardStrings.forCode("ar").backToKeys != KeyboardStrings.forCode("en").backToKeys, "Arabic is translated")
}

section("free replies left: the right words for 0, 1, 2 and more") {
    let en = KeyboardStrings.forCode("en")
    check(en.freeRepliesLeft(0).contains("last"), "0: the last one")
    check(en.freeRepliesLeft(1) == "1 free reply left today", "1: singular")
    check(en.freeRepliesLeft(2) == "2 free replies left today", "2: plural")
    let ar = KeyboardStrings.forCode("ar")
    check(ar.freeRepliesLeft(2) != ar.freeRepliesLeft(3), "Arabic: dual for 2")
}

// MARK: The stand-in matches the keyboard

section("the options' stand-in has the same cases as OptionsPanel.swift") {
    let source = (try? String(contentsOfFile: "targets/keyboard/OptionsPanel.swift", encoding: .utf8)) ?? ""
    let line = source.split(separator: "\n").first { $0.contains("case rewrite") } ?? ""
    let real = line.replacingOccurrences(of: "case", with: "").split(separator: ",").map { $0.trimmingCharacters(in: .whitespaces) }
    check(real == KeyboardOption.allCases.map { "\($0)" }, "same cases, same order (real: \(real))")
    for option in KeyboardOption.allCases {
        check(KeyboardStrings.forCode("en").optionNames[option] != nil, "\(option) has a name")
    }
}

// MARK: Suggestions bar

section("the word being typed: letters of any script, apostrophes and hyphens inside it") {
    check(TypingSuggestions.currentWord(before: "I can't belive") == "belive", "last word")
    check(TypingSuggestions.currentWord(before: "I don't") == "don't", "apostrophe inside")
    check(TypingSuggestions.currentWord(before: "c’est aujourd’hui") == "aujourd’hui", "curly apostrophe")
    check(TypingSuggestions.currentWord(before: "rock-") == nil || TypingSuggestions.currentWord(before: "rock-") == "rock", "trailing hyphen not part of it")
    check(TypingSuggestions.currentWord(before: "hello ") == nil, "after a space: none")
    check(TypingSuggestions.currentWord(before: "hello.") == nil, "after punctuation: none")
    check(TypingSuggestions.currentWord(before: "") == nil, "empty: none")
    check(TypingSuggestions.currentWord(before: "شو كتدير") == "كتدير", "Arabic word")
    check(TypingSuggestions.currentWord(before: "wesh 3la") == "3la", "Arabizi with a digit")
}

section("suggestions keep the typed word's capitals") {
    check(TypingSuggestions.matchCase("hello", like: "Helo") == "Hello", "capitalized")
    check(TypingSuggestions.matchCase("hello", like: "HELO") == "HELLO", "all caps")
    check(TypingSuggestions.matchCase("hello", like: "helo") == "hello", "lowercase")
    check(TypingSuggestions.matchCase("hello", like: "I") == "Hello", "a single capital letter")
}

section("an unknown word: [typed] [fix, highlighted] [next], nothing applied on its own") {
    let s = TypingSuggestions.pick(typed: "belive", misspelled: true, fixes: ["believe", "belie"], completions: [])
    check(s.map(\.text) == ["belive", "believe", "belie"], "order (got \(s.map(\.text)))")
    check(s[0].kind == .typed && s[1].highlighted && !s[2].highlighted, "typed kept, fix highlighted")
}

section("a known word being typed: [typed] [completions], none highlighted") {
    let s = TypingSuggestions.pick(typed: "tomo", misspelled: false, fixes: ["tom"], completions: ["tomorrow", "tomato"])
    check(s.map(\.text) == ["tomo", "tomorrow", "tomato"], "completions (got \(s.map(\.text)))")
    check(!s.contains(where: \.highlighted), "nothing highlighted")
}

section("duplicates and the typed word itself are left out; nothing to show: empty") {
    let s = TypingSuggestions.pick(typed: "Hey", misspelled: false, fixes: [], completions: ["hey", "Hey", "heyy"])
    check(s.map(\.text) == ["Hey", "Heyy"], "no duplicates (got \(s.map(\.text)))")
    check(TypingSuggestions.pick(typed: "ok", misspelled: false, fixes: [], completions: []).isEmpty, "empty")
}

section("the user's own shortcut comes first, highlighted, as they wrote it") {
    let s = TypingSuggestions.pick(typed: "omw", misspelled: true, fixes: ["mow"], completions: [], shortcut: "On my way!")
    check(s.count >= 2 && s[1].text == "On my way!" && s[1].highlighted, "shortcut in the middle (got \(s.map(\.text)))")
}

section("putting a suggestion in: delete the typed word, type the suggestion and a space") {
    let r = TypingSuggestions.replacement(for: "belive", with: .init(text: "believe", kind: .fix))
    check(r.delete == 6 && r.insert == "believe ", "replace (got \(r))")
    check(TypingSuggestions.replacement(for: "كتدير", with: .init(text: "كتديري", kind: .completion)).delete == 5, "Arabic: counts letters")
}

// MARK: Crash notes

section("crash notes keep the library and symbol, never addresses") {
    let lines = CrashReporter.flittryFrames(["3   FlittryKeyboard   0x0000000102a3c4e8 $s15FlittryKeyboard4KeyV + 120"])
    check(lines.first == "FlittryKeyboard $s15FlittryKeyboard4KeyV + 120", "address dropped (got \(lines.first ?? ""))")
}

// MARK: Auto-correct (smart typing step 2)

section("auto-correct only puts in the highlighted fix of an unknown word") {
    let typo = TypingSuggestions.pick(typed: "teh", misspelled: true, fixes: ["the", "tech"], completions: [])
    check(TypingSuggestions.autocorrection(in: typo)?.text == "the", "teh → the")
    let known = TypingSuggestions.pick(typed: "hel", misspelled: false, fixes: [], completions: ["hello", "help"])
    check(TypingSuggestions.autocorrection(in: known) == nil, "a completion is never auto-corrected")
    let shortcut = TypingSuggestions.pick(typed: "omw", misspelled: false, fixes: [], completions: [], shortcut: "On my way!")
    check(TypingSuggestions.autocorrection(in: shortcut) == nil, "the user's shortcut is only suggested")
}

section("delete right after auto-correct puts the word back") {
    let undo = TypingSuggestions.undo(before: "see you the ", original: "teh", replacement: "the")
    check(undo?.delete == 4 && undo?.insert == "teh", "\"the \" → \"teh\"")
    check(TypingSuggestions.undo(before: "see you the x", original: "teh", replacement: "the") == nil, "not after more typing")
}

section("Darija and Arabizi are never fixed") {
    for word in ["wach", "Mzyan", "safi", "bghit", "inchallah", "daba", "wakha"] {
        check(LocalWords.isLocal(word), "\(word) is known")
    }
    for word in ["3la", "7biba", "m3ak", "sa7bi", "9lbi"] {
        check(LocalWords.isLocal(word), "\(word): Arabizi digits")
    }
    for word in ["teh", "recieve", "2024", "42"] {
        check(!LocalWords.isLocal(word), "\(word) is not")
    }
}

print("\n\(passed) checks passed, \(failures) failed")
exit(failures == 0 ? 0 : 1)

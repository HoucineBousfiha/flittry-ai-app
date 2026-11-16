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

// MARK: Crash notes

section("crash notes keep the library and symbol, never addresses") {
    let lines = CrashReporter.flittryFrames(["3   FlittryKeyboard   0x0000000102a3c4e8 $s15FlittryKeyboard4KeyV + 120"])
    check(lines.first == "FlittryKeyboard $s15FlittryKeyboard4KeyV + 120", "address dropped (got \(lines.first ?? ""))")
}

print("\n\(passed) checks passed, \(failures) failed")
exit(failures == 0 ? 0 : 1)

import Darwin
import Foundation

/// The keyboard's crash reports, without Sentry's full SDK (it would add megabytes to a keyboard,
/// which iOS stops when it uses too much memory). When the keyboard crashes, a short note is saved
/// in its own storage: what failed and where in Flittry's code, how much memory it used. Never
/// anything the user typed. The next time the keyboard opens with Full Access (it needs the
/// network), the note goes to Sentry (tag `component: keyboard`) and is deleted. A memory warning
/// from iOS is recorded too, at most once a day, to measure how much memory the keyboard uses.
/// Nothing is sent when the user turned Crash reports off in the app.
enum CrashReporter {
    private static let folder: URL? = {
        guard let caches = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first else { return nil }
        let url = caches.appendingPathComponent("flittry-crashes", isDirectory: true)
        try? FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
        return url
    }()
    private static var exceptionFile: URL? { folder?.appendingPathComponent("exception.json") }
    private static var signalFile: URL? { folder?.appendingPathComponent("signal.bin") }
    private static var installed = false

    /// Starts catching crashes. Call once, as early as possible.
    static func install() {
        guard !installed, exceptionFile != nil, let signalFile else { return }
        installed = true
        // A signal handler may only call a few safe functions: the path is made ready now.
        signalPath = strdup(signalFile.path)
        NSSetUncaughtExceptionHandler { exception in
            let note: [String: Any] = [
                "type": exception.name.rawValue,
                "value": String((exception.reason ?? "").prefix(300)),
                "frames": Array(CrashReporter.flittryFrames(exception.callStackSymbols).prefix(40)),
                "memoryMB": CrashReporter.footprintMB() ?? -1,
                "at": Date().timeIntervalSince1970,
            ]
            if let data = try? JSONSerialization.data(withJSONObject: note), let file = CrashReporter.exceptionFile {
                try? data.write(to: file)
            }
        }
        for sig in [SIGABRT, SIGSEGV, SIGBUS, SIGILL, SIGTRAP, SIGFPE] { signal(sig, onCrashSignal) }
    }

    /// The memory the keyboard uses now, in MB (what iOS counts against its limit).
    static func footprintMB() -> Int? {
        var info = task_vm_info_data_t()
        var count = mach_msg_type_number_t(MemoryLayout<task_vm_info_data_t>.size / MemoryLayout<natural_t>.size)
        let result = withUnsafeMutablePointer(to: &info) {
            $0.withMemoryRebound(to: integer_t.self, capacity: Int(count)) { task_info(mach_task_self_, task_flavor_t(TASK_VM_INFO), $0, &count) }
        }
        return result == KERN_SUCCESS ? Int(info.phys_footprint / 1_048_576) : nil
    }

    /// Only the lines about Flittry's own code (and the system's), never values: what failed, and where.
    static func flittryFrames(_ symbols: [String]) -> [String] {
        symbols.map { line in
            // "3   FlittryKeyboard  0x0000000102a3c4e8 $s15FlittryKeyboard... + 120": keep library and symbol.
            line.split(separator: " ", omittingEmptySubsequences: true).dropFirst().filter { !$0.hasPrefix("0x") }.joined(separator: " ")
        }
    }

    static let signalNames: [Int32: String] = [SIGABRT: "SIGABRT", SIGSEGV: "SIGSEGV", SIGBUS: "SIGBUS", SIGILL: "SIGILL", SIGTRAP: "SIGTRAP", SIGFPE: "SIGFPE"]

    /// Sends a crash saved last time, then deletes it. `enabled`: the app's Crash reports switch.
    static func sendPending(dsn: String?, environment: String?, enabled: Bool, hasFullAccess: Bool) {
        guard let exceptionFile, let signalFile else { return }
        let fm = FileManager.default
        let exception = (try? Data(contentsOf: exceptionFile)).flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String: Any] }
        let signalNumber = (try? Data(contentsOf: signalFile))?.first.map(Int32.init)
        guard exception != nil || signalNumber != nil else { return }
        let clear = {
            try? fm.removeItem(at: exceptionFile)
            try? fm.removeItem(at: signalFile)
        }
        guard enabled else { return clear() }
        guard hasFullAccess, let dsn else { return }

        let type: String
        let value: String
        var extra: [String: Any] = [:]
        if let exception {
            // An exception also raises SIGABRT: one crash, reported once, with the exception's details.
            type = exception["type"] as? String ?? "NSException"
            value = exception["value"] as? String ?? ""
            extra["frames"] = exception["frames"] ?? []
            if let mb = exception["memoryMB"] as? Int, mb >= 0 { extra["memory_mb"] = mb }
        } else {
            type = signalNames[signalNumber ?? 0] ?? "signal \(signalNumber ?? 0)"
            value = "The Flittry keyboard stopped (\(type))."
        }
        let event = baseEvent(level: "fatal", environment: environment, extra: extra, exception: ["type": type, "value": value, "mechanism": ["type": exception != nil ? "nsexception" : "signal", "handled": false]])
        ReportSender.sendEvent(event, dsn: dsn) { ok in if ok { clear() } }
    }

    /// iOS says the keyboard uses a lot of memory: recorded with how much, at most once a day.
    /// `screen`: what the keyboard was showing; `freed`: what it let go of (to find what fills memory).
    static func memoryWarning(dsn: String?, environment: String?, enabled: Bool, hasFullAccess: Bool, screen: String = "?", freed: [String] = []) {
        guard enabled, hasFullAccess, let dsn else { return }
        let key = "flittry.lastMemoryWarningReport"
        let last = UserDefaults.standard.double(forKey: key)
        let now = Date().timeIntervalSince1970
        guard now - last > 86_400 else { return }
        UserDefaults.standard.set(now, forKey: key)
        let mb = footprintMB() ?? -1
        var event = baseEvent(level: "warning", environment: environment, extra: ["memory_mb": mb, "screen": screen, "freed": freed.joined(separator: ",")], exception: nil)
        event["message"] = ["formatted": "Keyboard memory warning (\(mb) MB)"]
        ReportSender.sendEvent(event, dsn: dsn) { _ in }
    }

    private static func baseEvent(level: String, environment: String?, extra: [String: Any], exception: [String: Any]?) -> [String: Any] {
        let info = Bundle.main.infoDictionary
        let version = info?["CFBundleShortVersionString"] as? String ?? "?"
        let build = info?["CFBundleVersion"] as? String ?? "?"
        var event: [String: Any] = [
            "event_id": UUID().uuidString.replacingOccurrences(of: "-", with: "").lowercased(),
            "timestamp": Date().timeIntervalSince1970,
            // "other", not "cocoa": Sentry fills in the sender's IP address for "cocoa" events that
            // don't carry one. Flittry never sends or keeps it (privacy policy; security review).
            "platform": "other",
            "user": ["ip_address": NSNull()],
            "level": level,
            "logger": "flittry-keyboard",
            "environment": environment ?? "production",
            "release": "flittry-keyboard@\(version)+\(build)",
            "tags": ["component": "keyboard"],
            "contexts": ["os": ["name": "iOS", "version": ProcessInfo.processInfo.operatingSystemVersionString]],
            "extra": extra,
        ]
        if let exception { event["exception"] = ["values": [exception]] }
        return event
    }
}

/// Where the signal handler writes; set by `install`.
private var signalPath: UnsafeMutablePointer<CChar>?

/// A crash signal: writes its number (one byte, async-signal-safe calls only), then lets the crash
/// happen as usual.
private func onCrashSignal(_ sig: Int32) {
    if let path = signalPath {
        let fd = open(path, O_WRONLY | O_CREAT | O_TRUNC, 0o644)
        if fd >= 0 {
            var byte = UInt8(truncatingIfNeeded: sig)
            _ = write(fd, &byte, 1)
            close(fd)
        }
    }
    signal(sig, SIG_DFL)
    raise(sig)
}

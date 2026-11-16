import Foundation

/// Why a reply or a translation is reported. The reply reasons are the app's codes
/// (`REPORT_REASONS` in `src/lib/reports.ts`), so keyboard and app reports filter the same way in
/// Sentry; the translation ones exist only in the keyboard's Translate.
enum ReportReason: String, CaseIterable {
    case offensive, sexual, harassment, harmful, wrong, other
    case wrongMeaning = "wrong_meaning"
    case wrongLanguage = "wrong_language"
    case unnatural

    /// The replies' list.
    static let replyReasons: [ReportReason] = [.offensive, .sexual, .harassment, .harmful, .wrong, .other]
    /// Translate's list, about the translation itself ("other" is sent from the keyboard like the rest).
    static let translationReasons: [ReportReason] = [.wrongMeaning, .wrongLanguage, .unnatural, .offensive, .other]

    /// English, in the report itself, so every report reads the same in Sentry.
    var label: String {
        switch self {
        case .offensive: return "Offensive or hateful"
        case .sexual: return "Sexual or too explicit"
        case .harassment: return "Bullying or harassment"
        case .harmful: return "Dangerous or harmful"
        case .wrong: return "Wrong or makes no sense"
        case .other: return "Something else"
        case .wrongMeaning: return "Wrong meaning"
        case .wrongLanguage: return "Wrong language detected"
        case .unnatural: return "Sounds unnatural"
        }
    }
}

/// Sends a report about a reply (or a translation) to Sentry → User Feedback, in the same project as the app's reports.
///
/// The keyboard has no Sentry SDK (too heavy for its memory limit), so it posts one feedback
/// envelope to Sentry's intake itself, with the app's public DSN (shared by the app through the App
/// Group: `sentryDsn`). It needs the network, so Full Access, like the AI replies themselves.
/// The reported content is Flittry's reply, never the message the user pasted.
enum ReportSender {
    struct Report {
        let reason: ReportReason
        /// The reported reply (or every reply on screen, when reported from the header).
        let content: String
        let mood: String
        let appLanguage: String
        /// True while the replies are demo text (until M5).
        let demo: Bool
        /// What was reported: a reply, or a translation (the Translate panel).
        var kind: Kind = .reply
        /// Translations: the two languages ("fr", "en").
        var from: String?
        var to: String?

        enum Kind: String {
            case reply, translation
            /// Shorten or Expand's version of the user's message (`mood` holds which tool).
            case edit
        }
    }

    /// Calls `done(true)` once Sentry has the report, `done(false)` otherwise (no DSN, offline, no
    /// Full Access). `done` runs on the main queue.
    static func send(_ report: Report, dsn: String?, environment: String?, done: @escaping (Bool) -> Void) {
        guard let dsn, let target = Intake(dsn: dsn), let body = envelope(report, dsn: dsn, environment: environment) else {
            DispatchQueue.main.async { done(false) }
            return
        }
        var request = URLRequest(url: target.url, timeoutInterval: 15)
        request.httpMethod = "POST"
        request.setValue("application/x-sentry-envelope", forHTTPHeaderField: "Content-Type")
        request.setValue("Sentry sentry_version=7, sentry_key=\(target.publicKey), sentry_client=flittry-keyboard/1.0", forHTTPHeaderField: "X-Sentry-Auth")
        request.httpBody = body
        URLSession.shared.dataTask(with: request) { _, response, error in
            let ok = error == nil && ((response as? HTTPURLResponse).map { (200..<300).contains($0.statusCode) } ?? false)
            DispatchQueue.main.async { done(ok) }
        }.resume()
    }

    /// Sends any Sentry event (a crash, a memory warning: `CrashReporter`). `done` on the main queue.
    static func sendEvent(_ event: [String: Any], dsn: String, done: @escaping (Bool) -> Void) {
        guard let target = Intake(dsn: dsn),
              let headerData = try? JSONSerialization.data(withJSONObject: ["event_id": event["event_id"] ?? "", "sent_at": ISO8601DateFormatter().string(from: Date()), "dsn": dsn]),
              let eventData = try? JSONSerialization.data(withJSONObject: event),
              let itemHeader = try? JSONSerialization.data(withJSONObject: ["type": "event", "length": eventData.count]) else {
            DispatchQueue.main.async { done(false) }
            return
        }
        var body = Data()
        for part in [headerData, itemHeader, eventData] {
            body.append(part)
            body.append(0x0A)
        }
        var request = URLRequest(url: target.url, timeoutInterval: 15)
        request.httpMethod = "POST"
        request.setValue("application/x-sentry-envelope", forHTTPHeaderField: "Content-Type")
        request.setValue("Sentry sentry_version=7, sentry_key=\(target.publicKey), sentry_client=flittry-keyboard/1.0", forHTTPHeaderField: "X-Sentry-Auth")
        request.httpBody = body
        URLSession.shared.dataTask(with: request) { _, response, error in
            let ok = error == nil && ((response as? HTTPURLResponse).map { (200..<300).contains($0.statusCode) } ?? false)
            DispatchQueue.main.async { done(ok) }
        }.resume()
    }

    /// `https://<key>@<host>/<project>` → `https://<host>/api/<project>/envelope/` and the key.
    private struct Intake {
        let url: URL
        let publicKey: String

        init?(dsn: String) {
            guard let parts = URLComponents(string: dsn), let key = parts.user, let host = parts.host, let scheme = parts.scheme else { return nil }
            let project = parts.path.split(separator: "/").last.map(String.init) ?? ""
            guard !project.isEmpty else { return nil }
            let port = parts.port.map { ":\($0)" } ?? ""
            guard let url = URL(string: "\(scheme)://\(host)\(port)/api/\(project)/envelope/") else { return nil }
            self.url = url
            self.publicKey = key
        }
    }

    /// A Sentry envelope with one feedback event: header line, item header line, event JSON.
    private static func envelope(_ r: Report, dsn: String, environment: String?) -> Data? {
        let eventId = UUID().uuidString.replacingOccurrences(of: "-", with: "").lowercased()
        let now = Date()
        let iso = ISO8601DateFormatter().string(from: now)
        let screen = r.kind == .translation ? "keyboard/translate" : r.kind == .edit ? "keyboard/\(r.mood)" : "keyboard/replies"
        let what = r.kind == .translation ? "AI translation" : r.kind == .edit ? "AI \(r.mood)" : "AI reply"
        let message = "\(what) reported: \(r.reason.label)\n\nReported content: “\(r.content)”"
        var tags: [String: String] = [
            "report_kind": r.kind.rawValue,
            "report_reason": r.reason.rawValue,
            "report_source": "keyboard",
            "screen": screen,
            "mood": r.mood,
            "app_language": r.appLanguage,
            "demo_content": r.demo ? "yes" : "no",
        ]
        if let from = r.from { tags["translate_from"] = from }
        if let to = r.to { tags["translate_to"] = to }
        let event: [String: Any] = [
            "event_id": eventId,
            "timestamp": now.timeIntervalSince1970,
            // "other", not "cocoa": Sentry fills in the sender's IP address for "cocoa" events that
            // don't carry one. Flittry never sends or keeps it (privacy policy; security review).
            "platform": "other",
            "user": ["ip_address": NSNull()],
            "level": "info",
            "environment": environment ?? "production",
            "contexts": ["feedback": ["message": message, "source": "flittry-keyboard", "url": "flittry://\(screen)"]],
            "tags": tags,
        ]
        let header: [String: Any] = ["event_id": eventId, "sent_at": iso, "dsn": dsn]
        guard let headerData = try? JSONSerialization.data(withJSONObject: header),
              let eventData = try? JSONSerialization.data(withJSONObject: event),
              let itemHeader = try? JSONSerialization.data(withJSONObject: ["type": "feedback", "length": eventData.count]) else { return nil }
        var body = Data()
        body.append(headerData)
        body.append(0x0A)
        body.append(itemHeader)
        body.append(0x0A)
        body.append(eventData)
        body.append(0x0A)
        return body
    }
}

import Foundation

/// Asks Flittry's server for the three replies to a pasted message (`POST /api/replies`,
/// `src/app/api/replies+api.ts`) and for Translate (`POST /api/translate`). The server calls the AI; the keyboard only sends the message, the
/// mood and its own consent decision, with the guest token the app shares through the Keychain.
///
/// It needs the network, so Full Access (an iOS rule), and the app opened once (for the server's
/// address and the token). Nothing is kept: the replies live in the panel until it closes.
enum RepliesClient {
    enum Failure: Error, Equatable {
        /// No Full Access: iOS gives the keyboard no network, and no shared token.
        case needsFullAccess
        /// No server address or token yet: the app was never opened (or is too old).
        case needsApp
        /// Moderation stopped the replies: another mood may work.
        case blocked
        /// Sassy under 18.
        case adultOnly
        /// The server has no consent on record and none was sent.
        case needsConsent
        /// Shorten on a message that's already short.
        case alreadyShort
        /// A Flittry Plus feature (Translate, the tools, the user's own moods) on the free plan.
        case needsPlus
        /// The free plan's replies for today are used up.
        case quotaReached
        /// Plus's daily fair-use cap is reached.
        case fairUse
        /// The server paused the AI for a moment (`AI_PAUSED`): "back soon", try later.
        case paused
        /// This keyboard is older than the server's `MIN_APP_VERSION`: update Flittry.
        case updateRequired
        /// Offline, too slow, or the AI failed: try again.
        case failed
    }

    struct Request {
        let mood: Mood
        let message: String
        let appLanguage: String
        /// "Write new replies": the ones on screen, so the new ones are different.
        let previous: [String]
        let consent: AiConsent?
        /// Sassy's spice ("teasing", "bold", "fire"); nil for the other moods. The server only uses it for adults.
        var spice: String? = nil
        /// The user's gender from the app ("woman", "man", "nonbinary", "none"), so the replies speak
        /// as them even before the server has their profile. Nil: not known here.
        var gender: String? = nil
        /// Opened from Translate: also ask what each reply means in this language ("en", "fr", "ar").
        var explainIn: String? = nil
        /// One of the user's own moods (its id): the server writes in its voice (traits, note…).
        var customMoodId: String? = nil
        /// The texting style the keyboard knows (changed in its Settings panel, or the app's).
        var textingStyle: TextingStyleChoice? = nil
        /// Chat Memory (Plus): the saved conversations (`ChatMemory.json`). Nil: off.
        var memory: [String: Any]? = nil
    }

    /// Three replies and, when asked (from Translate), what each one means in the user's language.
    struct ReplySet {
        let replies: [String]
        let meanings: [String]?
        /// Free replies left today (free plan only; nil with Plus).
        var left: Int? = nil
        /// Chat Memory: which conversation the message continues (-1: a new one) and its new summary.
        var chat: (index: Int, summary: String)? = nil
        /// Chat Memory was sent on the free plan: the server left it out (the keyboard turns it off).
        var memoryRefused = false
    }

    private static let genders: Set<String> = ["woman", "man", "nonbinary", "none"]

    /// The keyboard waits up to this long for one try (the server's own limit is about 8 s).
    private static let timeout: TimeInterval = 10

    private static let session: URLSession = {
        let config = URLSessionConfiguration.ephemeral
        config.timeoutIntervalForRequest = timeout
        config.timeoutIntervalForResource = timeout
        config.waitsForConnectivity = false
        config.requestCachePolicy = .reloadIgnoringLocalCacheData
        config.urlCache = nil
        return URLSession(configuration: config)
    }()

    /// Calls `done` on the main queue with the replies or why there are none. One automatic retry
    /// when the network or the server fails (never after an answer like "blocked"). The caller
    /// ignores answers it no longer wants (the panel closed, or new replies were asked for).
    static func fetch(_ request: Request, apiUrl: String?, hasFullAccess: Bool, done: @escaping (Result<ReplySet, Failure>) -> Void) {
        var body: [String: Any] = [
            "mood": request.mood.rawValue,
            "message": String(request.message.prefix(2000)),
            "appLanguage": request.appLanguage,
            "aiConsent": consentJSON(request.consent),
        ]
        if let spice = request.spice, request.mood == .sassy { body["spice"] = spice }
        if let gender = request.gender, genders.contains(gender) { body["gender"] = gender }
        if !request.previous.isEmpty { body["previous"] = Array(request.previous.suffix(9)) }
        if let explainIn = request.explainIn, TranslatePanel.languages.contains(explainIn) { body["explainIn"] = explainIn }
        if let id = request.customMoodId, UUID(uuidString: id) != nil { body["customMoodId"] = id.lowercased() }
        if let style = request.textingStyle { body["textingStyle"] = ["laugh": style.laugh, "emojis": style.emojis, "length": style.length, "vibe": style.vibe] }
        if let memory = request.memory { body["memory"] = memory }
        post("/api/replies", body: body, apiUrl: apiUrl, hasFullAccess: hasFullAccess, as: RepliesAnswer.self, done: done) { answer in
            let replies = answer.replies.map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }.filter { !$0.isEmpty }
            let meanings = answer.meanings?.map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
            guard !replies.isEmpty else { return nil }
            var set = ReplySet(replies: replies, meanings: meanings?.count == replies.count ? meanings : nil, left: answer.left)
            if let chat = answer.chat { set.chat = (chat.index, chat.summary) }
            set.memoryRefused = answer.memory == "plus_required"
            return set
        }
    }

    private static var lastWarmUp = Date.distantPast

    /// Opens the connection to Flittry's server ahead of time (address lookup, encryption) when
    /// the user is about to ask for something (a message pasted, the tools opened), so the request
    /// itself starts sooner. A HEAD the server answers at once without running anything (405); no
    /// token, nothing sent. At most every 20 s. Main queue only.
    static func warmUp(apiUrl: String?, hasFullAccess: Bool) {
        guard hasFullAccess, Date().timeIntervalSince(lastWarmUp) > 20, let apiUrl, !apiUrl.isEmpty,
              let url = URL(string: apiUrl.trimmingCharacters(in: CharacterSet(charactersIn: "/")) + "/api/replies") else { return }
        lastWarmUp = Date()
        var request = URLRequest(url: url, timeoutInterval: 5)
        request.httpMethod = "HEAD"
        session.dataTask(with: request).resume()
    }

    /// Translate: the pasted text in `to`, and the text's own language as the server read it.
    struct Translation {
        let text: String
        let from: String?
    }

    /// `from`: only when the user picked the message's language (else the server finds it).
    static func translate(_ text: String, from: String?, to: String, consent: AiConsent?, gender: String?, apiUrl: String?, hasFullAccess: Bool, done: @escaping (Result<Translation, Failure>) -> Void) {
        var body: [String: Any] = ["text": String(text.prefix(2000)), "to": to, "aiConsent": consentJSON(consent)]
        if let from { body["from"] = from }
        if let gender, genders.contains(gender) { body["gender"] = gender }
        post("/api/translate", body: body, apiUrl: apiUrl, hasFullAccess: hasFullAccess, as: TranslationAnswer.self, done: done) { answer in
            let text = answer.translation.trimmingCharacters(in: .whitespacesAndNewlines)
            return text.isEmpty ? nil : Translation(text: text, from: answer.from == "und" ? nil : answer.from)
        }
    }

    /// Shorten, Expand or Rewrite the user's message ("shorten", "expand", "rewrite"). `previous`:
    /// versions already shown. `mood` / `spice`: Rewrite's (the space bar's mood, Sassy's spice).
    static func textTool(_ action: String, text: String, previous: [String], mood: Mood? = nil, spice: String? = nil, customMoodId: String? = nil, consent: AiConsent?, gender: String?, apiUrl: String?, hasFullAccess: Bool, done: @escaping (Result<String, Failure>) -> Void) {
        var body: [String: Any] = ["action": action, "text": String(text.prefix(2000)), "aiConsent": consentJSON(consent)]
        if let id = customMoodId, UUID(uuidString: id) != nil, action == "rewrite" { body["customMoodId"] = id.lowercased() }
        if let mood { body["mood"] = mood.rawValue }
        if let spice, mood == .sassy { body["spice"] = spice }
        if !previous.isEmpty { body["previous"] = Array(previous.suffix(5)) }
        if let gender, genders.contains(gender) { body["gender"] = gender }
        post("/api/text-tools", body: body, apiUrl: apiUrl, hasFullAccess: hasFullAccess, as: TextToolAnswer.self, done: done) { answer in
            let text = answer.text.trimmingCharacters(in: .whitespacesAndNewlines)
            return text.isEmpty ? nil : text
        }
    }

    private static func consentJSON(_ consent: AiConsent?) -> Any {
        consent.map { ["given": $0.given, "version": $0.version, "at": Int($0.at)] as [String: Any] } ?? NSNull()
    }

    /// POSTs `body` to Flittry's server with the guest token, decodes the answer as `T` and turns it
    /// into the value (`nil`: unusable). `done` runs on the main queue.
    private static func post<T: Decodable, Value>(_ path: String, body: [String: Any], apiUrl: String?, hasFullAccess: Bool, as type: T.Type, done: @escaping (Result<Value, Failure>) -> Void, value: @escaping (T) -> Value?) {
        let finish = { (result: Result<Value, Failure>) in DispatchQueue.main.async { done(result) } }
        guard hasFullAccess else { finish(.failure(.needsFullAccess)); return }
        guard let apiUrl, !apiUrl.isEmpty, let url = URL(string: apiUrl.trimmingCharacters(in: CharacterSet(charactersIn: "/")) + path),
              let token = SharedStore.guestToken() else {
            finish(.failure(.needsApp))
            return
        }
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        if let device = SharedStore.deviceKey() { request.setValue(device, forHTTPHeaderField: "X-Flittry-Device") }
        // The keyboard ships with the app: the same version (the server may ask old ones to update).
        if let version = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String { request.setValue(version, forHTTPHeaderField: "X-Flittry-Version") }
        request.httpBody = try? JSONSerialization.data(withJSONObject: body)
        send(request, retriesLeft: 1, finish: finish) { data, status in
            if status == 200, let answer = try? JSONDecoder().decode(T.self, from: data) {
                return value(answer).map { .success($0) } ?? .failure(.failed)
            }
            return .failure(failure(from: data))
        }
    }

    private static func send<Value>(_ request: URLRequest, retriesLeft: Int, finish: @escaping (Result<Value, Failure>) -> Void, parse: @escaping (Data, Int) -> Result<Value, Failure>) {
        let task = session.dataTask(with: request) { data, response, _ in
            let status = (response as? HTTPURLResponse)?.statusCode ?? 0
            let result: Result<Value, Failure> = data.map { parse($0, status) } ?? .failure(.failed)
            if case .failure(.failed) = result, retriesLeft > 0 {
                send(request, retriesLeft: retriesLeft - 1, finish: finish, parse: parse)
                return
            }
            finish(result)
        }
        task.resume()
    }

    private struct RepliesAnswer: Decodable {
        struct Chat: Decodable { let index: Int; let summary: String }
        let replies: [String]; let meanings: [String]?; let left: Int?; let chat: Chat?; let memory: String?
    }
    private struct TranslationAnswer: Decodable { let from: String; let translation: String }
    private struct TextToolAnswer: Decodable { let text: String }
    private struct ErrorAnswer: Decodable {
        struct Body: Decodable { let code: String }
        let error: Body
    }

    private static func failure(from data: Data) -> Failure {
        switch (try? JSONDecoder().decode(ErrorAnswer.self, from: data))?.error.code {
        case "ai_blocked": return .blocked
        case "mood_adult_only": return .adultOnly
        case "ai_consent_required": return .needsConsent
        case "already_short": return .alreadyShort
        case "plus_required": return .needsPlus
        case "quota_reached": return .quotaReached
        case "fair_use_reached": return .fairUse
        case "ai_paused": return .paused
        case "update_required": return .updateRequired
        // The token is unknown to the server (account deleted, other database): the app makes a new one.
        case "unauthorized": return .needsApp
        // The server wants this iPhone verified (App Attest): opening the app does it.
        case "device_not_verified": return .needsApp
        default: return .failed
        }
    }
}

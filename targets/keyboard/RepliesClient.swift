import Foundation

/// Asks Flittry's server for the three replies to a pasted message (`POST /api/replies`,
/// `src/app/api/replies+api.ts`). The server calls the AI; the keyboard only sends the message, the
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
    static func fetch(_ request: Request, apiUrl: String?, hasFullAccess: Bool, done: @escaping (Result<[String], Failure>) -> Void) {
        let finish = { (result: Result<[String], Failure>) in DispatchQueue.main.async { done(result) } }
        guard hasFullAccess else { finish(.failure(.needsFullAccess)); return }
        guard let apiUrl, !apiUrl.isEmpty, let url = URL(string: apiUrl.trimmingCharacters(in: CharacterSet(charactersIn: "/")) + "/api/replies"),
              let token = SharedStore.guestToken() else {
            finish(.failure(.needsApp))
            return
        }

        var urlRequest = URLRequest(url: url)
        urlRequest.httpMethod = "POST"
        urlRequest.setValue("application/json", forHTTPHeaderField: "Content-Type")
        urlRequest.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        var body: [String: Any] = [
            "mood": request.mood.rawValue,
            "message": String(request.message.prefix(2000)),
            "appLanguage": request.appLanguage,
            "aiConsent": request.consent.map { ["given": $0.given, "version": $0.version, "at": Int($0.at)] as [String: Any] } ?? NSNull(),
        ]
        if let spice = request.spice, request.mood == .sassy { body["spice"] = spice }
        if let gender = request.gender, genders.contains(gender) { body["gender"] = gender }
        if !request.previous.isEmpty { body["previous"] = Array(request.previous.suffix(9)) }
        urlRequest.httpBody = try? JSONSerialization.data(withJSONObject: body)

        send(urlRequest, retriesLeft: 1, finish: finish)
    }

    private static func send(_ request: URLRequest, retriesLeft: Int, finish: @escaping (Result<[String], Failure>) -> Void) {
        let task = session.dataTask(with: request) { data, response, _ in
            let status = (response as? HTTPURLResponse)?.statusCode ?? 0
            let result = parse(data: data, status: status)
            if case .failure(.failed) = result, retriesLeft > 0 {
                send(request, retriesLeft: retriesLeft - 1, finish: finish)
                return
            }
            finish(result)
        }
        task.resume()
    }

    private struct Answer: Decodable { let replies: [String] }
    private struct ErrorAnswer: Decodable {
        struct Body: Decodable { let code: String }
        let error: Body
    }

    private static func parse(data: Data?, status: Int) -> Result<[String], Failure> {
        guard let data else { return .failure(.failed) }
        if status == 200, let answer = try? JSONDecoder().decode(Answer.self, from: data) {
            let replies = answer.replies.map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }.filter { !$0.isEmpty }
            return replies.isEmpty ? .failure(.failed) : .success(replies)
        }
        switch (try? JSONDecoder().decode(ErrorAnswer.self, from: data))?.error.code {
        case "ai_blocked": return .failure(.blocked)
        case "mood_adult_only": return .failure(.adultOnly)
        case "ai_consent_required": return .failure(.needsConsent)
        // The token is unknown to the server (account deleted, other database): the app makes a new one.
        case "unauthorized": return .failure(.needsApp)
        default: return .failure(.failed)
        }
    }
}

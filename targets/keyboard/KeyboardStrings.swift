import Foundation

/// The keyboard's AI consent card. Same facts as the app's `aiConsent` text (src/i18n) and
/// `src/lib/aiDisclosure.ts`: what is sent, to OpenAI, what never is, the user's choice.
struct AiConsentText {
    let title: String
    let sent: String
    let never: String
    let protect: String
    let change: String
    let agree: String
    let notNow: String
}

/// The Full Access setup guide (`FullAccessPanel`): shown when an AI action is tapped without it.
struct FullAccessGuideText {
    let title: String
    let lead: String
    /// The four steps, in order: Settings, General → Keyboard, Keyboards → Flittry, the switch.
    let steps: [String]
}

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
    /// The small chip in the field when there is something to paste.
    let paste: String
    /// Pasted by the field until the real paste comes (M5).
    let demoMessage: String
    /// The indigo button in the paste field.
    let generate: String
    /// The same button once replies are showing: write new ones.
    let regenerate: String
    /// While the replies are being written: "Sassy is writing…".
    let writing: (String) -> String
    /// Back from the replies to the keys.
    let backToKeys: String
    /// VoiceOver hint on a word suggestion.
    let suggestionHint: String
    /// The keyboard's Settings panel (no button to the app: App Store 4.4.1).
    let settingsTitle: String
    let keyboardAppearance: String
    /// Device, Light, Dark.
    let appearanceModes: [String]
    let writingLanguagesTitle: String
    let writingLanguagesHint: String
    let maxLanguages: String
    let textingStyleTitle: String
    /// The four this-or-that pairs, as in the app: laugh, emojis, length, vibe.
    let stylePairs: [[String]]
    let settingsLocalOnly: String
    let allSettingsInApp: String
    /// Chat Memory (Plus) in the Settings panel: title, what it does, Off / On, forget, notes.
    let chatMemoryTitle: String
    let chatMemoryHint: String
    let chatMemoryModes: [String]
    let chatMemoryForget: String
    let chatMemoryForgotten: String
    let chatMemoryPlusOnly: String
    let chatMemoryNeedsFullAccess: String
    /// Chat Memory in the replies panel: the 🧠 sign, its first-time note, Forget this chat.
    let chatRemembered: String
    let chatRememberedFirst: String
    let forgetThisChat: String
    let forgotThisChat: String
    /// How many conversations are remembered (Settings panel).
    let chatMemoryCount: (Int) -> String
    /// Chat Memory's nudge in the replies panel (a second paste from the same chat).
    let memoryNudgePlus: String
    let memoryNudgeTurnOn: String
    let memoryNudgeFree: String
    let memoryNudgeGetPlus: String
    let chatMemoryTurnedOn: String
    /// Auto-correct in the Settings panel: the title, Off / On, and what it does.
    let autocorrectTitle: String
    let autocorrectModes: [String]
    let autocorrectHint: String
    /// Emoji category titles, by id (see Emoji.json).
    let categories: [String: String]
    /// The flag in the replies header (also: long-press a reply).
    let report: String
    let reportTitle: String
    let reportReasons: [ReportReason: String]
    /// Translate's report: its own title (its reasons are in `reportReasons` too).
    let translateReportTitle: String
    let reportCancel: String
    /// The options button at the end of the paste field, and the tools it opens.
    let options: String
    let optionNames: [KeyboardOption: String]
    /// Shown for a moment after picking a tool that isn't built yet.
    let comingSoon: String
    /// When iOS doesn't let the keyboard open the app's Settings.
    let openSettingsFailed: String
    /// Translate (from the options grid).
    let languageNames: [String: String]
    let translateFrom: String
    let translateTo: String
    /// Translate with nothing pasted yet.
    let translatePasteHint: String
    /// Translate's main button: Flittry writes replies to the translated message.
    let reply: String
    let replyHint: String
    let translating: String
    let translateAgain: String
    let copy: String
    let listen: String
    /// The Listen button while the translation is being read.
    let stopListening: String
    let copied: String
    let copyNeedsAccess: String
    /// The Moods panel.
    let flittryMoods: String
    let yourMoods: String
    let createMood: String
    /// Tapping Sassy under 18, or a custom mood kept after Plus ended.
    let adultOnly: String
    let needsPlus: String
    /// Ordering the space bar's moods (Moods panel → Order).
    let orderMoods: String
    let spaceBarTitle: String
    let onSpaceBar: String
    let tapToAdd: String
    let restore: String
    let orderDone: String
    let spaceBarFull: String
    let keepOneMood: String
    let slotHint: String
    let moveEarlier: String
    let moveLater: String
    let reportSent: String
    let reportFailed: String
    /// The replies panel when writing failed: what happened, and its button.
    let repliesFailed: String
    let tryAgain: String
    /// Moderation stopped the replies: another mood may work.
    let repliesBlocked: String
    let pickMood: String
    /// No Full Access (no network), or the app never opened (no server address or token yet).
    let repliesNeedFullAccess: String
    let repliesNeedApp: String
    let openFlittry: String
    /// Shorten and Expand.
    let shortening: String
    /// Rewrite's title and loading line, with the mood's name: "Your message in Sassy", "Sassy is rewriting…".
    let rewriteTitle: (String) -> String
    let rewriting: (String) -> String
    let expanding: String
    let replaceMessage: String
    let useText: String
    let alreadyShort: String
    let toolFailed: String
    let toolNeedsText: String
    let toolNeedsFullAccess: String
    let toolNeedsApp: String
    /// Flittry Plus: a Plus tool, the free day's replies used, Plus's daily cap, and the button to the paywall.
    let plusNeeded: String
    let quotaReached: String
    let fairUseReached: String
    /// The server's switches: the AI paused for a moment, or this version too old.
    let aiPaused: String
    let updateRequired: String
    let getPlus: String
    /// Where to go instead (a keyboard may not open apps, App Store 4.4.1).
    let plusInApp: String
    let createInApp: String
    /// Free plan: replies left today, after each one (0: that was the last).
    let freeRepliesLeft: (Int) -> String
    /// Translate when it failed, without Full Access, or before the app was opened.
    let translateFailed: String
    /// Translate's language search (from the language list), and when nothing matches.
    let searchLanguage: String
    let noLanguage: String
    let translateNeedsFullAccess: String
    let translateNeedsApp: String
    /// Sassy's spice chips in the replies header (by level id), and what VoiceOver calls them.
    let spiceLevels: [String: String]
    let spiceTitle: String
    /// The AI consent card (App Store 5.1.1(i)): shown before the first reply, rewrite or translation.
    let aiConsent: AiConsentText
    /// The Full Access setup guide.
    let fullAccessGuide: FullAccessGuideText

    var isRTL: Bool { code == "ar" }

    /// "en", "fr" or "ar".
    static func language(appLanguage: String?) -> String {
        let supported = ["en", "fr", "ar"]
        if let appLanguage, supported.contains(appLanguage) { return appLanguage }
        return Locale.preferredLanguages.lazy.map { String($0.prefix(2)) }.first { supported.contains($0) } ?? "en"
    }

    /// One of the three languages by code (English for any other).
    static func forCode(_ code: String) -> KeyboardStrings {
        switch code {
        case "fr": return .fr
        case "ar": return .ar
        default: return .en
        }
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
        paste: "Paste",
        demoMessage: "so… what are we? 👀",
        generate: "Write replies",
        regenerate: "Write new replies",
        writing: { "\($0) is writing…" },
        backToKeys: "Back to the keyboard",
        suggestionHint: "Replaces the word you’re typing",
        settingsTitle: "Settings",
        keyboardAppearance: "Keyboard appearance",
        appearanceModes: ["Device", "Light", "Dark"],
        writingLanguagesTitle: "Writing languages",
        writingLanguagesHint: "Up to 3. The language key switches between them.",
        maxLanguages: "Up to 3 languages",
        textingStyleTitle: "Your texting style",
        stylePairs: [["haha", "lol"], ["Emojis 😍", "No emojis"], ["Long", "Short"], ["Sweet", "Chaotic"]],
        settingsLocalOnly: "Without Full Access, these changes stay in the keyboard.",
        allSettingsInApp: "You’ll find all your settings in the Flittry app.",
        chatMemoryTitle: "Chat Memory",
        chatMemoryHint: "Flittry remembers each conversation (the messages you paste and the replies you pick) so your replies follow the chat. It stays on this iPhone, goes with your requests for replies, and is forgotten after 48 hours.",
        chatMemoryModes: ["Off", "On"],
        chatMemoryForget: "Forget my conversations",
        chatMemoryForgotten: "Conversations forgotten",
        chatMemoryPlusOnly: "Chat Memory is part of Flittry Plus. Get it in the Flittry app 👑",
        chatMemoryNeedsFullAccess: "Chat Memory needs Full Access.",
        chatRemembered: "Flittry remembered this chat",
        chatRememberedFirst: "🧠 Flittry remembered this chat. Keep pasting each new message.",
        forgetThisChat: "Forget this chat",
        forgotThisChat: "Chat forgotten",
        chatMemoryCount: { n in n == 0 ? "Nothing remembered yet" : n == 1 ? "Remembering 1 conversation" : "Remembering \(n) conversations" },
        memoryNudgePlus: "Same chat? 🧠 Let Flittry remember it",
        memoryNudgeTurnOn: "Turn on",
        memoryNudgeFree: "🧠 With Plus, Flittry would remember this chat",
        memoryNudgeGetPlus: "Plus",
        chatMemoryTurnedOn: "🧠 Chat Memory is on. Keep pasting each new message.",
        autocorrectTitle: "Auto-correct",
        autocorrectModes: ["Off", "On"],
        autocorrectHint: "On: a misspelled word is fixed when you type a space. Delete right after to undo. Off: the fix is only suggested above the keys.",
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
        reportReasons: [.offensive: "Offensive", .sexual: "Too explicit", .harassment: "Bullying", .harmful: "Harmful", .wrong: "Makes no sense", .other: "Something else", .wrongMeaning: "Wrong meaning", .wrongLanguage: "Wrong language", .unnatural: "Sounds unnatural"],
        translateReportTitle: "What’s wrong with this translation?",
        reportCancel: "Cancel",
        options: "More options",
        optionNames: [.rewrite: "Rewrite", .shorten: "Shorten", .expand: "Expand", .translate: "Translate", .moods: "Moods", .settings: "Settings"],
        comingSoon: "Coming soon",
        openSettingsFailed: "Open Flittry to see your settings",
        languageNames: ["en": "English", "fr": "Français", "ar": "العربية"],
        translateFrom: "Translate from",
        translateTo: "Translate to",
        translatePasteHint: "Paste a message to translate it",
        reply: "Reply to this message",
        replyHint: "Flittry suggests replies you can send",
        translating: "Translating…",
        translateAgain: "Translate again",
        copy: "Copy",
        listen: "Listen",
        stopListening: "Stop",
        copied: "Copied",
        copyNeedsAccess: "Turn on Full Access to copy",
        flittryMoods: "Flittry moods",
        yourMoods: "Your moods",
        createMood: "Create",
        adultOnly: "Sassy is for 18+",
        needsPlus: "This mood needs Flittry Plus",
        orderMoods: "Order",
        spaceBarTitle: "Space bar moods",
        onSpaceBar: "On the space bar · hold to move",
        tapToAdd: "Tap to add",
        restore: "Restore",
        orderDone: "Done",
        spaceBarFull: "The space bar holds 5 moods. Remove one first.",
        keepOneMood: "Keep at least one mood",
        slotHint: "Tap to remove. Hold and drag to move.",
        moveEarlier: "Move left",
        moveLater: "Move right",
        reportSent: "Thanks, we’ll look into it.",
        reportFailed: "Couldn’t send. Check Full Access and your connection.",
        repliesFailed: "Flittry couldn’t write this time. Check your connection and try again.",
        tryAgain: "Try again",
        repliesBlocked: "I can’t answer this one in this mood. Try another one?",
        pickMood: "Pick a mood",
        repliesNeedFullAccess: "To write replies, Flittry needs Full Access: Settings → General → Keyboard → Keyboards → Flittry.",
        repliesNeedApp: "Open the Flittry app once so the keyboard can write replies.",
        openFlittry: "Open Flittry",
        shortening: "Shortening…",
        rewriteTitle: { "Your message in \($0)" },
        rewriting: { "\($0) is rewriting…" },
        expanding: "Expanding…",
        replaceMessage: "Replace my message",
        useText: "Type it in",
        alreadyShort: "This one is already short and sweet.",
        toolFailed: "Couldn’t do it this time. Tap Try again.",
        toolNeedsText: "Type or paste a message first",
        toolNeedsFullAccess: "This needs Full Access: Settings → General → Keyboard → Keyboards → Flittry.",
        toolNeedsApp: "Open the Flittry app once so the keyboard can do this.",
        plusNeeded: "This is part of Flittry Plus.",
        quotaReached: "You used your free replies for today. Get Flittry Plus for more, or come back tomorrow.",
        fairUseReached: "You’ve reached today’s limit. It resets at midnight.",
        aiPaused: "Flittry’s AI is taking a short break. Try again in a little while.",
        updateRequired: "Update Flittry in the App Store to keep using the replies and tools.",
        getPlus: "Get Flittry Plus",
        plusInApp: "Open the Flittry app to get Flittry Plus 👑",
        createInApp: "Create your own mood in the Flittry app ✨",
        freeRepliesLeft: { left in left == 0 ? "That was your last free reply for today" : left == 1 ? "1 free reply left today" : "\(left) free replies left today" },
        translateFailed: "Couldn’t translate this time. Tap Translate again.",
        searchLanguage: "Search a language",
        noLanguage: "No language found",
        translateNeedsFullAccess: "Translate needs Full Access: Settings → General → Keyboard → Keyboards → Flittry.",
        translateNeedsApp: "Open the Flittry app once so the keyboard can translate.",
        spiceLevels: ["teasing": "Teasing", "bold": "Bold", "fire": "Fire"],
        spiceTitle: "Spice level",
        aiConsent: AiConsentText(
            title: "Let Flittry use AI?",
            sent: "To write it, Flittry sends the message you pasted, your mood, writing languages, gender and texting style to OpenAI, the AI service behind its replies, through Flittry’s server.",
            never: "Never sent: what you type on the keys, your other chats, contacts, name or email.",
            protect: "Not used to train AI. Flittry doesn’t save your messages; OpenAI may keep them up to 30 days for safety checks.",
            change: "Change it anytime in the Flittry app: Settings → Privacy & data.",
            agree: "I agree",
            notNow: "Not now"
        ),
        fullAccessGuide: FullAccessGuideText(
            title: "Turn on Full Access",
            lead: "Flittry’s AI needs it to reach the internet. Typing works without it, and what you type on the keys is never sent.",
            steps: ["Open Settings", "General → Keyboard", "Keyboards → Flittry", "Allow Full Access"]
        )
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
        paste: "Coller",
        demoMessage: "bon… on est quoi, nous ? 👀",
        generate: "Écrire des réponses",
        regenerate: "Écrire d’autres réponses",
        writing: { "\($0) écrit…" },
        backToKeys: "Retour au clavier",
        suggestionHint: "Remplace le mot que tu tapes",
        settingsTitle: "Réglages",
        keyboardAppearance: "Apparence du clavier",
        appearanceModes: ["Appareil", "Clair", "Sombre"],
        writingLanguagesTitle: "Langues d’écriture",
        writingLanguagesHint: "Jusqu’à 3. La touche de langue passe de l’une à l’autre.",
        maxLanguages: "3 langues maximum",
        textingStyleTitle: "Ton style de texto",
        stylePairs: [["haha", "mdr"], ["Emojis 😍", "Sans emojis"], ["Long", "Court"], ["Tendre", "Chaotique"]],
        settingsLocalOnly: "Sans l’Accès complet, ces changements restent dans le clavier.",
        allSettingsInApp: "Tous tes réglages sont dans l’app Flittry.",
        chatMemoryTitle: "Mémoire des conversations",
        chatMemoryHint: "Flittry se souvient de chaque conversation (les messages que tu colles et les réponses que tu choisis) pour que tes réponses suivent la discussion. Elle reste sur cet iPhone, part avec tes demandes de réponses et s’efface après 48 heures.",
        chatMemoryModes: ["Désactivée", "Activée"],
        chatMemoryForget: "Oublier mes conversations",
        chatMemoryForgotten: "Conversations oubliées",
        chatMemoryPlusOnly: "La mémoire des conversations fait partie de Flittry Plus. Passe à Plus dans l’app Flittry 👑",
        chatMemoryNeedsFullAccess: "La mémoire des conversations a besoin de l’Accès complet.",
        chatRemembered: "Flittry s’est souvenu de cette discussion",
        chatRememberedFirst: "🧠 Flittry s’est souvenu de cette discussion. Continue de coller chaque nouveau message.",
        forgetThisChat: "Oublier cette discussion",
        forgotThisChat: "Discussion oubliée",
        chatMemoryCount: { n in n == 0 ? "Rien en mémoire pour l’instant" : n == 1 ? "1 conversation en mémoire" : "\(n) conversations en mémoire" },
        memoryNudgePlus: "Même discussion ? 🧠 Laisse Flittry s’en souvenir",
        memoryNudgeTurnOn: "Activer",
        memoryNudgeFree: "🧠 Avec Plus, Flittry se souviendrait de cette discussion",
        memoryNudgeGetPlus: "Plus",
        chatMemoryTurnedOn: "🧠 Mémoire activée. Colle chaque nouveau message.",
        autocorrectTitle: "Correction auto",
        autocorrectModes: ["Désactivée", "Activée"],
        autocorrectHint: "Activée : un mot mal écrit est corrigé quand tu tapes une espace. Efface juste après pour annuler. Désactivée : la correction est seulement proposée au-dessus des touches.",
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
        reportReasons: [.offensive: "Offensant", .sexual: "Trop explicite", .harassment: "Harcèlement", .harmful: "Nuisible", .wrong: "Incohérent", .other: "Autre chose", .wrongMeaning: "Mauvais sens", .wrongLanguage: "Mauvaise langue", .unnatural: "Pas naturel"],
        translateReportTitle: "Qu’est-ce qui ne va pas avec cette traduction ?",
        reportCancel: "Annuler",
        options: "Plus d’options",
        optionNames: [.rewrite: "Réécrire", .shorten: "Raccourcir", .expand: "Développer", .translate: "Traduire", .moods: "Humeurs", .settings: "Réglages"],
        comingSoon: "Bientôt disponible",
        openSettingsFailed: "Ouvre Flittry pour voir tes réglages",
        languageNames: ["en": "English", "fr": "Français", "ar": "العربية"],
        translateFrom: "Traduire depuis",
        translateTo: "Traduire en",
        translatePasteHint: "Colle un message pour le traduire",
        reply: "Répondre à ce message",
        replyHint: "Flittry te propose des réponses à envoyer",
        translating: "Traduction…",
        translateAgain: "Retraduire",
        copy: "Copier",
        listen: "Écouter",
        stopListening: "Arrêter",
        copied: "Copié",
        copyNeedsAccess: "Active l’accès complet pour copier",
        flittryMoods: "Humeurs Flittry",
        yourMoods: "Tes humeurs",
        createMood: "Créer",
        adultOnly: "Rebelle est réservé aux 18+",
        needsPlus: "Cette humeur demande Flittry Plus",
        orderMoods: "Ordre",
        spaceBarTitle: "Humeurs de la barre d’espace",
        onSpaceBar: "Sur la barre d’espace · maintiens pour déplacer",
        tapToAdd: "Touche pour ajouter",
        restore: "Rétablir",
        orderDone: "OK",
        spaceBarFull: "La barre d’espace a 5 humeurs. Retires-en une d’abord.",
        keepOneMood: "Garde au moins une humeur",
        slotHint: "Touche pour retirer. Maintiens et glisse pour déplacer.",
        moveEarlier: "Déplacer à gauche",
        moveLater: "Déplacer à droite",
        reportSent: "Merci, on s’en occupe.",
        reportFailed: "Échec de l’envoi. Vérifie l’accès complet et ta connexion.",
        repliesFailed: "Flittry n’a pas pu écrire cette fois. Vérifie ta connexion et réessaie.",
        tryAgain: "Réessayer",
        repliesBlocked: "Je ne peux pas répondre à ça dans cette humeur. Tu en essaies une autre ?",
        pickMood: "Choisir une humeur",
        repliesNeedFullAccess: "Pour écrire des réponses, Flittry a besoin de l’accès complet : Réglages → Général → Clavier → Claviers → Flittry.",
        repliesNeedApp: "Ouvre l’app Flittry une fois pour que le clavier puisse écrire des réponses.",
        openFlittry: "Ouvrir Flittry",
        shortening: "Raccourcissement…",
        rewriteTitle: { "Ton message en mode \($0)" },
        rewriting: { "\($0) réécrit…" },
        expanding: "Développement…",
        replaceMessage: "Remplacer mon message",
        useText: "L’écrire",
        alreadyShort: "Ce message est déjà bien court.",
        toolFailed: "Ça n’a pas marché cette fois. Touche Réessayer.",
        toolNeedsText: "Écris ou colle d’abord un message",
        toolNeedsFullAccess: "Il faut l’accès complet : Réglages → Général → Clavier → Claviers → Flittry.",
        toolNeedsApp: "Ouvre l’app Flittry une fois pour que le clavier puisse le faire.",
        plusNeeded: "Ça fait partie de Flittry Plus.",
        quotaReached: "Tu as utilisé tes réponses gratuites du jour. Passe à Flittry Plus pour en avoir plus, ou reviens demain.",
        fairUseReached: "Tu as atteint la limite du jour. Elle repart à zéro à minuit.",
        aiPaused: "L’IA de Flittry fait une courte pause. Réessaie dans un petit moment.",
        updateRequired: "Mets Flittry à jour dans l’App Store pour continuer à utiliser les réponses et les outils.",
        getPlus: "Passer à Flittry Plus",
        plusInApp: "Ouvre l’app Flittry pour passer à Flittry Plus 👑",
        createInApp: "Crée ta propre humeur dans l’app Flittry ✨",
        freeRepliesLeft: { left in left == 0 ? "C’était ta dernière réponse gratuite du jour" : left == 1 ? "Encore 1 réponse gratuite aujourd’hui" : "Encore \(left) réponses gratuites aujourd’hui" },
        translateFailed: "La traduction n’a pas marché. Touche Retraduire.",
        searchLanguage: "Chercher une langue",
        noLanguage: "Aucune langue trouvée",
        translateNeedsFullAccess: "Traduire demande l’accès complet : Réglages → Général → Clavier → Claviers → Flittry.",
        translateNeedsApp: "Ouvre l’app Flittry une fois pour que le clavier puisse traduire.",
        spiceLevels: ["teasing": "Taquin", "bold": "Audacieux", "fire": "Feu"],
        spiceTitle: "Niveau de piquant",
        aiConsent: AiConsentText(
            title: "Laisser Flittry utiliser l’IA ?",
            sent: "Pour l’écrire, Flittry envoie le message collé, ton humeur, tes langues d’écriture, ton genre et ton style à OpenAI, le service d’IA derrière ses réponses, via le serveur de Flittry.",
            never: "Jamais envoyé : ce que tu tapes sur les touches, tes autres discussions, tes contacts, ton nom ou ton e-mail.",
            protect: "Jamais utilisé pour entraîner l’IA. Flittry n’enregistre pas tes messages ; OpenAI peut les garder jusqu’à 30 jours pour des contrôles de sécurité.",
            change: "Tu peux changer d’avis dans l’app Flittry : Réglages → Confidentialité et données.",
            agree: "J’accepte",
            notNow: "Plus tard"
        ),
        fullAccessGuide: FullAccessGuideText(
            title: "Active l’accès complet",
            lead: "L’IA de Flittry en a besoin pour accéder à internet. Le clavier marche sans, et ce que tu tapes sur les touches n’est jamais envoyé.",
            steps: ["Ouvre Réglages", "Général → Clavier", "Claviers → Flittry", "Autoriser l’accès complet"]
        )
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
        paste: "لصق",
        demoMessage: "إذن… ما وضعنا بالضبط؟ 👀",
        generate: "اكتب ردودًا",
        regenerate: "اكتب ردودًا أخرى",
        writing: { "\($0) يكتب…" },
        backToKeys: "العودة إلى لوحة المفاتيح",
        suggestionHint: "يستبدل الكلمة التي تكتبها",
        settingsTitle: "الإعدادات",
        keyboardAppearance: "مظهر لوحة المفاتيح",
        appearanceModes: ["الجهاز", "فاتح", "داكن"],
        writingLanguagesTitle: "لغات الكتابة",
        writingLanguagesHint: "حتى 3 لغات. زر اللغة يبدّل بينها.",
        maxLanguages: "3 لغات كحد أقصى",
        textingStyleTitle: "أسلوبك في الكتابة",
        stylePairs: [["هههه", "لول"], ["إيموجي 😍", "بدون إيموجي"], ["طويل", "قصير"], ["لطيف", "فوضوي"]],
        settingsLocalOnly: "دون «السماح بالوصول الكامل»، تبقى هذه التغييرات في لوحة المفاتيح.",
        allSettingsInApp: "تجد كل إعداداتك في تطبيق Flittry.",
        chatMemoryTitle: "ذاكرة المحادثات",
        chatMemoryHint: "يتذكّر Flittry كل محادثة (الرسائل التي تلصقها والردود التي تختارها) لتتابع ردودك سياق الدردشة. تبقى على هذا الآيفون، وتُرسَل مع طلبات الردود، وتُمحى بعد 48 ساعة.",
        chatMemoryModes: ["متوقفة", "مفعّلة"],
        chatMemoryForget: "امسح محادثاتي",
        chatMemoryForgotten: "تم مسح المحادثات",
        chatMemoryPlusOnly: "ذاكرة المحادثات جزء من Flittry Plus. احصل عليه من تطبيق Flittry 👑",
        chatMemoryNeedsFullAccess: "تحتاج ذاكرة المحادثات إلى «السماح بالوصول الكامل».",
        chatRemembered: "تذكّر Flittry هذه الدردشة",
        chatRememberedFirst: "🧠 تذكّر Flittry هذه الدردشة. واصل لصق كل رسالة جديدة.",
        forgetThisChat: "امسح هذه الدردشة",
        forgotThisChat: "تم مسح الدردشة",
        chatMemoryCount: { n in n == 0 ? "لا شيء محفوظ بعد" : n == 1 ? "محادثة واحدة محفوظة" : n == 2 ? "محادثتان محفوظتان" : "\(n) محادثات محفوظة" },
        memoryNudgePlus: "نفس الدردشة؟ 🧠 دع Flittry يتذكّرها",
        memoryNudgeTurnOn: "فعّل",
        memoryNudgeFree: "🧠 مع Plus، سيتذكّر Flittry هذه الدردشة",
        memoryNudgeGetPlus: "Plus",
        chatMemoryTurnedOn: "🧠 الذاكرة مفعّلة. الصق كل رسالة جديدة.",
        autocorrectTitle: "التصحيح التلقائي",
        autocorrectModes: ["متوقف", "مفعّل"],
        autocorrectHint: "مفعّل: تُصحَّح الكلمة الخاطئة عند كتابة مسافة. احذف بعدها مباشرة للتراجع. متوقف: يُقترح التصحيح فقط فوق المفاتيح.",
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
        reportReasons: [.offensive: "مسيء", .sexual: "صريح جدًا", .harassment: "تنمّر", .harmful: "مؤذٍ", .wrong: "غير منطقي", .other: "شيء آخر", .wrongMeaning: "المعنى خاطئ", .wrongLanguage: "لغة خاطئة", .unnatural: "غير طبيعية"],
        translateReportTitle: "ما المشكلة في هذه الترجمة؟",
        reportCancel: "إلغاء",
        options: "خيارات أخرى",
        optionNames: [.rewrite: "إعادة صياغة", .shorten: "اختصار", .expand: "توسيع", .translate: "ترجمة", .moods: "الأمزجة", .settings: "الإعدادات"],
        comingSoon: "قريبًا",
        openSettingsFailed: "افتح Flittry لرؤية إعداداتك",
        languageNames: ["en": "English", "fr": "Français", "ar": "العربية"],
        translateFrom: "الترجمة من",
        translateTo: "الترجمة إلى",
        translatePasteHint: "الصق رسالة لترجمتها",
        reply: "الرد على هذه الرسالة",
        replyHint: "يقترح Flittry ردودًا يمكنك إرسالها",
        translating: "جارٍ الترجمة…",
        translateAgain: "ترجم مجددًا",
        copy: "نسخ",
        listen: "استمع",
        stopListening: "إيقاف",
        copied: "تم النسخ",
        copyNeedsAccess: "فعّل الوصول الكامل للنسخ",
        flittryMoods: "أمزجة Flittry",
        yourMoods: "أمزجتك",
        createMood: "إنشاء",
        adultOnly: "جريء متاح لمن هم فوق 18 سنة",
        needsPlus: "هذا المزاج يتطلب Flittry Plus",
        orderMoods: "ترتيب",
        spaceBarTitle: "أمزجة شريط المسافة",
        onSpaceBar: "على شريط المسافة · اضغط مطولًا للتحريك",
        tapToAdd: "اضغط للإضافة",
        restore: "استعادة",
        orderDone: "تم",
        spaceBarFull: "شريط المسافة يتسع لـ 5 أمزجة. احذف واحدًا أولًا.",
        keepOneMood: "أبقِ مزاجًا واحدًا على الأقل",
        slotHint: "اضغط للإزالة. اضغط مطولًا واسحب للتحريك.",
        moveEarlier: "تحريك إلى اليمين",
        moveLater: "تحريك إلى اليسار",
        reportSent: "شكرًا، سنهتم بالأمر.",
        reportFailed: "تعذّر الإرسال. تحقّق من الوصول الكامل ومن اتصالك.",
        repliesFailed: "لم يتمكن Flittry من الكتابة هذه المرة. تحقّق من اتصالك وحاول مجددًا.",
        tryAgain: "حاول مجددًا",
        repliesBlocked: "لا أستطيع الرد على هذه الرسالة بهذا المزاج. هل تجرّب مزاجًا آخر؟",
        pickMood: "اختر مزاجًا",
        repliesNeedFullAccess: "ليكتب Flittry الردود، يحتاج إلى الوصول الكامل: الإعدادات ← عام ← لوحة المفاتيح ← لوحات المفاتيح ← Flittry.",
        repliesNeedApp: "افتح تطبيق Flittry مرة واحدة لتتمكن لوحة المفاتيح من كتابة الردود.",
        openFlittry: "افتح Flittry",
        shortening: "جارٍ الاختصار…",
        rewriteTitle: { "رسالتك بمزاج \($0)" },
        rewriting: { "\($0) يعيد الصياغة…" },
        expanding: "جارٍ التوسيع…",
        replaceMessage: "استبدل رسالتي",
        useText: "اكتبها",
        alreadyShort: "هذه الرسالة قصيرة أصلًا.",
        toolFailed: "تعذّر ذلك هذه المرة. اضغط «حاول مجددًا».",
        toolNeedsText: "اكتب رسالة أو الصقها أولًا",
        toolNeedsFullAccess: "يحتاج هذا إلى الوصول الكامل: الإعدادات ← عام ← لوحة المفاتيح ← لوحات المفاتيح ← Flittry.",
        toolNeedsApp: "افتح تطبيق Flittry مرة واحدة لتتمكن لوحة المفاتيح من ذلك.",
        plusNeeded: "هذه الميزة ضمن Flittry Plus.",
        quotaReached: "استخدمت ردودك المجانية لهذا اليوم. اشترك في Flittry Plus للمزيد، أو عد غدًا.",
        fairUseReached: "وصلت إلى حدّ اليوم. يتجدّد عند منتصف الليل.",
        aiPaused: "الذكاء الاصطناعي في Flittry يأخذ استراحة قصيرة. حاول مجددًا بعد قليل.",
        updateRequired: "حدّث Flittry من App Store لتواصل استخدام الردود والأدوات.",
        getPlus: "احصل على Flittry Plus",
        plusInApp: "افتح تطبيق Flittry للحصول على Flittry Plus 👑",
        createInApp: "أنشئ مزاجك الخاص في تطبيق Flittry ✨",
        freeRepliesLeft: { left in left == 0 ? "كان هذا آخر رد مجاني لك اليوم" : left == 1 ? "بقي لك رد مجاني واحد اليوم" : left == 2 ? "بقي لك ردّان مجانيان اليوم" : "بقيت لك \(left) ردود مجانية اليوم" },
        translateFailed: "تعذّرت الترجمة هذه المرة. اضغط على «ترجم مجددًا».",
        searchLanguage: "ابحث عن لغة",
        noLanguage: "لم يتم العثور على لغة",
        translateNeedsFullAccess: "تحتاج الترجمة إلى الوصول الكامل: الإعدادات ← عام ← لوحة المفاتيح ← لوحات المفاتيح ← Flittry.",
        translateNeedsApp: "افتح تطبيق Flittry مرة واحدة لتتمكن لوحة المفاتيح من الترجمة.",
        spiceLevels: ["teasing": "مداعب", "bold": "جريء", "fire": "نار"],
        spiceTitle: "مستوى الجرأة",
        aiConsent: AiConsentText(
            title: "السماح لـ Flittry باستخدام الذكاء الاصطناعي؟",
            sent: "لكتابته، يرسل Flittry الرسالة التي لصقتها ومزاجك ولغات الكتابة والجنس وأسلوبك إلى OpenAI، خدمة الذكاء الاصطناعي وراء ردوده، عبر خادم Flittry.",
            never: "لا يُرسَل أبدًا: ما تكتبه على المفاتيح، ومحادثاتك الأخرى، وجهات اتصالك، واسمك، وبريدك.",
            protect: "لا يُستخدم لتدريب الذكاء الاصطناعي. لا يحفظ Flittry رسائلك؛ قد تحتفظ بها OpenAI حتى 30 يومًا لفحوص الأمان.",
            change: "يمكنك تغيير ذلك في أي وقت من تطبيق Flittry: الإعدادات ← الخصوصية والبيانات.",
            agree: "أوافق",
            notNow: "ليس الآن"
        ),
        fullAccessGuide: FullAccessGuideText(
            title: "فعّل الوصول الكامل",
            lead: "يحتاجه الذكاء الاصطناعي في Flittry للوصول إلى الإنترنت. الكتابة تعمل بدونه، وما تكتبه على المفاتيح لا يُرسَل أبدًا.",
            steps: ["افتح الإعدادات", "عام ← لوحة المفاتيح", "لوحات المفاتيح ← Flittry", "اسمح بالوصول الكامل"]
        )
    )
}

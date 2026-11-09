import type { MoodId } from '@/theme';

import type { GlowUpText, NameLine, Strings, StylePrompt } from './en';

const say = (mood: MoodId, line: string) => ({ mood, line });
const react = (mood: MoodId, line: (name: string) => string) => ({ mood, line });

/** French. The user is "tu"; the wording avoids gender where it can (the gender question comes later). */
export const fr: Strings = {
  common: {
    continue: 'Continuer',
    pickOne: 'Choisis pour continuer',
    pickAtLeastOne: 'Choisis-en au moins un',
    skip: 'Passer pour l’instant',
    back: 'Retour',
    close: 'Fermer',
    send: 'Envoyer',
    stepOf: (step, total) => `Étape ${step} sur ${total}`,
    phew: 'Ouf, d’accord',
    waitingSam: 'On attend Sam…',
    tryFree: 'Essayer pour 0,00 $',
  },

  brand: { slogan: 'Ton humeur. Tes mots. Ton Flittry.' },

  moods: { sweet: 'Tendre', playful: 'Espiègle', sassy: 'Rebelle', chill: 'Cool', confident: 'Confiant' },

  chat: {
    name: 'Sam',
    initial: 'S',
    typing: 'écrit…',
    waiting: 'attend ta réponse…',
    online: 'en ligne',
    message: 'Message',
    opening: 'bon… on est quoi, nous ? 👀',
    read: 'Lu',
    readFirst: 'Lu à 1:47',
    readSecond: 'Lu à 1:48',
  },

  keyboard: {
    rows: ['azertyuiop', 'qsdfghjklm', 'wxcvbn’'],
    numbers: '123',
    return: 'retour',
    spaceHint: 'Barre d’espace. Maintiens et glisse pour choisir une humeur.',
  },

  getStarted: {
    start: 'Commencer',
    haveAccount: 'Déjà un compte ?',
    logIn: 'Se connecter',
    languageA11y: (language) => `Langue de l’app : ${language}`,
    chooseLanguage: 'Choisir la langue de l’app',
  },

  languages: {
    title: 'Tu écris dans\nquelles langues ?',
    search: 'Chercher une langue',
    pickUpTo: (max) => `Jusqu’à ${max}. Flittry répond dans chacune d’elles.`,
    noMatch: (query) => `Aucune langue pour « ${query} ».`,
    remove: (language) => `Retirer ${language}`,
    main: 'PRINCIPALE',
    mainLanguage: 'langue principale',
    pickLanguage: 'Choisis une langue',
  },

  languageNames: {
    en: 'Anglais',
    ar: 'Arabe',
    'zh-Hans': 'Chinois (simplifié)',
    nl: 'Néerlandais',
    fr: 'Français',
    de: 'Allemand',
    hi: 'Hindi',
    id: 'Indonésien',
    it: 'Italien',
    ja: 'Japonais',
    ko: 'Coréen',
    pl: 'Polonais',
    'pt-BR': 'Portugais (Brésil)',
    'pt-PT': 'Portugais (Portugal)',
    ru: 'Russe',
    es: 'Espagnol',
    sv: 'Suédois',
    th: 'Thaï',
    tr: 'Turc',
    uk: 'Ukrainien',
    ur: 'Ourdou',
    vi: 'Vietnamien',
  },

  stare: {
    drafts: ['euh… tu veux dire', 'haha on est juste bien', 'franchement je t’aime b', 'ok'],
    cta: 'Aïe, trop vrai',
    titleStart: 'On a tous',
    titleCircled: 'vécu ça.',
    subtitle: 'Écrire, effacer, réécrire… et toujours aucune idée de quoi dire.',
  },

  meetMoods: {
    title: 'Voici les Humeurs',
    shake: 'Secoue un peu ton téléphone\npour les réveiller.',
    cta: 'Choisis une humeur. Flittry trouve les mots.',
    learn: 'Voir comment ça marche',
    wakeFirst: 'Secoue ton téléphone',
    playHint: 'Penche, secoue, touche ou lance-les.',
    greetings: {
      sweet: 'coucou ! ça fait plaisir de te voir 🥰',
      playful: 'encore ! recommence 😜',
      sassy: 'doucement. j’ai ma dignité 😏',
      chill: 'encore cinq minutes 😌',
      confident: 'bonjour. au travail 😎',
    },
  },

  aha: {
    title: 'À toi de jouer',
    subtitle: 'Maintiens la barre d’espace, glisse entre les humeurs, puis envoie.',
    replies: {
      sweet: 'franchement ? ma personne préférée au monde 🥰🌸',
      playful: 'un jeu à deux joueurs, évidemment 😜',
      sassy: 'ça dépend… tu voudrais qu’on soit quoi ? 😏',
      chill: 'rien ne presse. on est bien 😌',
      confident: 'Tu me plais. J’aimerais voir où ça nous mène.',
    },
    samAnswer: '😳 ok, c’était très fort',
    holdSpace: 'Maintiens la barre d’espace',
    slide: 'Glisse vers une humeur',
    tapSend: 'Appuie sur le bouton d’envoi',
  },

  name: {
    title: 'Comment ton Flittry\ndoit t’appeler ?',
    subtitle: 'Juste un prénom ou un surnom.',
    label: 'Ton prénom',
    placeholder: 'ex. Sara',
    cta: 'Écris ton prénom',
    lines: [
      { idle: say('sweet', 'coucou toi. on t’a gardé une place 🥰'), reply: react('playful', (n) => `${n} ! ok j’adore 😜`) },
      { idle: say('sweet', 'zéro pression. on t’aime déjà 💗'), reply: react('sassy', (n) => `${n}, hein ? ça ira 😏`) },
      { idle: say('sweet', 'comment t’appellent tes proches ? 🌸'), reply: react('chill', (n) => `${n}. joli prénom 😌`) },
      { idle: say('sweet', 'vas-y, on t’écoute 🥰'), reply: react('confident', (n) => `${n}. excellent choix 😎`) },
      { idle: say('sweet', 'c’est le moment cosy, promis 💗'), reply: react('playful', (n) => `${n} !! redis-le 🎉`) },
      { idle: say('sweet', 'on t’attendait 💗'), reply: react('sassy', (n) => `${n}. enfin 😏`) },

      { idle: say('playful', 'on ne mord pas. enfin, presque 😜'), reply: react('sassy', (n) => `oh, ${n}. joli 😏`) },
      { idle: say('playful', 'pas de faux nom. bon, un seul 🤪'), reply: react('sweet', (n) => `${n} ! c’est trop beau 🥰`) },
      { idle: say('playful', 'vas-y, on promet de ne pas rire 😜'), reply: react('confident', (n) => `${n}. validé 😎`) },
      { idle: say('playful', 'je parie que ton prénom est mieux que le mien 🤪'), reply: react('chill', (n) => `${n}. ouais, stylé 😌`) },
      { idle: say('playful', 'vite, Rebelle devient curieux 😜'), reply: react('sassy', (n) => `du calme. ${n} ? pas mal 😏`) },
      { idle: say('playful', 'vite, avant que Cool s’endorme 🤪'), reply: react('chill', (n) => `${n}… pardon, je suis là 😌`) },

      { idle: say('sassy', 'vas-y. impressionne-moi 😏'), reply: react('sweet', (n) => `${n} ! ignore Rebelle 🥰`) },
      { idle: say('sassy', 'pas de timidité. je finirai par savoir 😏'), reply: react('playful', (n) => `${n} ! démasqué 😜`) },
      { idle: say('sassy', 'choisis bien. je vais le dire souvent 😏'), reply: react('confident', (n) => `${n}. bon choix 😎`) },
      { idle: say('sassy', 'moi, sans prénom, je ne parle pas 💅'), reply: react('chill', (n) => `${n}. tu vois ? facile 😌`) },
      { idle: say('sassy', 'laisse-moi deviner. un prénom à problèmes ? 😏'), reply: react('sweet', (n) => `${n} ! aucun problème 🥰`) },

      { idle: say('chill', 'rien ne presse. quand tu veux 😌'), reply: react('playful', (n) => `${n} ! ça valait le coup 😜`) },
      { idle: say('chill', 'un surnom, c’est bien aussi 😌'), reply: react('sassy', (n) => `${n} ? je peux faire avec 😏`) },
      { idle: say('chill', 'prends ton temps. on ne bouge pas 😌'), reply: react('sweet', (n) => `oh, ${n}. j’aime bien 🥰`) },
      { idle: say('chill', 'ici, c’est tranquille. ton prénom ? 😌'), reply: react('confident', (n) => `${n}. noté 😎`) },
      { idle: say('chill', 'le prénom suffit. on est entre nous 😌'), reply: react('sassy', (n) => `${n}. mignon. j’imagine 😏`) },

      { idle: say('confident', 'un prénom. je m’occupe du reste 😎'), reply: react('chill', (n) => `${n}. tout roule 😌`) },
      { idle: say('confident', 'un seul mot. fais-le compter 😎'), reply: react('sassy', (n) => `${n} ? audacieux. j’aime ça 😏`) },
      { idle: say('confident', 'toi et moi, on se tutoie 😎'), reply: react('sweet', (n) => `salut, ${n} ! trop content que tu sois là 🥰`) },
      { idle: say('confident', 'je m’en souviendrai. je me souviens de tout 😎'), reply: react('playful', (n) => `${n} ! sans blague 😜`) },
      { idle: say('confident', 'le prénom. ensuite, au travail 😎'), reply: react('chill', (n) => `enchanté, ${n} 😌`) },
      { idle: say('confident', 'vas-y. j’aime déjà ton style 😎'), reply: react('playful', (n) => `${n} ! style confirmé 😜`) },
    ] as NameLine[],
  },

  gender: {
    title: 'Comment Flittry\ndoit parler de toi ?',
    subtitle: 'Pour des réponses justes dans les langues\noù les mots changent selon le genre.',
    options: { woman: 'Femme', man: 'Homme', nonbinary: 'Non binaire', none: 'Je préfère ne pas le dire' },
    andIm: 'Et j’ai',
    adult: '18 ans ou plus',
    adultA11y: 'J’ai 18 ans ou plus',
    unlocks: (mood) => `Débloque ${mood}`,
  },

  chats: {
    title: 'Qui remplit\ntes convos ?',
    subtitle: 'Choisis tout ce qui s’applique.',
    chips: {
      crush: 'Crush',
      family: 'Famille',
      work: 'Travail',
      situationship: 'Plan flou',
      matches: 'Nouveaux matchs',
      partner: 'Partenaire',
      groups: 'Groupes',
      friends: 'Meilleurs amis',
      other: 'Autre',
    },
  },

  tricky: {
    title: 'Quand un message\ndélicat arrive, tu…',
    options: {
      overthink: 'Réfléchis pendant des heures 🌀',
      fast: 'Réponds trop vite et regrettes 🏃',
      ghost: 'Laisses en vu 💀',
      glowup: 'Ça va, mes textos ont juste besoin d’éclat ✨',
    },
  },

  overthinking: {
    title: 'À quel point\ntu cogites ?',
    subtitle: 'Sois honnête. Ils le sauront.',
    a11y: 'À quel point tu cogites ?',
    levels: ['Je réponds direct 😎', 'Quelques secondes, max', 'Quelques minutes…', 'Beaucoup trop longtemps', 'Il me faut une semaine 💀'],
    low: 'Je réponds direct',
    high: 'À l’aide',
  },

  leftOnRead: {
    message: 'bon… je te plais ou pas ? 👀',
    stages: ['Dimanche', 'Lundi', 'Mardi', 'Le mois dernier', 'Il y a 3 mois', 'Il y a 6 mois', 'Il y a 9 mois', 'Il y a un an'],
    readAt: (when) => `Lu · ${when}`,
    title: 'Oups. Encore laissé\nen vu ?',
    subtitle: 'Ça arrive à tout le monde. Parfois, les mots ne viennent pas. Flittry te donne une réponse en quelques secondes, pour que personne ne soit ghosté par accident.',
  },

  tooFast: {
    question: 't’es libre ce soir ?',
    reply: 'non mdr',
    regret: 'attends je voulais dire oui',
    title: 'Oups. On a tous envoyé\nun message trop vite.',
    subtitle: 'Pas de panique, ça arrive à tout le monde. Avec Flittry, une meilleure réponse en quelques secondes, et plus besoin de t’excuser.',
  },

  glowUp: {
    title: 'Tes mots, avec\nla touche Flittry.',
    subtitle: 'Choisis une humeur et regarde ton texte changer.',
    cta: 'Je veux ça',
    yourText: 'TON TEXTE',
    withMood: (mood) => `AVEC ${mood.toUpperCase()}`,
    moodA11y: 'Humeur',
    texts: [
      {
        text: 'ok à demain',
        rewrites: {
          sweet: 'trop hâte de te voir demain 🌸💗',
          playful: 'demain ?? j’annule tout mon planning 🤪',
          sassy: 'à demain. essaie de suivre 😏',
          chill: 'demain, ça marche. à plus 😌',
          confident: 'à demain. je choisis l’endroit 😎',
        },
      },
      {
        text: 'désolé j’étais occupé',
        rewrites: {
          sweet: 'pardon ! j’ai pensé à toi toute la journée 🥺💗',
          playful: 'désolé, j’étais occupé à être génial 🤪',
          sassy: 'j’étais occupé. je te manque déjà ? 😏',
          chill: 'ma faute, journée de fou. ça va ? 😌',
          confident: 'j’étais occupé. dispo maintenant, quoi de neuf ? 😎',
        },
      },
      {
        text: 'mdr',
        rewrites: {
          sweet: 'tu me fais toujours sourire 🥰',
          playful: 'arrête, je pleure pour de vrai 😂',
          sassy: 'mignon. c’est ta meilleure ? 😏',
          chill: 'haha pas faux 😌',
          confident: 'ok, bien joué. à moi 😎',
        },
      },
      {
        text: 'joyeux anniversaire',
        rewrites: {
          sweet: 'joyeux anniversaire à mon humain préféré 🎂💗',
          playful: 'un an de plus, toujours aussi dangereux 🎉🤪',
          sassy: 'joyeux anniversaire. tu vieillis bien 😏',
          chill: 'bon anniv. profite bien 😌',
          confident: 'joyeux anniversaire. le dîner est pour moi 😎',
        },
      },
      {
        text: 'je peux pas ce soir',
        rewrites: {
          sweet: 'vraiment désolé, on se voit demain ? 🥺',
          playful: 'mon canapé m’a pris en otage, envoie du goûter 🤪',
          sassy: 'pas ce soir. tu survivras 😏',
          chill: 'je passe pour ce soir. la prochaine 😌',
          confident: 'pas ce soir. j’organise la prochaine 😎',
        },
      },
      {
        text: 'bonne chance aujourd’hui',
        rewrites: {
          sweet: 'tu vas assurer, je suis avec toi 💗',
          playful: 'va briller, zéro pression 🤪',
          sassy: 'de la chance ? t’en auras pas besoin 😏',
          chill: 'ça va bien se passer. respire 😌',
          confident: 't’es prêt. fonce 😎',
        },
      },
      {
        text: 'tu me manques',
        rewrites: {
          sweet: 'les journées sont mieux avec toi 🥺💗',
          playful: 'reviens, je n’ai plus personne à embêter 🤪',
          sassy: 'tu me manques. ne prends pas la grosse tête 😏',
          chill: 'je pensais à toi. c’est tout 😌',
          confident: 'tu me manques. tu es libre quand ? 😎',
        },
      },
      {
        text: 'tu m’en veux ?',
        rewrites: {
          sweet: 'je t’ai blessé ? je veux arranger ça 🥺',
          playful: 'de 1 à fâché, on en est où ? 🤪',
          sassy: 'tu es silencieux. c’est nouveau. parle 😏',
          chill: 'hey, tout va bien ? 😌',
          confident: 'il y a un truc. parlons-en 😎',
        },
      },
      {
        text: 'tu fais quoi',
        rewrites: {
          sweet: 'coucou toi. ta journée se passe bien ? 🌸',
          playful: 'vite, raconte-moi un truc de fou 🤪',
          sassy: 'déjà ennuyé ? je comprends 😏',
          chill: 'quoi de neuf aujourd’hui ? 😌',
          confident: 'libre plus tard ? j’ai une idée 😎',
        },
      },
      {
        text: 'merci',
        rewrites: {
          sweet: 'tu es adorable, merci 💗',
          playful: 'je t’en dois une. ou douze 🤪',
          sassy: 'bon, t’avais raison. merci 😏',
          chill: 'merci, sincèrement 😌',
          confident: 'merci. je n’oublierai pas 😎',
        },
      },
      {
        text: 'désolé',
        rewrites: {
          sweet: 'je suis vraiment désolé. tu comptes pour moi 🥺',
          playful: 'pardon ! puis-je t’offrir un (1) goûter ? 🤪',
          sassy: 'je m’excuse. profites-en, c’est rare 😏',
          chill: 'ma faute. j’aurais pas dû dire ça 😌',
          confident: 'j’avais tort. je vais arranger ça 😎',
        },
      },
      {
        text: 'tu fais quoi ce week-end',
        rewrites: {
          sweet: 'on peut se voir ce week-end ? 🥰',
          playful: 'programme : toi, moi, trop de goûters 🤪',
          sassy: 'libère ton week-end. je suis si fun 😏',
          chill: 'un truc de prévu ce week-end ? 😌',
          confident: 'samedi, toi et moi. choisis l’heure 😎',
        },
      },
    ] as GlowUpText[],
  },

  hardest: {
    title: 'Quels messages\nsont les plus durs ?',
    subtitle: 'Choisis-en autant que tu veux.',
    idle: 'sois honnête. on ne dira rien 😜',
    tiles: {
      start: { label: 'Lancer la discussion', sample: '« salut… euh »', line: 'page blanche ? c’est fini 😜' },
      flirt: { label: 'Draguer', sample: '« t’es là ? 👀 »', line: 'laisse-moi faire 😏' },
      going: { label: 'Faire durer', sample: '« haha ouais »', line: 'fini les discussions mortes 😌' },
      confident: { label: 'Avoir l’air sûr de soi', sample: '« désolé si c’est bête »', line: 'n’en dis pas plus. je gère 😎' },
      no: { label: 'Dire non', sample: '« je peux pas… peut-être ? »', line: 'on le dira gentiment 🌸' },
      sorry: { label: 'S’excuser', sample: '« ma faute…? »', line: 'on va arranger ça 💗' },
    },
  },

  style: {
    title: 'Ton style de texto',
    subtitle: 'Ceci ou cela ? Regarde ta réponse changer.',
    howYoudReply: 'TA RÉPONSE',
    pairs: {
      emoji: ['Emojis 😍', 'Sans emojis'],
      length: ['Long', 'Court'],
      vibe: ['Tendre', 'Chaotique'],
      laugh: ['haha', 'mdr'],
    },
    laughBig: 'hahaha',
    laughSmall: 'mdr',
    prompts: [
      {
        incoming: 'on se voit plus tard ?',
        short: { sweet: 'oui, trop hâte', chaotic: 'J’ARRIVE' },
        long: { sweet: 'oui !! j’espérais que tu demandes, trop hâte de te voir', chaotic: 'OUI. j’annule tout, on se retrouve là-bas' },
      },
      {
        incoming: 'je t’ai fait une playlist',
        short: { sweet: 'c’est trop mignon', chaotic: 'LECTURE LANCÉE' },
        long: { sweet: 'attends c’est trop mignon, je l’écoute en boucle aujourd’hui', chaotic: 'OK s’il n’y a pas une chanson que je déteste, je serai vexé' },
      },
      {
        incoming: 'devine qui vient de réussir son exam',
        short: { sweet: 'trop fier de toi', chaotic: 'PAS POSSIBLE' },
        long: { sweet: 'je le savais, trop fier de toi, on fête ça', chaotic: 'PAS POSSIBLE. je hurle, on fait une fête maintenant' },
      },
      {
        incoming: 'désolé, j’ai 10 min de retard',
        short: { sweet: 'pas de souci, prends ton temps', chaotic: 'JE M’EN VAIS' },
        long: { sweet: 'aucun souci, je prends une table, prends ton temps', chaotic: 'c’est bon. j’ai commandé pour toi. tu auras le plat bizarre' },
      },
      {
        incoming: 'tu fais quoi ?',
        short: { sweet: 'je pense à toi', chaotic: 'DES CRIMES' },
        long: { sweet: 'je viens de finir ma journée, j’espérais ton message justement', chaotic: 'je mange des céréales au dîner et je remets ma vie en question' },
      },
      {
        incoming: 'j’arrive pas à dormir',
        short: { sweet: 'on en parle ?', chaotic: 'PAREIL. CHAOS' },
        long: { sweet: 'tu veux parler un peu ? je suis là, sans pression', chaotic: 'parfait, classons tous les goûters de notre vie' },
      },
      {
        incoming: 't’as vu ce qu’ils ont posté ??',
        short: { sweet: 'oh oui, trop mignon', chaotic: 'JE SUIS MORT' },
        long: { sweet: 'oui, ça a illuminé ma journée, franchement trop mignon', chaotic: 'j’ai vu, j’ai crié, j’ai lâché mon tel, et là il faut qu’on parle' },
      },
      {
        incoming: 'soirée film vendredi ?',
        short: { sweet: 'oui, avec plaisir', chaotic: 'J’APPORTE LE GOÛTER' },
        long: { sweet: 'oui avec plaisir, tu choisis le film, j’apporte le plaid', chaotic: 'oui mais je choisis le film et il sera nul' },
      },
      {
        incoming: 'j’ai eu le job !!',
        short: { sweet: 'tu le mérites', chaotic: 'ALLEZZZ' },
        long: { sweet: 'tu le mérites tellement, je suis trop content pour toi', chaotic: 'ALLEZZZ. ta première paie m’offre un dîner, c’est la règle' },
      },
      {
        incoming: 'je pense à toi',
        short: { sweet: 'moi aussi', chaotic: 'ÉVIDEMMENT' },
        long: { sweet: 'moi aussi, franchement je pense à toi depuis ce matin', chaotic: 'évidemment. je suis très pensable. c’est quoi la pensée' },
      },
    ] as StylePrompt[],
  },

  heard: {
    reading: 'On apprend\nà te connaître…',
    done: 'Voilà\ncomment tu écris',
    readingCta: 'On apprend à te connaître…',
    chatsLine: (names) => `Dans tes convos : ${names}`,
    hardestLine: (names) => `Le plus dur : ${names}`,
    tricky: {
      overthink: 'Tu cogites à chaque réponse',
      fast: 'Parfois tu envoies trop vite',
      ghost: 'Parfois tu laisses les gens en vu',
      glowup: 'Tes textos ont juste besoin d’un peu d’éclat',
    },
    short: 'Court',
    long: 'Long',
    emojiHeavy: 'plein d’emojis',
    noEmojis: 'sans emojis',
    chaotic: 'un peu chaotique',
    sweet: 'tendre',
    styleLine: (length, emojis, vibe) => `${length}, ${emojis} et ${vibe}`,
    headlines: {
      sweet: 'Tout en **cœur**, avec un faible pour **tes proches** 💜',
      playful: '**Du pur fun** avec un **côté chaotique** 🤪',
      sassy: 'Un mélange de **coups d’audace** et d’**esprit vif** 😏',
      chill: 'Un mélange d’**ondes zen** et de **pensées profondes** 💜',
      confident: 'Tu sais **ce que tu veux**, et tu **le dis** 😎',
    },
  },

  persona: {
    spinning: 'Ça tourne…',
    letsGo: (mood) => `C’est parti, ${mood}`,
    share: 'Partager',
    cardTitle: 'Ta carte Flittry',
    cardSubtitle: 'Créée à partir de tes réponses.',
    spinTitle: 'Découvre ton persona',
    spinSubtitle: 'On analyse tes réponses…',
    hint: 'Glisse pour changer · Touche pour voir',
    tapClose: 'Touche n’importe où pour fermer',
  },

  card: {
    kicker: (name) => `PROFIL DE ${name.toUpperCase()}`,
    personas: { overthinking_romantic: 'Romantique en surchauffe', speedy_sender: 'Réponse éclair', mysterious_ghost: 'Fantôme mystérieux', main_character: 'Personnage principal' },
    texts: 'Textos : ',
    weakSpot: 'Point faible : ',
    bold: 'Audacieux',
    sweet: 'Tendre',
    short: 'Courts',
    long: 'Longs',
    emojiHeavy: 'Plein d’emojis',
    noEmojis: 'Sans emojis',
    list: (a, b, c) => `${a}, ${b}, ${c}`,
    flirt: 'Drague',
    chaos: 'Chaos',
    emoji: 'Emoji',
    replySpeed: 'Vitesse',
    looks: {
      sweet: { tagline: 'Doux, gentil et radieux.' },
      playful: { tagline: 'Fun, vif. Toujours positif.', line: 'On brille ! 😜' },
      sassy: { tagline: 'Audace et esprit vif.', line: 'seulement aujourd’hui ? 😏' },
      chill: { tagline: 'Reste cool. Zéro stress.' },
      confident: { tagline: 'Audacieux, concentré, sûr de soi.' },
    },
    styles: { soft: 'Douce', cosmic: 'Cosmique', sticker: 'Sticker', bubbles: 'Bulles' },
    styleA11y: (style) => `Carte ${style}`,
    pick: 'Choisis ta carte',
    pickSubtitle: 'Quatre looks, un seul toi. Partage ta préférée.',
    shareThis: 'Partager cette carte',
  },

  keyboardSetup: {
    title: 'Invite Flittry\ndans tes discussions',
    subtitle: 'Quatre étapes rapides dans Réglages.',
    cta: 'Ouvrir Réglages  ›',
    steps: {
      gear: { title: 'Ouvre Réglages', sub: 'Va dans les réglages de ton iPhone.' },
      keyboard: { title: 'Touche Général, puis Claviers', sub: 'Trouve les réglages du clavier.' },
      toggle: { title: 'Active Flittry', sub: 'Active le clavier Flittry.' },
      lock: { title: 'Autorise l’accès complet', sub: 'Donne à Flittry l’accès complet au clavier.' },
    },
    whyTitle: 'Pourquoi l’accès complet ?',
    whyText: 'Tu peux écrire sans. Il permet seulement au clavier de joindre l’IA de Flittry. Flittry n’enregistre jamais tes messages.',
    learnMore: 'En savoir plus',
  },

  keyboardCheck: {
    title: 'Vérifions que ça marche',
    samAnswer: 'ok, c’est officiel, tu gères 😳',
    sendToTest: 'Envoie une réponse pour tester',
    sent: 'Envoyé !',
    placeholder: 'Dis bonjour à Flittry…',
    replyA11y: 'Ta réponse',
  },

  review: {
    title: 'Tu aimes **Flittry**\njusqu’ici ? 💜',
    subtitle: 'Une petite note aide d’autres personnes\nà trouver leurs mots, elles aussi.',
    rate: 'Noter l’app',
    later: 'Plus tard',
    stars: (n) => `${n} étoile${n > 1 ? 's' : ''}`,
  },

  notifications: {
    title: 'Autorise Flittry à\nt’envoyer des **notifications**',
    subtitle: 'Reçois des conseils utiles\net les nouveautés de Flittry.',
    allow: 'Autoriser',
    notNow: 'Pas maintenant',
    perks: {
      features: 'Découvre les nouveautés',
      tips: 'Reçois des conseils utiles',
      updates: 'Ne rate aucune info importante',
      trial: 'Sois prévenu avant la fin de l’essai',
    },
  },

  allSet: {
    title: 'Tout est prêt !',
    subtitle: 'Amusons-nous ensemble ✨',
    trial: 'Ton essai gratuit de 7 jours commence\naujourd’hui, avec toutes les humeurs.',
    keyboard: 'Clavier configuré',
    finishLater: 'Terminer plus tard',
    defaultMood: (mood) => `Ton humeur par défaut : ${mood}`,
    languages: 'Tes langues',
    list: ', ',
  },

  trial: {
    title: 'Pas d’inquiétude',
    subtitle: 'On t’enverra un rappel avant\nla fin de ton essai gratuit',
    today: { title: 'Aujourd’hui', text: 'Accès complet à tout.' },
    dayFive: { title: 'Jour 5', text: 'On t’envoie un petit rappel.' },
    daySeven: { title: 'Jour 7', text: 'Ton abonnement commence. Annule quand tu veux avant.' },
    noPayment: 'Rien à payer maintenant',
    yearlyPrice: (price) => `seulement ${price} par an`,
  },

  paywall: {
    title: 'Débloque tout',
    free: 'Gratuit',
    plus: 'Plus',
    moods: 'Humeurs',
    allFive: 'Les 5',
    replies: 'Réponses IA',
    threeADay: '3 par jour',
    unlimited: 'Illimité',
    sassy: (mood) => `${mood} (18+)`,
    rewrite: 'Réécrire et traduire',
    create: 'Crée ton propre Flittry',
    yearly: 'Annuel',
    weekly: 'Hebdo',
    perMonth: (price) => `${price}/mois`,
    perYear: 'par an',
    perWeek: 'par semaine',
    billedWeekly: 'Facturé chaque semaine',
    save: (percent) => `-${percent} %`,
    trialBadge: 'Essai gratuit 7 jours',
    startTrial: 'Commencer l’essai',
    yearlyTerms: (price) => `Gratuit pendant 7 jours, puis ${price} par an. Annule avant la fin de l’essai et tu ne paieras rien.`,
    weeklyTerms: (price) => `${price} par semaine. Annule quand tu veux.`,
    terms: 'Conditions d’utilisation',
    privacy: 'Confidentialité',
    restore: 'Restaurer',
    restoreA11y: 'Restaurer les achats',
  },

  home: {
    hi: (name) => `Salut, ${name} !`,
    ready: (mood) => `Ton ${mood} est prêt quand tu veux.`,
  },
};

import type { Persona } from '@/lib/answerOptions';
import type { MoodId } from '@/theme';

/** Screen 6: one mascot opens, a different one reacts to the name. */
export type NameLine = {
  /** Mascot and line while the field is empty. */
  idle: { mood: MoodId; line: string };
  /** Mascot and line once a name is typed. */
  reply: { mood: MoodId; line: (name: string) => string };
};

/** Screen 10 (glow-up version): an everyday text and its rewrite in each mood. */
export type GlowUpText = { text: string; rewrites: Record<MoodId, string> };

/** Screen 12: an incoming message and the reply in each style (no laugh or emoji in the bodies). */
export type StylePrompt = {
  incoming: string;
  short: { sweet: string; chaotic: string };
  long: { sweet: string; chaotic: string };
};

const say = (mood: MoodId, line: string) => ({ mood, line });
const react = (mood: MoodId, line: (name: string) => string) => ({ mood, line });

/**
 * The English text, and the shape every other language must match (`Strings`).
 * Text with values in it is a function; **double stars** mark the words that are emphasized.
 * Under-18s see all of onboarding: Sassy stays teasing, never suggestive.
 */
export const en = {
  common: {
    continue: 'Continue',
    pickOne: 'Pick one to continue',
    pickAtLeastOne: 'Pick at least one',
    skip: 'Skip for now',
    back: 'Back',
    close: 'Close',
    send: 'Send',
    stepOf: (step: number, total: number) => `Step ${step} of ${total}`,
    phew: 'Phew, okay',
    waitingSam: 'Waiting for Sam…',
    tryFree: 'Try for $0.00',
  },

  brand: { slogan: 'Your mood. Your words. Your Flittry.' },

  moods: { sweet: 'Sweet', playful: 'Playful', sassy: 'Sassy', chill: 'Chill', confident: 'Confident' } as Record<MoodId, string>,

  /** The conversation with Sam, shared by several screens. */
  chat: {
    name: 'Sam',
    initial: 'S',
    typing: 'typing…',
    waiting: 'waiting for your reply…',
    online: 'online',
    message: 'Message',
    opening: 'so… what are we? 👀',
    read: 'Read',
    readFirst: 'Read 1:47 AM',
    readSecond: 'Read 1:48 AM',
  },

  keyboard: {
    rows: ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'] as [string, string, string],
    numbers: '123',
    return: 'return',
    spaceHint: 'Space bar. Hold and slide to pick a mood.',
  },

  getStarted: {
    start: 'Get started',
    haveAccount: 'Already have an account?',
    logIn: 'Log in',
    languageA11y: (language: string) => `App language: ${language}`,
    chooseLanguage: 'Choose the app language',
  },

  languages: {
    title: 'Which languages\ndo you text in?',
    search: 'Search languages',
    pickUpTo: (max: number) => `Pick up to ${max}. Flittry replies in any of them.`,
    noMatch: (query: string) => `No language matches “${query}”.`,
    remove: (language: string) => `Remove ${language}`,
    main: 'MAIN',
    mainLanguage: 'main language',
    pickLanguage: 'Pick a language',
  },

  /** Language names in this app language, by language code. */
  languageNames: {
    en: 'English',
    ar: 'Arabic',
    'zh-Hans': 'Chinese (Simplified)',
    nl: 'Dutch',
    fr: 'French',
    de: 'German',
    hi: 'Hindi',
    id: 'Indonesian',
    it: 'Italian',
    ja: 'Japanese',
    ko: 'Korean',
    pl: 'Polish',
    'pt-BR': 'Portuguese (Brazil)',
    'pt-PT': 'Portuguese (Portugal)',
    ru: 'Russian',
    es: 'Spanish',
    sv: 'Swedish',
    th: 'Thai',
    tr: 'Turkish',
    uk: 'Ukrainian',
    ur: 'Urdu',
    vi: 'Vietnamese',
  } as Record<string, string>,

  stare: {
    /** Replies the user starts and deletes, in a loop. */
    drafts: ['idk… what do you', 'haha we’re just vibing', 'honestly I kinda like', 'ok'],
    cta: 'Ugh, too real',
    titleStart: 'We’ve all been',
    /** The word circled by hand, right after `titleStart`. */
    titleCircled: 'here.',
    subtitle: 'Typing, deleting, typing again… and still no idea what to say.',
  },

  meetMoods: {
    title: 'Meet the Moods',
    shake: 'Give it a little shake\nto wake them up.',
    cta: 'Pick a mood. Flittry finds the words.',
    learn: 'Learn how it works',
    wakeFirst: 'Give your phone a shake',
    playHint: 'Tilt, shake, tap, or throw them around.',
    greetings: {
      sweet: 'hi! it’s so good to see you 🥰',
      playful: 'again! do it again 😜',
      sassy: 'careful. I have my dignity 😏',
      chill: 'five more minutes 😌',
      confident: 'good morning. let’s get to work 😎',
    } as Record<MoodId, string>,
  },

  aha: {
    title: 'Now you try',
    subtitle: 'Hold the space bar and slide between moods, then send.',
    replies: {
      sweet: 'honestly? my favorite person in the whole world 🥰🌸',
      playful: 'a two-player game, obviously 😜',
      sassy: 'depends… what do you want us to be? 😏',
      chill: 'no rush. we’re good 😌',
      confident: 'I like you. I’d like to see where this goes.',
    } as Record<MoodId, string>,
    samAnswer: '😳 ok that was smooth',
    holdSpace: 'Hold the space bar',
    slide: 'Slide to a mood',
    tapSend: 'Click on the send button',
  },

  name: {
    title: 'What should your\nFlittry call you?',
    subtitle: 'Just a first name or a nickname.',
    label: 'Your name',
    placeholder: 'e.g. Sara',
    cta: 'Type your name',
    lines: [
      // Sweet opens
      { idle: say('sweet', 'hi you. we saved you a seat 🥰'), reply: react('playful', (n) => `${n}! ok I love it 😜`) },
      { idle: say('sweet', 'no pressure. we like you already 💗'), reply: react('sassy', (n) => `${n}, huh? you’ll do 😏`) },
      { idle: say('sweet', 'what do your favorite people call you? 🌸'), reply: react('chill', (n) => `${n}. smooth name 😌`) },
      { idle: say('sweet', 'go on, we’re all ears 🥰'), reply: react('confident', (n) => `${n}. strong choice 😎`) },
      { idle: say('sweet', 'this is the cozy part, promise 💗'), reply: react('playful', (n) => `${n}!! say it again 🎉`) },
      { idle: say('sweet', 'we’ve been waiting for you 💗'), reply: react('sassy', (n) => `${n}. about time 😏`) },

      // Playful opens
      { idle: say('playful', 'we don’t bite. mostly 😜'), reply: react('sassy', (n) => `ooh, ${n}. nice name 😏`) },
      { idle: say('playful', 'no fake names. ok, maybe one 🤪'), reply: react('sweet', (n) => `${n}! that’s so pretty 🥰`) },
      { idle: say('playful', 'go on, we promise not to laugh 😜'), reply: react('confident', (n) => `${n}. I approve 😎`) },
      { idle: say('playful', 'bet your name is cooler than mine 🤪'), reply: react('chill', (n) => `${n}. yeah, that’s cool 😌`) },
      { idle: say('playful', 'type fast, Sassy’s getting nosy 😜'), reply: react('sassy', (n) => `relax. ${n}? not bad 😏`) },
      { idle: say('playful', 'quick, before Chill falls asleep 🤪'), reply: react('chill', (n) => `${n}… sorry, I’m up 😌`) },

      // Sassy opens
      { idle: say('sassy', 'go on. impress me 😏'), reply: react('sweet', (n) => `${n}! don’t mind Sassy 🥰`) },
      { idle: say('sassy', 'don’t be shy. I’ll find out anyway 😏'), reply: react('playful', (n) => `${n}! busted 😜`) },
      { idle: say('sassy', 'pick a good one. I’ll be saying it a lot 😏'), reply: react('confident', (n) => `${n}. good pick 😎`) },
      { idle: say('sassy', 'I don’t do nameless 💅'), reply: react('chill', (n) => `${n}. see? easy 😌`) },
      { idle: say('sassy', 'let me guess. something trouble? 😏'), reply: react('sweet', (n) => `${n}! not trouble at all 🥰`) },

      // Chill opens
      { idle: say('chill', 'no rush. whenever you’re ready 😌'), reply: react('playful', (n) => `${n}! worth the wait 😜`) },
      { idle: say('chill', 'a nickname’s cool too 😌'), reply: react('sassy', (n) => `${n}? I can work with that 😏`) },
      { idle: say('chill', 'take your time. we’re not going anywhere 😌'), reply: react('sweet', (n) => `aw, ${n}. I like it 🥰`) },
      { idle: say('chill', 'just vibes here. name? 😌'), reply: react('confident', (n) => `${n}. noted 😎`) },
      { idle: say('chill', 'first name’s fine. we’re casual 😌'), reply: react('sassy', (n) => `${n}. cute. I guess 😏`) },

      // Confident opens
      { idle: say('confident', 'a name. I’ll take it from there 😎'), reply: react('chill', (n) => `${n}. all good 😌`) },
      { idle: say('confident', 'one word. make it count 😎'), reply: react('sassy', (n) => `${n}? bold. I like bold 😏`) },
      { idle: say('confident', 'you and me, first-name basis 😎'), reply: react('sweet', (n) => `hi, ${n}! so happy you’re here 🥰`) },
      { idle: say('confident', 'I’ll remember it. I remember everything 😎'), reply: react('playful', (n) => `${n}! not even kidding 😜`) },
      { idle: say('confident', 'the name. then we get to work 😎'), reply: react('chill', (n) => `nice to meet you, ${n} 😌`) },
      { idle: say('confident', 'go ahead. I already like your style 😎'), reply: react('playful', (n) => `${n}! style confirmed 😜`) },
    ] as NameLine[],
  },

  gender: {
    title: 'How should Flittry\ntalk about you?',
    subtitle: 'It helps replies sound right in languages\nwhere words change with gender.',
    options: { woman: 'Woman', man: 'Man', nonbinary: 'Non-binary', none: 'Prefer not to say' },
    andIm: 'And I’m',
    adult: '18 or older',
    adultA11y: 'I’m 18 or older',
    unlocks: (mood: string) => `Unlocks ${mood}`,
  },

  chats: {
    title: 'Who’s in\nyour chats?',
    subtitle: 'Pick all that apply.',
    chips: {
      crush: 'Crush',
      family: 'Family',
      work: 'Work',
      situationship: 'Situationship',
      matches: 'New matches',
      partner: 'Partner',
      groups: 'Group chats',
      friends: 'Best friends',
      other: 'Other',
    },
  },

  tricky: {
    title: 'When a tricky text\narrives, you…',
    options: {
      overthink: 'Overthink it for ages 🌀',
      fast: 'Reply too fast and regret it 🏃',
      ghost: 'Leave them on read 💀',
      glowup: 'I’m fine, my texts just need a glow-up ✨',
    },
  },

  overthinking: {
    title: 'How bad is your\noverthinking?',
    subtitle: 'Be honest. They can tell.',
    a11y: 'How bad is your overthinking?',
    levels: ['I reply instantly 😎', 'A few seconds, max', 'A few minutes…', 'Way too long', 'I need a week to recover 💀'],
    low: 'I reply instantly',
    high: 'Send help',
  },

  leftOnRead: {
    message: 'so… do you like me or not? 👀',
    /** The time-lapse under the message, in order (8 entries). */
    stages: ['Sunday', 'Monday', 'Tuesday', 'Last month', '3 months ago', '6 months ago', '9 months ago', 'A year ago'],
    readAt: (when: string) => `Read · ${when}`,
    title: 'Oops. Left on read\nagain?',
    subtitle: 'You’re not alone. Sometimes it’s just hard to find the words. Flittry gives you a reply in seconds, so no one gets ghosted by accident.',
  },

  tooFast: {
    question: 'are you free tonight?',
    reply: 'no lol',
    regret: 'wait I meant yes',
    title: 'Oops. We’ve all hit\nsend too fast.',
    subtitle: 'Don’t worry, you’re not alone. With Flittry you get a better reply in seconds, so fast never means sorry again.',
  },

  glowUp: {
    title: 'Your words, with a\nFlittry touch.',
    subtitle: 'Pick a mood and watch your text change.',
    cta: 'I want that',
    yourText: 'YOUR TEXT',
    withMood: (mood: string) => `WITH ${mood.toUpperCase()}`,
    moodA11y: 'Mood',
    texts: [
      {
        text: 'ok see you tomorrow',
        rewrites: {
          sweet: 'can’t wait to see you tomorrow 🌸💗',
          playful: 'tomorrow?? clearing my whole schedule 🤪',
          sassy: 'see you tomorrow. try to keep up 😏',
          chill: 'tomorrow works. see ya 😌',
          confident: 'see you tomorrow. I’ll pick the place 😎',
        },
      },
      {
        text: 'sorry I was busy',
        rewrites: {
          sweet: 'sorry! you were on my mind all day 🥺💗',
          playful: 'sorry, I was busy being amazing 🤪',
          sassy: 'I was busy. miss me already? 😏',
          chill: 'my bad, crazy day. you good? 😌',
          confident: 'I was busy. free now, what’s up? 😎',
        },
      },
      {
        text: 'lol',
        rewrites: {
          sweet: 'you always make me smile 🥰',
          playful: 'stop, I’m actually crying 😂',
          sassy: 'cute. is that your best one? 😏',
          chill: 'haha fair enough 😌',
          confident: 'ok that was good. my turn 😎',
        },
      },
      {
        text: 'happy birthday',
        rewrites: {
          sweet: 'happy birthday to my favorite human 🎂💗',
          playful: 'another year, still a menace 🎉🤪',
          sassy: 'happy birthday. you’re aging well 😏',
          chill: 'hbd. hope it’s a good one 😌',
          confident: 'happy birthday. dinner’s on me 😎',
        },
      },
      {
        text: 'can’t make it tonight',
        rewrites: {
          sweet: 'so sorry, can we do tomorrow instead? 🥺',
          playful: 'my couch took me hostage, send snacks 🤪',
          sassy: 'not tonight. you’ll survive 😏',
          chill: 'gonna skip tonight. next time 😌',
          confident: 'not tonight. I’ll plan the next one 😎',
        },
      },
      {
        text: 'good luck today',
        rewrites: {
          sweet: 'you’ve got this, rooting for you 💗',
          playful: 'go be iconic, no pressure 🤪',
          sassy: 'luck? you won’t need it 😏',
          chill: 'you’ll be fine. breathe 😌',
          confident: 'you’re ready. go get it 😎',
        },
      },
      {
        text: 'i miss you',
        rewrites: {
          sweet: 'the day’s better when you’re in it 🥺💗',
          playful: 'come back, I have no one to annoy 🤪',
          sassy: 'I miss you. don’t let it go to your head 😏',
          chill: 'been thinking about you. that’s all 😌',
          confident: 'I miss you. when are you free? 😎',
        },
      },
      {
        text: 'are you mad at me?',
        rewrites: {
          sweet: 'did I upset you? I want to fix it 🥺',
          playful: 'scale of 1 to mad, where are we? 🤪',
          sassy: 'you’re quiet. that’s new. talk 😏',
          chill: 'hey, we good? 😌',
          confident: 'something’s off. let’s talk about it 😎',
        },
      },
      {
        text: 'what are you doing',
        rewrites: {
          sweet: 'hi you. how’s your day going? 🌸',
          playful: 'quick, tell me something chaotic 🤪',
          sassy: 'bored already? I get it 😏',
          chill: 'what’s up with you today? 😌',
          confident: 'free later? I’ve got an idea 😎',
        },
      },
      {
        text: 'thanks',
        rewrites: {
          sweet: 'you’re the sweetest, thank you 💗',
          playful: 'I owe you one. or twelve 🤪',
          sassy: 'ok fine, you were right. thanks 😏',
          chill: 'appreciate you, for real 😌',
          confident: 'thanks. I won’t forget it 😎',
        },
      },
      {
        text: 'sorry',
        rewrites: {
          sweet: 'I’m really sorry. you matter to me 🥺',
          playful: 'sorry! may I offer one (1) snack? 🤪',
          sassy: 'I’m sorry. enjoy this, it’s rare 😏',
          chill: 'my bad. I shouldn’t have said that 😌',
          confident: 'I was wrong. I’ll make it right 😎',
        },
      },
      {
        text: 'wyd this weekend',
        rewrites: {
          sweet: 'can I see you this weekend? 🥰',
          playful: 'weekend plan: you, me, too many snacks 🤪',
          sassy: 'clear your weekend. I’m that fun 😏',
          chill: 'anything going on this weekend? 😌',
          confident: 'saturday, you and me. pick a time 😎',
        },
      },
    ] as GlowUpText[],
  },

  hardest: {
    title: 'Which texts are hardest?',
    subtitle: 'Pick as many as you like.',
    idle: 'be honest. we won’t tell 😜',
    tiles: {
      start: { label: 'Starting a convo', sample: '“hey… um”', line: 'blank screen? not anymore 😜' },
      flirt: { label: 'Flirting', sample: '“you up? 👀”', line: 'leave this one to me 😏' },
      going: { label: 'Keeping it going', sample: '“haha yeah”', line: 'no more dead chats 😌' },
      confident: { label: 'Sounding confident', sample: '“sorry if this is dumb”', line: 'say less. I got you 😎' },
      no: { label: 'Saying no', sample: '“I can’t… maybe?”', line: 'we’ll say it nicely 🌸' },
      sorry: { label: 'Apologizing', sample: '“my bad…?”', line: 'we’ll make it right 💗' },
    },
  },

  style: {
    title: 'Your texting style',
    subtitle: 'Quick this-or-that. Watch your reply change.',
    howYoudReply: 'HOW YOU’D REPLY',
    pairs: {
      emoji: ['Emojis 😍', 'No emojis'] as [string, string],
      length: ['Long', 'Short'] as [string, string],
      vibe: ['Sweet', 'Chaotic'] as [string, string],
      laugh: ['haha', 'lol'] as [string, string],
    },
    /** Added in front of the reply: `big` goes with the first laugh option, `small` with the second. */
    laughBig: 'hahaha',
    laughSmall: 'lol',
    prompts: [
      {
        incoming: 'wanna hang later?',
        short: { sweet: 'yes, can’t wait', chaotic: 'SAY LESS' },
        long: { sweet: 'yes!! I was hoping you’d ask, can’t wait to see you', chaotic: 'YES. cancelling everything, see you there' },
      },
      {
        incoming: 'I made you a playlist',
        short: { sweet: 'that’s so sweet', chaotic: 'PRESSING PLAY' },
        long: { sweet: 'wait that’s so sweet, listening to it on repeat today', chaotic: 'OK if there’s no song I hate on it, I’ll be offended' },
      },
      {
        incoming: 'guess who just passed their exam',
        short: { sweet: 'so proud of you', chaotic: 'NO WAY' },
        long: { sweet: 'I knew you would, so proud of you, we’re celebrating', chaotic: 'NO WAY. I’m screaming, we’re throwing a party right now' },
      },
      {
        incoming: 'sorry, running 10 min late',
        short: { sweet: 'no worries, take your time', chaotic: 'I’M LEAVING' },
        long: { sweet: 'no worries at all, I’ll grab us a table, take your time', chaotic: 'it’s fine. I’ve already ordered for you. you’re getting the weird one' },
      },
      {
        incoming: 'what are you up to?',
        short: { sweet: 'thinking of you', chaotic: 'CRIMES' },
        long: { sweet: 'just finished my day, was hoping you’d text actually', chaotic: 'eating cereal for dinner and questioning every life choice' },
      },
      {
        incoming: 'I can’t sleep',
        short: { sweet: 'want to talk?', chaotic: 'SAME. CHAOS' },
        long: { sweet: 'want to talk for a bit? I’m here, no rush', chaotic: 'perfect, let’s rank every snack we’ve ever eaten' },
      },
      {
        incoming: 'did you see what they posted??',
        short: { sweet: 'omg yes, so cute', chaotic: 'I’M DECEASED' },
        long: { sweet: 'yes, it made my whole day honestly, so cute', chaotic: 'I saw it, gasped, dropped my phone, and now I need to talk' },
      },
      {
        incoming: 'movie night this friday?',
        short: { sweet: 'yes please', chaotic: 'I’M BRINGING SNACKS' },
        long: { sweet: 'yes please, you pick the movie, I’ll bring the blanket', chaotic: 'yes but I’m picking the movie and it’s going to be terrible' },
      },
      {
        incoming: 'I got the job!!',
        short: { sweet: 'you deserve it', chaotic: 'LET’S GOOO' },
        long: { sweet: 'you deserve it so much, I’m so happy for you', chaotic: 'LET’S GOOO. first paycheck buys my dinner, those are the rules' },
      },
      {
        incoming: 'thinking about you',
        short: { sweet: 'same here', chaotic: 'OBVIOUSLY' },
        long: { sweet: 'same here, honestly you’ve been on my mind all day', chaotic: 'obviously. I’m very thinkable-about. what’s the thought' },
      },
    ] as StylePrompt[],
  },

  heard: {
    reading: 'Getting to\nknow you…',
    done: 'This is\nyou, texting',
    readingCta: 'Getting to know you…',
    chatsLine: (names: string) => `In your chats: ${names}`,
    hardestLine: (names: string) => `Hardest part: ${names}`,
    tricky: {
      overthink: 'You overthink every reply',
      fast: 'Sometimes you hit send too fast',
      ghost: 'Sometimes you leave people on read',
      glowup: 'Your texts just need a little glow-up',
    },
    short: 'Short',
    long: 'Long',
    emojiHeavy: 'emoji-heavy',
    noEmojis: 'no emojis',
    chaotic: 'a bit chaotic',
    sweet: 'sweet',
    styleLine: (length: string, emojis: string, vibe: string) => `${length}, ${emojis} & ${vibe}`,
    /** Headline per mascot. */
    headlines: {
      sweet: 'You’re all **heart**, with a soft spot for **your people** 💜',
      playful: 'You’re **pure fun** with a **chaotic streak** 🤪',
      sassy: 'You’re a mix of **bold moves** and **quick wit** 😏',
      chill: 'You’re a mix of **chill vibes** and **deep thoughts** 💜',
      confident: 'You know **what you want**, and you **say it** 😎',
    } as Record<MoodId, string>,
  },

  persona: {
    spinning: 'Spinning…',
    letsGo: (mood: string) => `Let’s go, ${mood}`,
    share: 'Share',
    cardTitle: 'Your Flittry card',
    cardSubtitle: 'Made from your answers.',
    spinTitle: 'Meet your texting persona',
    spinSubtitle: 'Shuffling through your answers…',
    hint: 'Swipe to change · Tap to view',
    tapClose: 'Tap anywhere to close',
  },

  card: {
    /** The small line above the persona name, on the card. */
    kickerYou: 'YOU ARE',
    kicker: (name: string) => `${name.toUpperCase()} IS`,
    personas: { overthinking_romantic: 'The Overthinking Romantic', speedy_sender: 'The Speedy Sender', mysterious_ghost: 'The Mysterious Ghost', main_character: 'The Main Character' } as Record<Persona, string>,
    texts: 'Texts: ',
    weakSpot: 'Weak spot: ',
    bold: 'Bold',
    sweet: 'Sweet',
    short: 'Short',
    long: 'Long',
    emojiHeavy: 'Emoji-heavy',
    noEmojis: 'No emojis',
    list: (a: string, b: string, c: string) => `${a}, ${b}, ${c}`,
    flirt: 'Flirt',
    chaos: 'Chaos',
    emoji: 'Emoji',
    replySpeed: 'Reply speed',
    /** Tagline per mascot, and what the mascot says on the soft style (if anything). */
    looks: {
      sweet: { tagline: 'Soft, kind, and radiant.' },
      playful: { tagline: 'Fun, lively. Always positive.', line: 'Let’s glow! 😜' },
      sassy: { tagline: 'Bold moves. Quick wit.', line: 'only today? 😏' },
      chill: { tagline: 'Stay cool. No stress.' },
      confident: { tagline: 'Bold, focused, and self-assured.' },
    } as Record<MoodId, { tagline: string; line?: string }>,
    styles: { soft: 'Soft', cosmic: 'Cosmic', sticker: 'Sticker', bubbles: 'Bubbles' },
    styleA11y: (style: string) => `${style} card`,
    pick: 'Pick your card',
    pickSubtitle: 'Four looks, one you. Share your favorite.',
    shareThis: 'Share this card',
  },

  keyboardSetup: {
    title: 'Bring Flittry into\nyour chats',
    subtitle: 'Four quick steps in Settings.',
    cta: 'Open Settings  ›',
    steps: {
      gear: { title: 'Open Settings', sub: 'The button below opens Flittry’s page.' },
      keyboard: { title: 'Tap Keyboards', sub: 'It’s right there on Flittry’s page.' },
      toggle: { title: 'Turn on Flittry', sub: 'Switch on the Flittry keyboard.' },
      lock: { title: 'Allow Full Access', sub: 'Lets Flittry write replies with AI.' },
    },
    whyTitle: 'Why Full Access?',
    whyText: 'Typing works without it. It only lets the keyboard reach Flittry’s AI. Flittry never saves your messages.',
    learnMore: 'Learn more',
  },

  keyboardCheck: {
    title: 'Let’s make sure it works',
    samAnswer: 'ok you’re officially a natural 😳',
    sendToTest: 'Send a reply to test',
    sent: 'Sent!',
    placeholder: 'Say hi to Flittry…',
    replyA11y: 'Your reply',
    typingWithFlittry: 'You’re typing with Flittry ✨',
    notAdded: 'The Flittry keyboard isn’t added yet',
    switchHint: 'Hold 🌐 and pick Flittry',
    setUp: 'Set it up',
  },

  review: {
    title: 'Loving **Flittry**\nso far? 💜',
    subtitle: 'A quick rating helps more people\nfind their words, too.',
    rate: 'Rate us',
    later: 'Maybe Later',
    stars: (n: number) => `${n} star${n > 1 ? 's' : ''}`,
  },

  notifications: {
    title: 'Allow Flittry to send\nyou **notifications**',
    subtitle: 'Get notified about helpful tips\nand updates from Flittry.',
    allow: 'Allow',
    notNow: 'Not now',
    perks: {
      features: 'Discover new features',
      tips: 'Get helpful tips',
      updates: 'Never miss important updates',
      trial: 'Know before your free trial ends',
    },
  },

  allSet: {
    keyboardMissing: 'Keyboard not added yet',
    keyboardNoAccess: 'Full Access is off',
    titleName: (name: string) => `You’re all set, ${name}!`,
    title: 'You’re all set!',
    subtitle: 'Let’s make it fun together ✨',
    trial: 'Your 7-day free trial starts today, with\nfull access to every mood.',
    keyboard: 'Keyboard set up',
    finishLater: 'Finish later',
    defaultMood: (mood: string) => `Your default mood: ${mood}`,
    languages: 'Your languages',
    list: ', ',
  },

  trial: {
    title: 'Don’t worry',
    subtitle: 'We’ll send you a reminder before\nyour free trial ends',
    today: { title: 'Today', text: 'Full access to everything.' },
    dayFive: { title: 'Day 5', text: 'We’ll send you a friendly reminder.' },
    daySeven: { title: 'Day 7', text: 'Your plan starts. Cancel anytime before.' },
    noPayment: 'No payment due now',
    yearlyPrice: (price: string) => `just ${price} per year`,
  },

  paywall: {
    title: 'Unlock every mood',
    free: 'Free',
    plus: 'Plus',
    moods: 'Moods',
    allFive: 'All 5',
    replies: 'AI replies',
    threeADay: '3 a day',
    unlimited: 'Unlimited',
    sassy: (mood: string) => `${mood} (18+)`,
    rewrite: 'Rewrite and translate',
    create: 'Create your own Flittry',
    yearly: 'Yearly',
    weekly: 'Weekly',
    perMonth: (price: string) => `${price}/month`,
    perYear: 'per year',
    perWeek: 'per week',
    billedWeekly: 'Billed every week',
    save: (percent: number) => `Save ${percent}%`,
    trialBadge: '7-day free trial',
    startTrial: 'Start free trial',
    yearlyTerms: (price: string) => `Free for 7 days, then ${price} a year. Cancel before the trial ends and you won’t be charged.`,
    weeklyTerms: (price: string) => `${price} a week. Cancel anytime.`,
    terms: 'Terms of use',
    privacy: 'Privacy policy',
    restore: 'Restore',
    restoreA11y: 'Restore purchases',
  },

  tabs: { home: 'Home', settings: 'Settings' },

  settings: {
    title: 'Settings',
    appearance: 'Appearance',
    appearanceModes: { device: 'Device', light: 'Light', dark: 'Dark' },
    keyboard: 'Keyboard',
    keyboardLabel: 'Flittry keyboard',
    keyboardStates: { notAdded: 'Not added', noFullAccess: 'Full Access off', ready: 'Ready' },
    notifications: 'Notifications',
    notificationsLabel: 'Notifications',
    notificationsHint: 'Tips, new features and your trial reminder. Tap to turn them on or off in iOS Settings.',
    on: 'On',
    off: 'Off',
    language: 'Language',
    appLanguage: 'App language',
    writingLanguages: 'Writing languages',
    languageLimit: (max: number) => `That’s the limit: ${max} languages. Remove one to add another.`,
    defaultMood: 'Default mood',
    defaultMoodHint: 'The mood Flittry starts with. You can switch moods anytime while you type.',
    spice: 'Spice level',
    spiceLocked: 'Turn on “18 or older” in About you to change it.',
    spiceLevels: ['Teasing', 'Bold', '🔥'],
    about: 'About you',
    gender: 'Gender',
    chats: 'Who’s in your chats',
    hardest: 'Hardest texts',
    tricky: 'When a tricky text arrives',
    style: 'Texting style',
    version: (v: string) => `Flittry · Version ${v}`,
    notSet: 'Not set',
  },

  push: {
    trialReminder: { title: 'Your free trial ends in 2 days ⏰', body: 'Sassy here. Keep every mood, or cancel before it renews. Your call 😏' },
    test: { title: 'Flittry test 💜', body: 'Notifications work. See you soon!' },
  },

  inbox: {
    title: 'Notifications',
    readAll: 'Read all',
    deleteAll: 'Delete all',
    deleteAllTitle: 'Delete all notifications?',
    deleteAllBody: 'This can’t be undone.',
    cancel: 'Cancel',
    delete: 'Delete',
    emptyTitle: 'No notifications yet',
    emptyBody: 'We’ll let you know when there’s something new.',
    error: 'Couldn’t load your notifications.',
    retry: 'Try again',
    unread: 'Unread',
    unreadCount: (n: number) => (n === 1 ? '1 unread notification' : `${n} unread notifications`),
    swipeHint: 'Swipe left to delete',
  },
  auth: {
    moodTitle: 'Create your own mood',
    moodSubtitle: 'Sign in to make moods in your own style, and keep them on all your devices.',
    apple: 'Continue with Apple',
    google: 'Continue with Google',
    email: 'Continue with email',
    emailPlaceholder: 'you@example.com',
    emailSubtitle: 'Enter your email to sign in, or to create your account.',
    continue: 'Continue',
    passwordTitle: 'Welcome back',
    passwordSubtitle: (email: string) => `Enter the password for ${email}.`,
    passwordPlaceholder: 'Password',
    signIn: 'Sign in',
    forgot: 'Forgot password?',
    wrongPassword: 'That password isn’t right. Try again, or reset it.',
    createTitle: 'Create your account',
    createSubtitle: (email: string) => `Choose a password for ${email}.`,
    createAccount: 'Create account',
    resetTitle: 'Reset your password',
    newPasswordTitle: 'Choose a new password',
    newPasswordSubtitle: 'At least 8 characters. You’ll be signed in right after.',
    codeTitle: 'Check your email',
    codeSubtitle: (email: string) => `Enter the 6-digit code we sent to ${email}.`,
    verify: 'Verify',
    resend: 'Send a new code',
    back: 'Back',
    /** One sentence, cut around the two links: before, terms, between, privacy, after. */
    legal: { before: 'By continuing, you agree to Flittry’s ', terms: 'Terms of use', between: ' and ', privacy: 'Privacy policy', after: '.' },
    doneTitle: 'You’re signed in',
    doneSubtitle: 'Your moods and answers are now saved to your account. Creating your own mood is coming soon.',
    signedInAs: (email: string) => `Signed in as ${email}`,
    signOut: 'Sign out',
    close: 'Close',
    notReady: 'Sign-in isn’t set up yet.',
    genericError: 'Something went wrong. Please try again.',
    invalidEmail: 'Enter a valid email address.',
    plusA11y: 'Create your own mood',
    loginTitle: 'Welcome back',
    loginSubtitle: 'Sign in to get your Flittry back: your moods, your style and your settings.',
    saveTitle: 'Save your Flittry',
    saveSubtitle: 'Sign in to keep your moods, style and settings, even on a new phone.',
    notNow: 'Not now',
    restoring: 'Getting your Flittry back…',
    restoreFailed: 'Couldn’t get your Flittry back. Check your connection and try again.',
  },

  profile: {
    title: 'Profile',
    guestName: 'Guest',
    guestSubtitle: 'Sign in to keep your Flittry on all your devices.',
    signIn: 'Sign in',
    noName: 'You',
    memberSince: (date: string) => `Member since ${date}`,
    method: { apple: 'Signed in with Apple', google: 'Signed in with Google', email: 'Signed in with email' },
    account: 'Account',
    email: 'Email',
    signInMethod: 'Sign-in',
    methodShort: { apple: 'Apple', google: 'Google', email: 'Email code' },
    changePassword: 'Change password',
    createPassword: 'Create a password',
    signOut: 'Sign out',
    dangerZone: 'Delete',
    deleteAccount: 'Delete account',
    deleteData: 'Delete my data',
    deleteTitle: 'Delete your account?',
    deleteBody: 'Your account, settings and moods are deleted for good. This can’t be undone. A subscription isn’t cancelled: manage it in your App Store settings.',
    deleteDataTitle: 'Delete your data?',
    deleteDataBody: 'Your settings and answers are deleted from Flittry, and the app starts over.',
    deleteConfirm: 'Delete',
    cancel: 'Cancel',
    deleteFailed: 'Couldn’t delete right now. Check your connection and try again.',
    photoA11y: 'Profile photo',
  },

  report: {
    link: 'Report',
    a11y: 'Report this',
    contentTitle: 'Report this',
    contentSubtitle: 'What’s wrong with it? Your report helps keep Flittry kind and safe.',
    reasons: {
      offensive: 'Offensive or hateful',
      sexual: 'Sexual or too explicit',
      harassment: 'Bullying or harassment',
      harmful: 'Dangerous or harmful',
      wrong: 'Wrong or makes no sense',
      other: 'Something else',
    },
    detailsTitle: 'Anything to add?',
    detailsPlaceholder: 'Tell us more (optional)',
    problemTitle: 'Report a problem',
    problemSubtitle: 'What happened? The more details, the faster we can fix it.',
    problemPlaceholder: 'Describe the problem…',
    ideaTitle: 'Send feedback',
    ideaSubtitle: 'Ideas, wishes, love notes: we read everything.',
    ideaPlaceholder: 'Your feedback…',
    emailPlaceholder: 'Your email, to get an answer (optional)',
    addPicture: 'Add a screenshot',
    removePicture: 'Remove this picture',
    picture: (n: number) => `Picture ${n}`,
    send: 'Send',
    back: 'Back',
    sentTitle: 'Thanks for telling us',
    sentSubtitle: 'We read every report and look into it.',
    close: 'Close',
    help: 'Help',
    reportProblem: 'Report a problem',
    sendFeedback: 'Send feedback',
  },
  password: {
    changeTitle: 'Change password',
    createTitle: 'Create a password',
    verifyTitle: 'Let’s check it’s you',
    verifySubtitle: (email: string) => `We sent a 6-digit code to ${email}.`,
    verify: 'Verify',
    resend: 'Send a new code',
    sending: 'Sending the code…',
    newPassword: 'New password',
    repeatPassword: 'Repeat the new password',
    newSubtitle: 'Choose a password you don’t use anywhere else.',
    ruleLength: 'At least 8 characters',
    ruleMatch: 'Both passwords match',
    save: 'Save password',
    show: 'Show password',
    hide: 'Hide password',
    doneTitle: 'Password saved',
    doneSubtitle: 'Use it next time you sign in. Your other devices were signed out.',
    done: 'Done',
    tooShort: 'Use at least 8 characters.',
    mismatch: 'The passwords don’t match.',
    pwned: 'This password showed up in a data leak. Choose another one.',
    notEnabled: 'Passwords aren’t turned on for Flittry yet.',
    network: 'Couldn’t save it. Check your connection and try again.',
    codeWrong: 'That code isn’t right. Check it and try again.',
  },

  home: {
    title: 'Got a text?',
    subtitle: 'Paste it, pick a mood. Flittry finds the words.',
    inputPlaceholder: 'Paste the message you got…',
    send: 'Write my reply',
    moods: 'Reply in the mood',
    profile: 'Profile',
    notifications: 'Notifications',
    moodLocked: 'Turn on “18 or older” in Settings to unlock it.',
    keyboard: {
      addTitle: 'Add the Flittry keyboard',
      addBody: 'Settings → Flittry → Keyboards',
      accessTitle: 'Allow Full Access',
      accessBody: 'Needed for AI replies. Flittry never keeps what you type.',
      readyTitle: 'Your keyboard is ready',
      readyBody: 'In any chat, hold 🌐 and pick Flittry.',
      openSettings: 'Open Settings',
    },
  },
};

export type Strings = typeof en;

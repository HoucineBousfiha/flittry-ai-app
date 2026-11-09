import type { MoodId } from '@/theme';

import type { GlowUpText, NameLine, Strings, StylePrompt } from './en';

const say = (mood: MoodId, line: string) => ({ mood, line });
const react = (mood: MoodId, line: (name: string) => string) => ({ mood, line });

/**
 * Arabic: simple, friendly Arabic that reads the same across dialects. "Flittry" stays in Latin
 * letters, like the logo (a line starting with it needs \\u200F, or it would run left to right). Western digits, as on the rest of the iPhone in Arabic-speaking markets.
 */
export const ar: Strings = {
  common: {
    continue: 'متابعة',
    pickOne: 'اختر خيارًا للمتابعة',
    pickAtLeastOne: 'اختر خيارًا واحدًا على الأقل',
    skip: 'تخطٍّ الآن',
    back: 'رجوع',
    close: 'إغلاق',
    send: 'إرسال',
    stepOf: (step, total) => `الخطوة ${step} من ${total}`,
    phew: 'أوف، حسنًا',
    waitingSam: 'في انتظار سام…',
    tryFree: 'جرّب مقابل 0.00$',
  },

  brand: { slogan: 'مزاجك. كلماتك. Flittry الخاص بك.' },

  moods: { sweet: 'لطيف', playful: 'مرح', sassy: 'جريء', chill: 'هادئ', confident: 'واثق' },

  chat: {
    name: 'سام',
    initial: 'س',
    typing: 'يكتب…',
    waiting: 'ينتظر ردك…',
    online: 'متصل',
    message: 'رسالة',
    opening: 'إذن… ما وضعنا بالضبط؟ 👀',
    read: 'تمت القراءة',
    readFirst: 'تمت القراءة 1:47 ص',
    readSecond: 'تمت القراءة 1:48 ص',
  },

  keyboard: {
    rows: ['ضصثقفغعهخحج', 'شسيبلاتنمكط', 'ئءؤرىةوظ'],
    numbers: '123',
    return: 'إدخال',
    spaceHint: 'مفتاح المسافة. اضغط مطولًا واسحب لاختيار مزاج.',
  },

  getStarted: {
    start: 'ابدأ الآن',
    haveAccount: 'لديك حساب بالفعل؟',
    logIn: 'تسجيل الدخول',
    languageA11y: (language) => `لغة التطبيق: ${language}`,
    chooseLanguage: 'اختر لغة التطبيق',
  },

  languages: {
    title: 'بأي لغات\nتكتب رسائلك؟',
    search: 'ابحث عن لغة',
    pickUpTo: (max) => `اختر حتى ${max} لغات. يرد Flittry بأي منها.`,
    noMatch: (query) => `لا توجد لغة تطابق «${query}».`,
    remove: (language) => `إزالة ${language}`,
    main: 'الرئيسية',
    mainLanguage: 'اللغة الرئيسية',
    pickLanguage: 'اختر لغة',
  },

  languageNames: {
    en: 'الإنجليزية',
    ar: 'العربية',
    'zh-Hans': 'الصينية (المبسطة)',
    nl: 'الهولندية',
    fr: 'الفرنسية',
    de: 'الألمانية',
    hi: 'الهندية',
    id: 'الإندونيسية',
    it: 'الإيطالية',
    ja: 'اليابانية',
    ko: 'الكورية',
    pl: 'البولندية',
    'pt-BR': 'البرتغالية (البرازيل)',
    'pt-PT': 'البرتغالية (البرتغال)',
    ru: 'الروسية',
    es: 'الإسبانية',
    sv: 'السويدية',
    th: 'التايلاندية',
    tr: 'التركية',
    uk: 'الأوكرانية',
    ur: 'الأردية',
    vi: 'الفيتنامية',
  },

  stare: {
    drafts: ['لا أعرف… ماذا تقصد', 'هههه نحن فقط مرتاحان', 'بصراحة أنا معجب', 'حسنًا'],
    cta: 'آه، هذا واقعي جدًا',
    titleStart: 'كلنا مررنا',
    titleCircled: 'بهذا.',
    subtitle: 'تكتب، تمسح، تكتب من جديد… وما زلت لا تعرف ماذا تقول.',
  },

  meetMoods: {
    title: 'تعرّف على الأمزجة',
    shake: 'هزّ هاتفك قليلًا\nلإيقاظهم.',
    cta: 'اختر مزاجًا، وFlittry يجد الكلمات.',
    learn: 'اكتشف كيف يعمل',
    wakeFirst: 'هزّ هاتفك',
    playHint: 'أمِل الهاتف، هزّه، المسهم أو ارمِهم.',
    greetings: {
      sweet: 'أهلًا! سعيد برؤيتك 🥰',
      playful: 'مرة أخرى! أعدها 😜',
      sassy: 'على مهلك. لدي كرامتي 😏',
      chill: 'خمس دقائق أخرى 😌',
      confident: 'صباح الخير. لنبدأ العمل 😎',
    },
  },

  aha: {
    title: 'جرّب بنفسك',
    subtitle: 'اضغط مطولًا على مفتاح المسافة، واسحب بين الأمزجة، ثم أرسل.',
    replies: {
      sweet: 'بصراحة؟ أحب شخص إلى قلبي في العالم كله 🥰🌸',
      playful: 'لعبة لشخصين، طبعًا 😜',
      sassy: 'حسب… ماذا تريدنا أن نكون؟ 😏',
      chill: 'لا داعي للعجلة. الأمور بخير 😌',
      confident: 'أنت تعجبني. وأود أن أرى إلى أين سيأخذنا هذا.',
    },
    samAnswer: '😳 حسنًا، كان ردًا موفقًا',
    holdSpace: 'اضغط مطولًا على المسافة',
    slide: 'اسحب إلى مزاج',
    tapSend: 'اضغط على زر الإرسال',
  },

  name: {
    title: 'بماذا يناديك\n\u200FFlittry؟',
    subtitle: 'اسمك الأول أو لقبك فقط.',
    label: 'اسمك',
    placeholder: 'مثلًا: سارة',
    cta: 'اكتب اسمك',
    lines: [
      { idle: say('sweet', 'أهلًا بك. حجزنا لك مكانًا 🥰'), reply: react('playful', (n) => `${n}! أعجبني جدًا 😜`) },
      { idle: say('sweet', 'خذ راحتك. نحن نحبك أصلًا 💗'), reply: react('sassy', (n) => `${n}، حقًا؟ لا بأس 😏`) },
      { idle: say('sweet', 'بماذا يناديك أحبابك؟ 🌸'), reply: react('chill', (n) => `${n}. اسم جميل 😌`) },
      { idle: say('sweet', 'تفضل، كلنا آذان صاغية 🥰'), reply: react('confident', (n) => `${n}. اختيار قوي 😎`) },
      { idle: say('sweet', 'هذا هو الجزء المريح، أعدك 💗'), reply: react('playful', (n) => `${n}!! قلها مرة أخرى 🎉`) },
      { idle: say('sweet', 'كنا ننتظرك 💗'), reply: react('sassy', (n) => `${n}. أخيرًا 😏`) },

      { idle: say('playful', 'نحن لا نعضّ. غالبًا 😜'), reply: react('sassy', (n) => `أوه، ${n}. اسم جميل 😏`) },
      { idle: say('playful', 'لا أسماء مزيفة. حسنًا، واحد فقط 🤪'), reply: react('sweet', (n) => `${n}! ما أجمله 🥰`) },
      { idle: say('playful', 'هيا، نعدك ألا نضحك 😜'), reply: react('confident', (n) => `${n}. موافق 😎`) },
      { idle: say('playful', 'أراهن أن اسمك أروع من اسمي 🤪'), reply: react('chill', (n) => `${n}. نعم، رائع 😌`) },
      { idle: say('playful', 'اكتب بسرعة، جريء بدأ يتطفل 😜'), reply: react('sassy', (n) => `اهدأ. ${n}؟ ليس سيئًا 😏`) },
      { idle: say('playful', 'بسرعة، قبل أن ينام هادئ 🤪'), reply: react('chill', (n) => `${n}… عذرًا، أنا مستيقظ 😌`) },

      { idle: say('sassy', 'هيا. أبهرني 😏'), reply: react('sweet', (n) => `${n}! لا تهتم بجريء 🥰`) },
      { idle: say('sassy', 'لا تخجل. سأعرف على أي حال 😏'), reply: react('playful', (n) => `${n}! كُشف أمرك 😜`) },
      { idle: say('sassy', 'اختر اسمًا جيدًا. سأردده كثيرًا 😏'), reply: react('confident', (n) => `${n}. اختيار موفق 😎`) },
      { idle: say('sassy', 'لا أتحدث مع من لا اسم له 💅'), reply: react('chill', (n) => `${n}. أرأيت؟ سهل 😌`) },
      { idle: say('sassy', 'دعني أخمن. اسم مشاغب؟ 😏'), reply: react('sweet', (n) => `${n}! لا مشاغبة أبدًا 🥰`) },

      { idle: say('chill', 'لا داعي للعجلة. عندما تكون مستعدًا 😌'), reply: react('playful', (n) => `${n}! يستحق الانتظار 😜`) },
      { idle: say('chill', 'اللقب جيد أيضًا 😌'), reply: react('sassy', (n) => `${n}؟ يمكنني التعامل مع هذا 😏`) },
      { idle: say('chill', 'خذ وقتك. لن نذهب إلى أي مكان 😌'), reply: react('sweet', (n) => `آه، ${n}. أعجبني 🥰`) },
      { idle: say('chill', 'الأجواء هادئة هنا. اسمك؟ 😌'), reply: react('confident', (n) => `${n}. تم التسجيل 😎`) },
      { idle: say('chill', 'الاسم الأول يكفي. نحن بين أصدقاء 😌'), reply: react('sassy', (n) => `${n}. لطيف. ربما 😏`) },

      { idle: say('confident', 'اسم واحد، والباقي عليّ 😎'), reply: react('chill', (n) => `${n}. كل شيء بخير 😌`) },
      { idle: say('confident', 'كلمة واحدة. اجعلها تستحق 😎'), reply: react('sassy', (n) => `${n}؟ جرأة. أحب الجرأة 😏`) },
      { idle: say('confident', 'أنا وأنت، بلا رسميات 😎'), reply: react('sweet', (n) => `أهلًا ${n}! سعيد بوجودك 🥰`) },
      { idle: say('confident', 'سأتذكره. أنا أتذكر كل شيء 😎'), reply: react('playful', (n) => `${n}! لا أمزح 😜`) },
      { idle: say('confident', 'الاسم أولًا، ثم نبدأ العمل 😎'), reply: react('chill', (n) => `تشرفت بمعرفتك يا ${n} 😌`) },
      { idle: say('confident', 'تفضل. أعجبني أسلوبك من الآن 😎'), reply: react('playful', (n) => `${n}! الأسلوب مؤكد 😜`) },
    ] as NameLine[],
  },

  gender: {
    title: 'كيف يتحدث\n\u200FFlittry عنك؟',
    subtitle: 'ليبدو الرد صحيحًا في اللغات\nالتي تتغير كلماتها حسب الجنس.',
    options: { woman: 'أنثى', man: 'ذكر', nonbinary: 'غير ثنائي', none: 'أفضل عدم الإجابة' },
    andIm: 'وعمري',
    adult: '18 عامًا أو أكثر',
    adultA11y: 'عمري 18 عامًا أو أكثر',
    unlocks: (mood) => `يفتح مزاج ${mood}`,
  },

  chats: {
    title: 'من يملأ\nمحادثاتك؟',
    subtitle: 'اختر كل ما ينطبق.',
    chips: {
      crush: 'شخص معجب به',
      family: 'العائلة',
      work: 'العمل',
      situationship: 'علاقة غير واضحة',
      matches: 'تعارف جديد',
      partner: 'شريك الحياة',
      groups: 'المجموعات',
      friends: 'أعز الأصدقاء',
      other: 'غير ذلك',
    },
  },

  tricky: {
    title: 'عندما تصلك\nرسالة محيّرة…',
    options: {
      overthink: 'أفكر فيها طويلًا 🌀',
      fast: 'أرد بسرعة ثم أندم 🏃',
      ghost: 'أتركها دون رد 💀',
      glowup: 'أنا بخير، رسائلي تحتاج لمسة جمال فقط ✨',
    },
  },

  overthinking: {
    title: 'إلى أي حد\nتفرط في التفكير؟',
    subtitle: 'كن صادقًا. سيعرفون.',
    a11y: 'إلى أي حد تفرط في التفكير؟',
    levels: ['أرد فورًا 😎', 'ثوانٍ قليلة فقط', 'بضع دقائق…', 'وقت طويل جدًا', 'أحتاج أسبوعًا لأتعافى 💀'],
    low: 'أرد فورًا',
    high: 'أنقذوني',
  },

  leftOnRead: {
    message: 'إذن… هل تحبني أم لا؟ 👀',
    stages: ['الأحد', 'الاثنين', 'الثلاثاء', 'الشهر الماضي', 'قبل 3 أشهر', 'قبل 6 أشهر', 'قبل 9 أشهر', 'قبل عام'],
    readAt: (when) => `تمت القراءة · ${when}`,
    title: '\u200FOups! تركت الرسالة\nدون رد مجددًا؟',
    subtitle: 'لست وحدك. أحيانًا يصعب إيجاد الكلمات. يقدم لك Flittry ردًا في ثوانٍ، حتى لا يختفي أحد عن أحد بالخطأ.',
  },

  tooFast: {
    question: 'هل أنت متفرغ الليلة؟',
    reply: 'لا هههه',
    regret: 'انتظر قصدي نعم',
    title: '\u200FOups! كلنا ضغطنا\nإرسال بسرعة.',
    subtitle: 'لا تقلق، لست وحدك. مع Flittry تحصل على رد أفضل في ثوانٍ، فلا تضطر للاعتذار بعد الآن.',
  },

  glowUp: {
    title: 'كلماتك، بلمسة\nمن Flittry.',
    subtitle: 'اختر مزاجًا وشاهد نصك يتغير.',
    cta: 'أريد هذا',
    yourText: 'نصك',
    withMood: (mood) => `بأسلوب ${mood}`,
    moodA11y: 'المزاج',
    texts: [
      {
        text: 'حسنًا أراك غدًا',
        rewrites: {
          sweet: 'لا أطيق الانتظار لرؤيتك غدًا 🌸💗',
          playful: 'غدًا؟؟ سألغي كل مواعيدي 🤪',
          sassy: 'أراك غدًا. حاول أن تجاريني 😏',
          chill: 'غدًا مناسب. إلى اللقاء 😌',
          confident: 'أراك غدًا. أنا أختار المكان 😎',
        },
      },
      {
        text: 'آسف كنت مشغولًا',
        rewrites: {
          sweet: 'آسف! كنت في بالي طوال اليوم 🥺💗',
          playful: 'آسف، كنت مشغولًا بكوني رائعًا 🤪',
          sassy: 'كنت مشغولًا. اشتقت إليّ بهذه السرعة؟ 😏',
          chill: 'معذرة، يوم مزدحم. كل شيء بخير؟ 😌',
          confident: 'كنت مشغولًا. أنا متفرغ الآن، ما الأخبار؟ 😎',
        },
      },
      {
        text: 'هههه',
        rewrites: {
          sweet: 'دائمًا ترسم البسمة على وجهي 🥰',
          playful: 'توقف، أنا أبكي من الضحك 😂',
          sassy: 'لطيف. هل هذا أفضل ما لديك؟ 😏',
          chill: 'هههه معك حق 😌',
          confident: 'حسنًا، كانت جيدة. دوري الآن 😎',
        },
      },
      {
        text: 'عيد ميلاد سعيد',
        rewrites: {
          sweet: 'عيد ميلاد سعيد لأحب الناس إليّ 🎂💗',
          playful: 'سنة جديدة، وما زلت خطرًا 🎉🤪',
          sassy: 'عيد ميلاد سعيد. العمر يليق بك 😏',
          chill: 'كل عام وأنت بخير. يوم سعيد 😌',
          confident: 'عيد ميلاد سعيد. العشاء عليّ 😎',
        },
      },
      {
        text: 'لن أستطيع الليلة',
        rewrites: {
          sweet: 'آسف جدًا، هل يناسبك غدًا؟ 🥺',
          playful: 'الأريكة اختطفتني، أرسل الوجبات الخفيفة 🤪',
          sassy: 'ليس الليلة. ستنجو 😏',
          chill: 'سأعتذر الليلة. المرة القادمة 😌',
          confident: 'ليس الليلة. سأرتب المرة القادمة 😎',
        },
      },
      {
        text: 'حظًا موفقًا اليوم',
        rewrites: {
          sweet: 'ستنجح، أنا معك بقلبي 💗',
          playful: 'اذهب وتألق، بلا ضغط 🤪',
          sassy: 'حظ؟ لن تحتاج إليه 😏',
          chill: 'ستكون بخير. تنفس 😌',
          confident: 'أنت مستعد. انطلق 😎',
        },
      },
      {
        text: 'اشتقت إليك',
        rewrites: {
          sweet: 'اليوم أجمل عندما تكون فيه 🥺💗',
          playful: 'عد، لم يعد لدي من أزعجه 🤪',
          sassy: 'اشتقت إليك. لا يصيبك الغرور 😏',
          chill: 'كنت أفكر فيك. هذا كل شيء 😌',
          confident: 'اشتقت إليك. متى تكون متفرغًا؟ 😎',
        },
      },
      {
        text: 'هل أنت غاضب مني؟',
        rewrites: {
          sweet: 'هل أزعجتك؟ أريد أن أصلح الأمر 🥺',
          playful: 'من 1 إلى غاضب، أين نحن؟ 🤪',
          sassy: 'أنت صامت. هذا جديد. تكلم 😏',
          chill: 'مرحبًا، كل شيء بخير؟ 😌',
          confident: 'هناك شيء غير طبيعي. لنتحدث 😎',
        },
      },
      {
        text: 'ماذا تفعل',
        rewrites: {
          sweet: 'أهلًا بك. كيف يمضي يومك؟ 🌸',
          playful: 'بسرعة، أخبرني بشيء مجنون 🤪',
          sassy: 'بدأت تشعر بالملل؟ أفهمك 😏',
          chill: 'ما أخبارك اليوم؟ 😌',
          confident: 'متفرغ لاحقًا؟ لدي فكرة 😎',
        },
      },
      {
        text: 'شكرًا',
        rewrites: {
          sweet: 'أنت ألطف إنسان، شكرًا لك 💗',
          playful: 'أنا مدين لك بواحدة. أو اثنتي عشرة 🤪',
          sassy: 'حسنًا، كنت محقًا. شكرًا 😏',
          chill: 'أقدّرك، بصدق 😌',
          confident: 'شكرًا. لن أنسى هذا 😎',
        },
      },
      {
        text: 'آسف',
        rewrites: {
          sweet: 'أنا آسف حقًا. أنت تهمني 🥺',
          playful: 'آسف! هل تقبل وجبة خفيفة واحدة (1)؟ 🤪',
          sassy: 'أنا آسف. استمتع، هذا نادر 😏',
          chill: 'معذرة. ما كان عليّ قول ذلك 😌',
          confident: 'كنت مخطئًا. سأصلح الأمر 😎',
        },
      },
      {
        text: 'ماذا ستفعل نهاية الأسبوع',
        rewrites: {
          sweet: 'هل أستطيع رؤيتك نهاية الأسبوع؟ 🥰',
          playful: 'الخطة: أنت، أنا، وكثير من الوجبات الخفيفة 🤪',
          sassy: 'فرّغ نهاية أسبوعك. أنا ممتع إلى هذا الحد 😏',
          chill: 'هل من خطط لنهاية الأسبوع؟ 😌',
          confident: 'السبت، أنا وأنت. اختر الوقت 😎',
        },
      },
    ] as GlowUpText[],
  },

  hardest: {
    title: 'أي الرسائل\nأصعب عليك؟',
    subtitle: 'اختر ما تشاء.',
    idle: 'كن صادقًا. لن نخبر أحدًا 😜',
    tiles: {
      start: { label: 'بدء محادثة', sample: '«مرحبًا… امم»', line: 'شاشة فارغة؟ ليس بعد الآن 😜' },
      flirt: { label: 'المغازلة', sample: '«مستيقظ؟ 👀»', line: 'اترك هذه لي 😏' },
      going: { label: 'إبقاء الحوار حيًا', sample: '«هههه نعم»', line: 'لا مزيد من المحادثات الميتة 😌' },
      confident: { label: 'الظهور بثقة', sample: '«آسف إن كان سؤالًا سخيفًا»', line: 'لا تقل المزيد. أنا معك 😎' },
      no: { label: 'قول لا', sample: '«لا أستطيع… ربما؟»', line: 'سنقولها بلطف 🌸' },
      sorry: { label: 'الاعتذار', sample: '«خطئي…؟»', line: 'سنصلح الأمر 💗' },
    },
  },

  style: {
    title: 'أسلوبك في الكتابة',
    subtitle: 'اختيارات سريعة. شاهد ردك يتغير.',
    howYoudReply: 'كيف سترد',
    pairs: {
      emoji: ['إيموجي 😍', 'بدون إيموجي'],
      length: ['طويل', 'قصير'],
      vibe: ['لطيف', 'فوضوي'],
      laugh: ['هههه', 'لول'],
    },
    laughBig: 'ههههههه',
    laughSmall: 'لول',
    prompts: [
      {
        incoming: 'نخرج لاحقًا؟',
        short: { sweet: 'نعم، متشوق', chaotic: 'أنا قادم!!!' },
        long: { sweet: 'نعم!! كنت أتمنى أن تسأل، متشوق لرؤيتك', chaotic: 'نعم!!! سألغي كل شيء، أراك هناك' },
      },
      {
        incoming: 'صنعت لك قائمة أغانٍ',
        short: { sweet: 'ما ألطفك', chaotic: 'شغّلها فورًا!!!' },
        long: { sweet: 'انتظر، ما ألطفك، سأسمعها طوال اليوم', chaotic: 'إن لم تكن فيها أغنية أكرهها، سأغضب' },
      },
      {
        incoming: 'خمن من نجح في امتحانه',
        short: { sweet: 'فخور بك', chaotic: 'مستحيل!!!' },
        long: { sweet: 'كنت أعرف، أنا فخور بك، سنحتفل', chaotic: 'مستحيل!!! أنا أصرخ، سنقيم حفلة الآن' },
      },
      {
        incoming: 'آسف، سأتأخر 10 دقائق',
        short: { sweet: 'لا مشكلة، خذ وقتك', chaotic: 'أنا مغادر!!!' },
        long: { sweet: 'لا مشكلة أبدًا، سأحجز طاولة، خذ وقتك', chaotic: 'لا بأس. طلبت لك مسبقًا. ستأكل الطبق الغريب' },
      },
      {
        incoming: 'ماذا تفعل؟',
        short: { sweet: 'أفكر فيك', chaotic: 'أرتكب الجرائم!!!' },
        long: { sweet: 'أنهيت يومي للتو، وكنت أتمنى أن تراسلني', chaotic: 'آكل حبوب الفطور على العشاء وأراجع كل قراراتي' },
      },
      {
        incoming: 'لا أستطيع النوم',
        short: { sweet: 'نتحدث؟', chaotic: 'وأنا كذلك!!! فوضى' },
        long: { sweet: 'نتحدث قليلًا؟ أنا هنا، بلا عجلة', chaotic: 'ممتاز، لنرتب كل ما أكلناه في حياتنا' },
      },
      {
        incoming: 'هل رأيت ما نشروه؟؟',
        short: { sweet: 'نعم، جميل جدًا', chaotic: 'لقد متّ!!!' },
        long: { sweet: 'نعم، جعل يومي أجمل بصراحة، لطيف جدًا', chaotic: 'رأيته، شهقت، أسقطت هاتفي، والآن يجب أن نتحدث' },
      },
      {
        incoming: 'ليلة أفلام هذا الجمعة؟',
        short: { sweet: 'نعم من فضلك', chaotic: 'سأحضر التسالي!!!' },
        long: { sweet: 'نعم من فضلك، اختر الفيلم وأنا أحضر الغطاء', chaotic: 'نعم لكن أنا أختار الفيلم وسيكون فظيعًا' },
      },
      {
        incoming: 'حصلت على الوظيفة!!',
        short: { sweet: 'أنت تستحقها', chaotic: 'هيا بنااا!!!' },
        long: { sweet: 'تستحقها كثيرًا، أنا سعيد جدًا من أجلك', chaotic: 'هيا بنااا!!! أول راتب يدفع عشائي، هذه هي القواعد' },
      },
      {
        incoming: 'أفكر فيك',
        short: { sweet: 'وأنا أيضًا', chaotic: 'طبعًا!!!' },
        long: { sweet: 'وأنا أيضًا، بصراحة لم تغب عن بالي اليوم', chaotic: 'طبعًا. أنا شخص يستحق التفكير. ما الفكرة؟' },
      },
    ] as StylePrompt[],
  },

  heard: {
    reading: 'نتعرف\nعليك…',
    done: 'هذا أنت\nعندما تراسل',
    readingCta: 'نتعرف عليك…',
    chatsLine: (names) => `في محادثاتك: ${names}`,
    hardestLine: (names) => `الأصعب: ${names}`,
    tricky: {
      overthink: 'تفكر طويلًا في كل رد',
      fast: 'أحيانًا تضغط إرسال بسرعة',
      ghost: 'أحيانًا تترك الناس دون رد',
      glowup: 'رسائلك تحتاج فقط إلى لمسة جمال',
    },
    short: 'قصير',
    long: 'طويل',
    emojiHeavy: 'مليء بالإيموجي',
    noEmojis: 'بدون إيموجي',
    chaotic: 'فوضوي قليلًا',
    sweet: 'لطيف',
    styleLine: (length, emojis, vibe) => `${length}، ${emojis} و${vibe}`,
    headlines: {
      sweet: 'كلك **قلب**، ولـ**أحبتك** مكانة خاصة 💜',
      playful: '**مرح خالص** مع **لمسة فوضى** 🤪',
      sassy: 'مزيج من **الجرأة** و**سرعة البديهة** 😏',
      chill: 'مزيج من **الهدوء** و**الأفكار العميقة** 💜',
      confident: 'تعرف **ما تريد**، و**تقوله** 😎',
    },
  },

  persona: {
    spinning: 'جارٍ الاختيار…',
    letsGo: (mood) => `هيا يا ${mood}`,
    share: 'مشاركة',
    cardTitle: 'بطاقتك من Flittry',
    cardSubtitle: 'صُنعت من إجاباتك.',
    spinTitle: 'اكتشف شخصيتك',
    spinSubtitle: 'نراجع إجاباتك…',
    hint: 'اسحب للتغيير · اضغط للعرض',
    tapClose: 'اضغط في أي مكان للإغلاق',
  },

  card: {
    kickerYou: 'شخصيتك',
    kicker: (name) => `شخصية ${name}`,
    personas: { overthinking_romantic: 'الرومانسي كثير التفكير', speedy_sender: 'صاحب الرد السريع', mysterious_ghost: 'الشبح الغامض', main_character: 'البطل الرئيسي' },
    texts: 'الرسائل: ',
    weakSpot: 'نقطة الضعف: ',
    bold: 'جريئة',
    sweet: 'لطيفة',
    short: 'قصيرة',
    long: 'طويلة',
    emojiHeavy: 'مليئة بالإيموجي',
    noEmojis: 'بدون إيموجي',
    list: (a, b, c) => `${a}، ${b}، ${c}`,
    flirt: 'المغازلة',
    chaos: 'الفوضى',
    emoji: 'إيموجي',
    replySpeed: 'سرعة الرد',
    looks: {
      sweet: { tagline: 'رقيق، طيب ومشرق.' },
      playful: { tagline: 'مرح ونشيط. إيجابي دائمًا.', line: 'لنتألق! 😜' },
      sassy: { tagline: 'جرأة وسرعة بديهة.', line: 'اليوم فقط؟ 😏' },
      chill: { tagline: 'ابقَ هادئًا. بلا توتر.' },
      confident: { tagline: 'جريء، مركّز وواثق.' },
    },
    styles: { soft: 'ناعمة', cosmic: 'كونية', sticker: 'ملصق', bubbles: 'فقاعات' },
    styleA11y: (style) => `بطاقة ${style}`,
    pick: 'اختر بطاقتك',
    pickSubtitle: 'أربعة أشكال، وأنت واحد. شارك المفضلة.',
    shareThis: 'مشاركة هذه البطاقة',
  },

  keyboardSetup: {
    title: 'أدخل Flittry\nإلى محادثاتك',
    subtitle: 'أربع خطوات سريعة في الإعدادات.',
    cta: 'فتح الإعدادات  ‹',
    steps: {
      gear: { title: 'افتح الإعدادات', sub: 'اذهب إلى إعدادات جهازك.' },
      keyboard: { title: 'اضغط عام، ثم لوحات المفاتيح', sub: 'ابحث عن إعدادات لوحة المفاتيح.' },
      toggle: { title: 'فعّل Flittry', sub: 'فعّل لوحة مفاتيح Flittry.' },
      lock: { title: 'اسمح بالوصول الكامل', sub: 'امنح Flittry الوصول الكامل إلى لوحة المفاتيح.' },
    },
    whyTitle: 'لماذا الوصول الكامل؟',
    whyText: 'الكتابة تعمل بدونه. هو فقط يتيح للوحة المفاتيح الاتصال بذكاء Flittry. لا يحفظ Flittry رسائلك أبدًا.',
    learnMore: 'اعرف المزيد',
  },

  keyboardCheck: {
    title: 'لنتأكد أنه يعمل',
    samAnswer: 'حسنًا، أنت موهوب رسميًا 😳',
    sendToTest: 'أرسل ردًا للتجربة',
    sent: 'تم الإرسال!',
    placeholder: 'قل مرحبًا لـFlittry…',
    replyA11y: 'ردك',
  },

  review: {
    title: 'هل أعجبك\n\u200F**Flittry** حتى الآن؟ 💜',
    subtitle: 'تقييم سريع يساعد المزيد من الناس\nعلى إيجاد كلماتهم أيضًا.',
    rate: 'قيّمنا',
    later: 'ربما لاحقًا',
    stars: (n) => (n === 1 ? 'نجمة واحدة' : n === 2 ? 'نجمتان' : `${n} نجوم`),
  },

  notifications: {
    title: 'اسمح لـFlittry بإرسال\n**الإشعارات** إليك',
    subtitle: 'احصل على نصائح مفيدة\nوآخر أخبار Flittry.',
    allow: 'السماح',
    notNow: 'ليس الآن',
    perks: {
      features: 'اكتشف الميزات الجديدة',
      tips: 'احصل على نصائح مفيدة',
      updates: 'لا تفوّت التحديثات المهمة',
      trial: 'اعرف قبل انتهاء تجربتك المجانية',
    },
  },

  allSet: {
    title: 'كل شيء جاهز!',
    subtitle: 'لنجعلها ممتعة معًا ✨',
    trial: 'تبدأ تجربتك المجانية لمدة 7 أيام اليوم،\nمع وصول كامل إلى كل الأمزجة.',
    keyboard: 'إعداد لوحة المفاتيح',
    finishLater: 'أكمل لاحقًا',
    defaultMood: (mood) => `مزاجك الافتراضي: ${mood}`,
    languages: 'لغاتك',
    list: '، ',
  },

  trial: {
    title: 'لا تقلق',
    subtitle: 'سنرسل لك تذكيرًا قبل\nانتهاء تجربتك المجانية',
    today: { title: 'اليوم', text: 'وصول كامل إلى كل شيء.' },
    dayFive: { title: 'اليوم 5', text: 'سنرسل لك تذكيرًا لطيفًا.' },
    daySeven: { title: 'اليوم 7', text: 'يبدأ اشتراكك. يمكنك الإلغاء قبل ذلك في أي وقت.' },
    noPayment: 'لا يوجد دفع الآن',
    yearlyPrice: (price) => `فقط ${price} في السنة`,
  },

  paywall: {
    title: 'افتح كل الأمزجة',
    free: 'مجاني',
    plus: 'Plus',
    moods: 'الأمزجة',
    allFive: 'الـ5 كلها',
    replies: 'ردود الذكاء الاصطناعي',
    threeADay: '3 يوميًا',
    unlimited: 'بلا حدود',
    sassy: (mood) => `${mood} (+18)`,
    rewrite: 'إعادة الصياغة والترجمة',
    create: 'أنشئ Flittry الخاص بك',
    yearly: 'سنوي',
    weekly: 'أسبوعي',
    perMonth: (price) => `${price}/شهر`,
    perYear: 'في السنة',
    perWeek: 'في الأسبوع',
    billedWeekly: 'يُدفع كل أسبوع',
    save: (percent) => `وفّر ${percent}%`,
    trialBadge: 'تجربة مجانية 7 أيام',
    startTrial: 'ابدأ التجربة المجانية',
    yearlyTerms: (price) => `مجانًا لمدة 7 أيام، ثم ${price} في السنة. ألغِ قبل انتهاء التجربة ولن يتم خصم أي مبلغ.`,
    weeklyTerms: (price) => `${price} في الأسبوع. يمكنك الإلغاء في أي وقت.`,
    terms: 'شروط الاستخدام',
    privacy: 'سياسة الخصوصية',
    restore: 'استعادة',
    restoreA11y: 'استعادة المشتريات',
  },

  tabs: { home: 'الرئيسية', settings: 'الإعدادات' },

  settings: {
    title: 'الإعدادات',
    appearance: 'المظهر',
    appearanceModes: { device: 'الجهاز', light: 'فاتح', dark: 'داكن' },
    notifications: 'الإشعارات',
    notificationsLabel: 'السماح بالإشعارات',
    notificationsHint: 'نصائح، ميزات جديدة وتذكير نهاية التجربة.',
    notificationsBlocked: 'متوقفة في إعدادات iOS. فعّلها لفتح الإعدادات.',
    language: 'اللغة',
    appLanguage: 'لغة التطبيق',
    writingLanguages: 'لغات الكتابة',
    languageLimit: (max) => `هذا هو الحد: ${max} لغات. أزل لغة لإضافة أخرى.`,
    defaultMood: 'المزاج الافتراضي',
    defaultMoodHint: 'المزاج الذي يبدأ به Flittry. يمكنك تغيير المزاج في أي وقت أثناء الكتابة.',
    spice: 'مستوى الجرأة',
    spiceLocked: 'فعّل «18 عامًا أو أكثر» في قسم «عنك» لتغييره.',
    spiceLevels: ['مداعب', 'جريء', '🔥'],
    about: 'عنك',
    gender: 'الجنس',
    chats: 'من في محادثاتك',
    hardest: 'الرسائل الأصعب',
    tricky: 'عند وصول رسالة محيّرة',
    style: 'أسلوب الكتابة',
    version: (v) => `Flittry · الإصدار ${v}`,
    notSet: 'غير محدد',
  },

  push: {
    trialReminder: { title: 'تنتهي تجربتك المجانية بعد يومين ⏰', body: 'معك جريء. احتفظ بكل الأمزجة، أو ألغِ قبل التجديد. القرار لك 😏' },
    test: { title: 'تجربة Flittry 💜', body: 'الإشعارات تعمل. إلى اللقاء!' },
  },

  home: {
    hiNoName: 'أهلًا!',
    hi: (name) => `أهلًا ${name}!`,
    ready: (mood) => `${mood} جاهز متى شئت.`,
  },
};

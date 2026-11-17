#!/usr/bin/env python3
"""Builds source/fr.html and source/ar.html from source/en.html.

en.html is the only design file: edit it, then run this script and render.sh for each language.
Every English string must be found, so a design change that breaks a translation fails loudly.
Arabic is mirrored right to left (each frame flipped, text and art flipped back) and its
frames run right to left across the panorama, as the App Store shows them in Arabic.
"""
from pathlib import Path

SRC = Path(__file__).parent / "source"
EN = (SRC / "en.html").read_text()

# (English as it appears in en.html, French, Arabic)
T = [
    ('<html lang="en">', '<html lang="fr">', '<html lang="ar">'),
    ("App Store screenshots (EN)", "App Store screenshots (FR)", "App Store screenshots (AR)"),
    # 1 · hero
    (">THE AI KEYBOARD<", ">LE CLAVIER IA<", ">لوحة المفاتيح الذكية<"),
    (">Rizz on Demand<", ">Rizz à volonté<", ">سحرك عند الطلب<"),
    ('Never stuck<br>on a <span class="hl">text</span> again.',
     'Plus jamais<br><span class="hl">sans réponse.</span>',
     'لن تحتار<br>في <span class="hl">الرد</span> بعد اليوم.'),
    (">Them · 11:42 PM<", ">Reçu · 23:42<", ">وصلتك · 11:42 م<"),
    ('so… what are we? <span class="emoji">👀</span>',
     'alors… on est quoi ? <span class="emoji">👀</span>',
     'إذن… ما نحن بالضبط؟ <span class="emoji">👀</span>'),
    ('depends… are you asking me out? <span class="emoji">😏</span>',
     'ça dépend… tu m’invites à sortir ? <span class="emoji">😏</span>',
     'حسب… هل تدعوني للخروج؟ <span class="emoji">😏</span>'),
    ("✦ Written by Flittry · Sassy mood", "✦ Écrit par Flittry · humeur Rebelle", "✦ كتبها Flittry · مزاج جريء"),
    ('<span style="font-size:60px">←</span> Sassy <span style="font-size:60px">→</span>',
     '<span style="font-size:60px">←</span> Rebelle <span style="font-size:60px">→</span>',
     '<span style="font-size:60px">→</span> جريء <span style="font-size:60px">←</span>'),  # shown right to left: arrows end up pointing outward
    (">HOLD SPACE · SLIDE TO A MOOD<", ">MAINTIENS ESPACE · GLISSE<", ">اضغط على المسافة واسحب<"),
    # 2 · five moods
    ("One message<i></i>five moods", "Un message<i></i>cinq humeurs", "رسالة واحدة<i></i>خمسة أمزجة"),
    ('One text.<br><span class="hl">Five vibes.</span>',
     'Un texto.<br><span class="hl">Cinq vibes.</span>',
     'رسالة واحدة.<br><span class="hl">خمس نبرات.</span>'),
    ('top:620px">Them<', 'top:620px">Reçu<', 'top:620px">وصلتك<'),
    ('wanna grab drinks tonight? <span class="emoji">🍸</span>',
     'un verre ce soir ? <span class="emoji">🍸</span>',
     'نطلع الليلة؟ <span class="emoji">✨</span>'),
    ('>Sweet</div><div class="t">honestly? you made my whole day <span class="emoji">🥹</span>',
     '>Tendre</div><div class="t">tu viens d’illuminer ma journée <span class="emoji">🥹</span>',
     '>لطيف</div><div class="t">بصراحة؟ أسعدت يومي كله <span class="emoji">🥹</span>'),
    ('>Playful</div><div class="t">say less. loser buys round two <span class="emoji">😜</span>',
     '>Espiègle</div><div class="t">dis plus rien. le perdant paie la 2e <span class="emoji">😜</span>',
     '>مرح</div><div class="t">اتفقنا، بس اللي يتأخر يدفع <span class="emoji">😜</span>'),
    ('>Sassy</div><div class="t" style="font-size:48px">thought you\'d never ask <span class="emoji">😏</span> 8pm?',
     '>Rebelle</div><div class="t" style="font-size:48px">enfin tu demandes <span class="emoji">😏</span> 20h ?',
     '>جريء</div><div class="t" style="font-size:48px">أخيرًا سألت <span class="emoji">😏</span> الساعة 8؟'),
    ('>Chill</div><div class="t">no plans, no stress. I\'m in <span class="emoji">😌</span>',
     '>Cool</div><div class="t">zéro plan, zéro stress. je suis là <span class="emoji">😌</span>',
     '>هادئ</div><div class="t">بلا خطط، بلا توتر. أنا معك <span class="emoji">😌</span>'),
    (">Confident</div><div class=\"t\">8pm. I know the spot. Dress nice.",
     ">Confiant</div><div class=\"t\">20h. Je réserve. Toi, sois à l’heure.",
     ">واثق</div><div class=\"t\">الساعة 8. المكان عليّ، والوقت عليك."),
    # 3 · every chat
    (">Right in your keyboard<", ">Directement dans ton clavier<", ">داخل لوحة مفاتيحك<"),
    ('Works in<br><span class="hl">every chat.</span>',
     'Partout où<br><span class="hl">tu écris.</span>',
     'يعمل في<br><span class="hl">كل محادثة.</span>'),
    ("</span> Messages</div>", "</span> Messages</div>", "</span> الرسائل</div>"),
    ("</span> DMs</div>", "</span> DM</div>", "</span> الخاص</div>"),
    ("</span> Dating</div>", "</span> Rencontres</div>", "</span> المواعدة</div>"),
    ("</span> Group chats</div>", "</span> Groupes</div>", "</span> المجموعات</div>"),
    ("</span> Email</div>", "</span> E-mail</div>", "</span> البريد</div>"),
    ("✦ REPLIES IN SASSY MOOD", "✦ RÉPONSES EN MODE REBELLE", "✦ ردود بمزاج جريء"),
    ("only if you're coming over", "seulement si tu passes", "فقط إذا كنت ستأتي"),
    ("depends who's asking", "ça dépend qui demande", "حسب من يسأل"),
    ("for you? always", "pour toi ? toujours", "لك؟ دائمًا"),
    ('you up? <span class="emoji">🌙</span>', 'tu dors ? <span class="emoji">🌙</span>', 'صاحي؟ <span class="emoji">🌙</span>'),
    ("const rows = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];",
     "const rows = ['azertyuiop', 'qsdfghjklm', 'wxcvbn'];",
     # reversed: the mirrored frame puts the first key on the right
     "const rows = ['جحخهعغفقصض', 'كمنتالبيسش', 'ىورزدذطظء'];"),
    ("> Sassy</span>');", "> Rebelle</span>');", "> جريء</span>');"),
    ("big(910, 186, 'return', 1);", "big(910, 186, 'retour', 1);", "big(910, 186, 'عودة', 1);"),
    # 4 · languages
    ("Translate<i></i>reply<i></i>repeat", "Traduis<i></i>réponds<i></i>recommence", "ترجم<i></i>رد<i></i>كرّر"),
    ('Speak their<br><span class="hl">language.</span>',
     'Parle<br><span class="hl">sa langue.</span>',
     'تكلّم<br><span class="hl">لغتهم.</span>'),
    ('<span style="font-size:46px;color:var(--violet)">→</span>',
     '<span style="font-size:46px;color:var(--violet)">→</span>',
     '<span style="font-size:46px;color:var(--violet)">←</span>'),
    ("<b style=\"color:var(--violet)\">EN</b>&nbsp; English",
     "<b style=\"color:var(--violet)\">FR</b>&nbsp; Français",
     "<b style=\"color:var(--violet)\">AR</b>&nbsp; العربية"),
    ('What if we meet tomorrow? <span class="emoji">☕️</span>',
     'Et si on se voyait demain ? <span class="emoji">☕️</span>',
     'ما رأيك أن نلتقي غدًا؟ <span class="emoji">☕️</span>'),
    (">Reply in Spanish<", ">Répondre en espagnol<", ">رد بالإسبانية<"),
    (">🔊 Listen<", ">🔊 Écouter<", ">🔊 استمع<"),
    # 5 · rewrite + finale
    ("Rewrite<i></i>shorten<i></i>expand", "Réécris<i></i>raccourcis<i></i>développe", "أعد الصياغة<i></i>اختصر<i></i>وسّع"),
    ('Make every<br><span class="hl">word hit.</span>',
     'Chaque mot<br><span class="hl">fait mouche.</span>',
     'اجعل كل<br><span class="hl">كلمة تصيب.</span>'),
    (">What you wrote<", ">Ce que tu as écrit<", ">ما كتبته<"),
    (">hey sorry i was busy, maybe we can talk later or smth idk<",
     ">dsl j’étais occupé, on peut parler plus tard ou jsp genre<",
     ">آسف كنت مشغول، ممكن نحكي بعدين او شي، ما أدري<"),
    (">✦ Rewrite<", ">✦ Réécrire<", ">✦ إعادة صياغة<"),
    (">Shorten<", ">Raccourcir<", ">اختصار<"),
    (">Expand<", ">Développer<", ">توسيع<"),
    ("> YOUR MESSAGE IN CONFIDENT<", "> TON MESSAGE EN MODE CONFIANT<", "> رسالتك بمزاج واثق<"),
    ('Long day. Call you at 9? <span class="emoji">📞</span>',
     'Grosse journée.<br>Je t’appelle à 21h ? <span class="emoji">📞</span>',
     'يوم طويل. أتصل بك الساعة 9؟ <span class="emoji">📞</span>'),
    ("> + Create your own mood<", "> + Crée ta propre humeur<", "> + أنشئ مزاجك الخاص<"),
    (">Your mood. Your words. Your Flittry.<", ">Ton humeur. Tes mots. Ton Flittry.<", ">مزاجك. كلماتك. Flittry الخاص بك.<"),
]

AR_HEAD = """
@font-face { font-family: Fredoka; font-weight: 600; src: url(../../../node_modules/@expo-google-fonts/baloo-bhaijaan-2/700Bold/BalooBhaijaan2_700Bold.ttf); unicode-range: U+0600-06FF, U+0750-077F, U+FB50-FDFF, U+FE70-FEFF; }
@font-face { font-family: Fredoka; font-weight: 700; src: url(../../../node_modules/@expo-google-fonts/baloo-bhaijaan-2/800ExtraBold/BalooBhaijaan2_800ExtraBold.ttf); unicode-range: U+0600-06FF, U+0750-077F, U+FB50-FDFF, U+FE70-FEFF; }
@font-face { font-family: Nunito; font-weight: 700; src: url(../../../node_modules/@expo-google-fonts/tajawal/700Bold/Tajawal_700Bold.ttf); unicode-range: U+0600-06FF, U+0750-077F, U+FB50-FDFF, U+FE70-FEFF; }
@font-face { font-family: Nunito; font-weight: 800; src: url(../../../node_modules/@expo-google-fonts/tajawal/800ExtraBold/Tajawal_800ExtraBold.ttf); unicode-range: U+0600-06FF, U+0750-077F, U+FB50-FDFF, U+FE70-FEFF; }
@font-face { font-family: Nunito; font-weight: 900; src: url(../../../node_modules/@expo-google-fonts/tajawal/900Black/Tajawal_900Black.ttf); unicode-range: U+0600-06FF, U+0750-077F, U+FB50-FDFF, U+FE70-FEFF; }
/* Arabic: bubbles point their tails the other way */
.in  { border-bottom-left-radius: 52px; border-bottom-right-radius: 14px; }
.out { border-bottom-right-radius: 52px; border-bottom-left-radius: 14px; }
.h { line-height: 1.12; font-size: 140px; }
</style>"""

AR_SCRIPT = """
<script>
// Arabic: frames run right to left across the panorama (frame 1 on the right)…
document.querySelectorAll('.f').forEach((f, i) => { f.style.left = (4 - i) * 1206 + 'px'; });
// …and each frame is mirrored, with its text and art flipped back so they read normally.
const hasText = el => [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
const ARABIC = /[\u0600-\u06FF]/;
// flip back in place: appended last, so it runs first, around the element's own center
const unflip = el => {
  el.style.transform = ((el.style.transform || '') + ' scaleX(-1)').trim();
  if (el.tagName !== 'IMG' && el.tagName !== 'svg') el.dir = ARABIC.test(el.textContent) ? 'rtl' : 'ltr';
};
document.querySelectorAll('.f').forEach(f => {
  f.style.scale = '-1 1';
  const walk = el => {
    for (const c of el.children) {
      if (c.tagName === 'IMG' || c.tagName === 'svg' || hasText(c)) { unflip(c); continue; }
      walk(c);
    }
  };
  walk(f);
});
// Arabic letters must join: no letter spacing anywhere.
document.querySelectorAll('.f *').forEach(el => { el.style.letterSpacing = '0'; });
</script>
</body>"""


def build(lang: str, col: int) -> str:
    html = EN
    for row in T:
        en, out = row[0], row[col]
        if en not in html:
            raise SystemExit(f"[{lang}] not found in en.html: {en!r}")
        html = html.replace(en, out)
    if lang == "ar":
        html = html.replace("</style>", AR_HEAD, 1)
        html = html.replace("</body>", AR_SCRIPT, 1)
    return html


for lang, col in (("fr", 1), ("ar", 2)):
    (SRC / f"{lang}.html").write_text(build(lang, col))
    print("built", lang)

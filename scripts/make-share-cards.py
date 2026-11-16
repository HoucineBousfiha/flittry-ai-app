"""The website's link preview cards (1200x630, EN/FR/AR) -> design/share/share-<lang>.png.
Drawn as HTML with the site's fonts and captured with headless Chrome (no window).
Run: python3 scripts/make-share-cards.py, then node --env-file=.env scripts/upload-images.mjs /flittry/share/
"""
import subprocess, os, html, tempfile
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
F = R + '/website/node_modules/@fontsource-variable'
M = R + '/design/Flittry Design System/assets/mascots'
OUT = R + '/design/share'
SCR = tempfile.mkdtemp()
CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

T = {
 'en': dict(dir='ltr', h1='The keyboard that replies in your mood.', sub='Paste a message, pick a mood, get three replies.', chips=['Rewrite', 'Translate', 'Shorten', 'Expand', 'Create your mood']),
 'fr': dict(dir='ltr', h1='Le clavier qui répond selon ton humeur.', sub='Colle un message, choisis une humeur, reçois trois réponses.', chips=['Réécrire', 'Traduire', 'Raccourcir', 'Développer', 'Crée ton humeur']),
 'ar': dict(dir='rtl', h1='لوحة المفاتيح التي ترد بمزاجك.', sub='الصق رسالة، اختر مزاجًا، واحصل على ثلاثة ردود جاهزة.', chips=['إعادة صياغة', 'ترجمة', 'اختصار', 'توسيع', 'أنشئ مزاجك']),
}
# Sassy in the center (brand rule), the others around it.
order = [('sweet', 92, 56), ('playful', 112, 20), ('sassy', 152, 0), ('chill', 112, 20), ('confident', 92, 56)]

for lang, t in T.items():
    rtl = t['dir'] == 'rtl'
    mascots = ''.join(f'<img class="m" src="file://{M}/{m}.png" style="width:{w}px;margin-top:{dy}px">' for m, w, dy in order)
    # The keyboard's own tool icons (design/keybaord-options-icons), the moods one for Create your mood.
    icons = ['rewrite', 'translate', 'shorten', 'expand', 'moods']
    chips = ''.join(f'<div class="feat"><img src="file://{R}/design/keybaord-options-icons/cut/{i}.png"><span>{html.escape(c)}</span></div>' for i, c in zip(icons, t['chips']))
    page = f'''<!doctype html><html lang="{lang}" dir="{t['dir']}"><head><meta charset="utf-8"><style>
@font-face {{ font-family: Fredoka; src: url(file://{F}/fredoka/files/fredoka-latin-wght-normal.woff2); font-weight: 300 700; }}
@font-face {{ font-family: Fredoka; src: url(file://{F}/fredoka/files/fredoka-latin-ext-wght-normal.woff2); font-weight: 300 700; unicode-range: U+0100-024F, U+2018-201F; }}
@font-face {{ font-family: Nunito; src: url(file://{F}/nunito/files/nunito-latin-wght-normal.woff2); font-weight: 200 1000; }}
@font-face {{ font-family: Nunito; src: url(file://{F}/nunito/files/nunito-latin-ext-wght-normal.woff2); font-weight: 200 1000; unicode-range: U+0100-024F; }}
@font-face {{ font-family: Baloo; src: url(file://{F}/baloo-bhaijaan-2/files/baloo-bhaijaan-2-arabic-wght-normal.woff2); font-weight: 400 800; }}
* {{ margin:0; padding:0; box-sizing:border-box; }}
html,body {{ width:1200px; height:630px; overflow:hidden; }}
body {{ position:relative; color:#fff; font-family: {"Baloo, Nunito" if rtl else "Nunito, Baloo"}, sans-serif;
  background: radial-gradient(900px 520px at {"15%" if rtl else "85%"} 20%, #8a5cff 0%, rgba(138,92,255,0) 60%),
              linear-gradient(135deg, #2a1b5e 0%, #4326b8 55%, #5b39e3 100%); }}
.glow {{ position:absolute; width:620px; height:620px; border-radius:50%; {"left" if rtl else "right"}:-120px; top:-40px;
  background: radial-gradient(circle, rgba(239,195,253,.35), rgba(239,195,253,0) 65%); }}
.left {{ position:absolute; top:58px; {"right" if rtl else "left"}:72px; width:600px; }}
.brand {{ display:flex; align-items:center; gap:16px; direction:ltr; {"justify-content:flex-end;" if rtl else ""} }}
.brand img.icon {{ width:64px; height:64px; border-radius:15px; box-shadow:0 8px 20px rgba(20,8,70,.35); }}
.brand img.word {{ height:54px; }}
h1 {{ margin-top:34px; font-family: {"Baloo" if rtl else "Fredoka"}, sans-serif; font-weight:{"800" if rtl else "600"};
  font-size:{"64px" if rtl else "62px"}; line-height:{"1.25" if rtl else "1.05"}; letter-spacing:{"0" if rtl else "-0.5px"}; }}
p.sub {{ margin-top:16px; font-size:26px; line-height:1.35; color:#e6dcff; font-weight:600; max-width:590px; }}
.chips {{ margin-top:22px; display:flex; gap:8px; }}
.feat {{ width:112px; display:flex; flex-direction:column; align-items:center; gap:6px; text-align:center; }}
.feat img {{ width:74px; height:74px; filter: drop-shadow(0 8px 12px rgba(20,8,70,.35)); }}
.feat span {{ font-size:{"17px" if rtl else "16px"}; font-weight:800; line-height:1.15; color:#fff; }}
.chip {{ font-size:19px; font-weight:800; padding:8px 16px; border-radius:999px; background:rgba(255,255,255,.14);
  border:1.5px solid rgba(255,255,255,.28); }}
.badge {{ display:block; margin-top:22px; height:54px; {"margin-right:0; margin-left:auto;" if rtl else ""} filter: drop-shadow(0 8px 16px rgba(20,8,70,.35)); }}
.langs {{ position:absolute; bottom:40px; {"right" if rtl else "left"}:72px; font-size:20px; font-weight:700; color:#cbb2f9; direction:ltr; unicode-bidi:isolate; }}
.url {{ position:absolute; bottom:40px; {"left" if rtl else "right"}:64px; font-size:20px; font-weight:800; color:#fff; opacity:.9; direction:ltr; }}
.moods {{ position:absolute; top:215px; {"left" if rtl else "right"}:40px; width:470px; display:flex; justify-content:center; align-items:flex-start; direction:ltr; }}
.moods .m {{ margin-left:-9px; margin-right:-9px; filter: drop-shadow(0 14px 18px rgba(20,8,70,.45)); }}
.moods .m:nth-child(3) {{ position:relative; z-index:2; }}
.moods .m:nth-child(2), .moods .m:nth-child(4) {{ position:relative; z-index:1; }}
</style></head><body><div class="glow"></div>
<div class="left">
  <div class="brand"><img class="icon" src="file://{R}/design/Flittry Logo Kit/ios/AppIcon-1024.png"><img class="word" src="file://{R}/design/Flittry Logo Kit/wordmark/flittry-wordmark-dark-mode@3x.png"></div>
  <h1>{html.escape(t['h1'])}</h1>
  <p class="sub">{html.escape(t['sub'])}</p>
  <div class="chips">{chips}</div>
  <img class="badge" src="file://{R}/design/share/appstore-badge-cut.png" alt="">
</div>
<div class="moods">{mascots}</div>
<div class="url">flittry.com</div>
</body></html>'''
    src = f'{SCR}/share-{lang}.html'
    open(src, 'w').write(page)
    out = f'{OUT}/share-{lang}.png'
    subprocess.run([CHROME, '--headless=new', '--disable-gpu', '--hide-scrollbars', '--allow-file-access-from-files',
                    '--force-device-scale-factor=1', '--window-size=1200,630', '--virtual-time-budget=3000',
                    f'--screenshot={out}', f'file://{src}'], check=True, capture_output=True)
    print('wrote', out)

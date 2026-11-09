#!/usr/bin/env python3
"""
Mascots for the keyboard's mood bar, bundled in the keyboard (it has no network without Full Access).
Source: the screen 1 hero set (design/onboarding/screen-1-mascots/cut, see scripts/cut-mascots.py).
Each ball is centered on a square canvas and fills BALL of it, so the keyboard draws every mascot
the same size; Playful's sparkles and Chill's zzz stick out around it. A gray copy of each is made
for the unselected state. Output: assets/keyboard/mascots/<mood>@2x.png, @3x, and <mood>-gray@…
(outside targets/keyboard, whose every file would go into the keyboard: the config's `images`
turn them into the keyboard's asset catalog at prebuild).

    python3 scripts/make-keyboard-mascots.py
"""
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'design/onboarding/screen-1-mascots/cut'
OUT = ROOT / 'assets/keyboard/mascots'
BALL = 0.7
# Ball box inside each source file (x, y, w, h), as in src/components/onboarding/Mascot.tsx (HERO_FILES).
BALLS = {
    'sweet': (9, 9, 448, 444),
    'playful': (9, 42, 400, 403),
    'sassy': (9, 9, 441, 438),
    'chill': (9, 84, 412, 402),
    'confident': (9, 9, 445, 441),
}
# Points the mascot is drawn at in the keyboard (bar size 46 pt, grows 1.2x when selected).
POINTS = 56 / BALL

OUT.mkdir(parents=True, exist_ok=True)
for mood, (x, y, w, h) in BALLS.items():
    src = Image.open(SRC / f'{mood}.png').convert('RGBA')
    side = round(max(w, h) / BALL)
    canvas = Image.new('RGBA', (side, side), (0, 0, 0, 0))
    canvas.paste(src, (round(side / 2 - (x + w / 2)), round(side / 2 - (y + h / 2))), src)
    gray = canvas.convert('LA').convert('RGBA')
    for scale in (2, 3):
        px = round(POINTS * scale)
        canvas.resize((px, px), Image.LANCZOS).save(OUT / f'{mood}@{scale}x.png', optimize=True)
        gray.resize((px, px), Image.LANCZOS).save(OUT / f'{mood}-gray@{scale}x.png', optimize=True)
    print(mood, side, '->', round(POINTS * 3), 'px')

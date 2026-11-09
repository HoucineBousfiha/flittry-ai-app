#!/usr/bin/env python3
"""
Mascots for the keyboard's mood bar, bundled in the keyboard (it has no network without Full Access).
Source: the screen 1 hero set (design/onboarding/screen-1-mascots/cut, see scripts/cut-mascots.py).
Each ball is centered on a square canvas and fills BALL of it, so the keyboard draws every mascot
the same size; Playful's sparkles and Chill's zzz stick out around it. A gray copy of each is made
for the unselected state. Output: an asset catalog in the keyboard target,
targets/keyboard/Mascots.xcassets (`mascot-<mood>` and `mascot-<mood>-gray`, @2x and @3x).

    python3 scripts/make-keyboard-mascots.py
"""
from pathlib import Path

from PIL import Image
import json
import shutil

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'design/onboarding/screen-1-mascots/cut'
OUT = ROOT / 'targets/keyboard/Mascots.xcassets'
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

shutil.rmtree(OUT, ignore_errors=True)
OUT.mkdir(parents=True)
(OUT / 'Contents.json').write_text(json.dumps({'info': {'author': 'xcode', 'version': 1}}, indent=2))


def imageset(name, image):
    folder = OUT / f'{name}.imageset'
    folder.mkdir()
    entries = [{'idiom': 'universal', 'scale': '1x'}]
    for scale in (2, 3):
        px = round(POINTS * scale)
        file = f'{name}@{scale}x.png'
        image.resize((px, px), Image.LANCZOS).save(folder / file, optimize=True)
        entries.append({'idiom': 'universal', 'scale': f'{scale}x', 'filename': file})
    (folder / 'Contents.json').write_text(json.dumps({'images': entries, 'info': {'author': 'xcode', 'version': 1}}, indent=2))


for mood, (x, y, w, h) in BALLS.items():
    src = Image.open(SRC / f'{mood}.png').convert('RGBA')
    side = round(max(w, h) / BALL)
    canvas = Image.new('RGBA', (side, side), (0, 0, 0, 0))
    canvas.paste(src, (round(side / 2 - (x + w / 2)), round(side / 2 - (y + h / 2))), src)
    gray = canvas.convert('LA').convert('RGBA')
    imageset(f'mascot-{mood}', canvas)
    imageset(f'mascot-{mood}-gray', gray)
    print(mood, side, '->', round(POINTS * 3), 'px')

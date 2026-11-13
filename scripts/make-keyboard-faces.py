#!/usr/bin/env python3
"""
The 96 custom-mood faces, bundled in the keyboard (it has no network without Full Access, and the
AGENTS rules keep the keyboard's mascots in the keyboard). Source: design/mascots/perso-mascots/cut
(512 px, see scripts/cut-perso-mascots.py), the same files the app loads from ImageKit.

Each face keeps its full canvas (a few crowns and hats reach the edge). Its ball is 300 px of the
512 (src/components MoodFace: BALL_FILL = 512 / 300), so the keyboard draws a face 512/300 * 0.7
times the size of a Flittry mascot's box to give both balls the same size (MoodArt.swift).

Output: targets/keyboard/Faces.xcassets, `face-<id>` (@2x and @3x).

    python3 scripts/make-keyboard-faces.py
"""
from pathlib import Path

from PIL import Image
import json
import shutil

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'design/mascots/perso-mascots/cut'
OUT = ROOT / 'targets/keyboard/Faces.xcassets'
# A Flittry mascot's ball is drawn 56 pt at most in the keyboard (scripts/make-keyboard-mascots.py);
# a face's ball is 300/512 of its canvas.
POINTS = 56 * 512 / 300

shutil.rmtree(OUT, ignore_errors=True)
OUT.mkdir(parents=True)
(OUT / 'Contents.json').write_text(json.dumps({'info': {'author': 'xcode', 'version': 1}}, indent=2))

count = 0
for path in sorted(SRC.glob('*.png')):
    face = Image.open(path).convert('RGBA')
    folder = OUT / f'face-{path.stem}.imageset'
    folder.mkdir()
    entries = [{'idiom': 'universal', 'scale': '1x'}]
    for scale in (2, 3):
        px = round(POINTS * scale)
        file = f'face-{path.stem}@{scale}x.png'
        face.resize((px, px), Image.LANCZOS).save(folder / file, optimize=True)
        entries.append({'idiom': 'universal', 'scale': f'{scale}x', 'filename': file})
    (folder / 'Contents.json').write_text(json.dumps({'images': entries, 'info': {'author': 'xcode', 'version': 1}}, indent=2))
    count += 1

print(count, 'faces ->', OUT.relative_to(ROOT), f'({round(POINTS * 3)} px @3x)')

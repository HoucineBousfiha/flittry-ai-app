#!/usr/bin/env python3
"""
The 3D icons of the keyboard's options grid (Rewrite, Translate, Moods, Shorten, Expand, Settings),
bundled in the keyboard: it can't count on the network, so they ship with it (AGENTS.md → images).
Source: design/keybaord-options-icons/icons.png, a 3 x 2 sheet in the grid's order.

Each icon is cut from its cell, the faint specks left by the background removal are cleared (only
pixels near a solid part of an icon are kept), then it's centered on a square canvas.
Output: targets/keyboard/Options.xcassets (`option-<name>`, @2x and @3x) for the keyboard, and a
512 px copy of each in design/keybaord-options-icons/cut/ for the app, which loads them from
ImageKit (`node --env-file=.env scripts/upload-images.mjs /flittry/tools`).

    python3 scripts/make-keyboard-option-icons.py
"""
from collections import deque
from pathlib import Path
import json
import shutil

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'design/keybaord-options-icons/icons.png'
OUT = ROOT / 'targets/keyboard/Options.xcassets'
CUT = ROOT / 'design/keybaord-options-icons/cut'
APP_PX = 512
# The sheet's order, row by row (same as `KeyboardOption` in OptionsPanel.swift).
NAMES = [['rewrite', 'translate', 'moods'], ['shorten', 'expand', 'settings']]
# Points the icon is drawn at, at most (OptionTile); the TextToolPanel header draws it smaller.
POINTS = 52
SOLID = 40     # alpha above this is part of an icon
KEEP_NEAR = 4  # px: soft edges kept around solid parts; anything farther is a speck
PAD = 0.04     # empty margin around each icon, as a share of its side


def components(mask):
    """Connected solid parts: list of (pixel count, x0, y0, x1, y1)."""
    h, w = mask.shape
    seen = np.zeros_like(mask, dtype=bool)
    found = []
    for y in range(h):
        for x in np.nonzero(mask[y] & ~seen[y])[0]:
            if seen[y, x]:
                continue
            queue = deque([(y, x)])
            seen[y, x] = True
            count, x0, y0, x1, y1 = 0, x, y, x, y
            while queue:
                cy, cx = queue.popleft()
                count += 1
                x0, x1, y0, y1 = min(x0, cx), max(x1, cx), min(y0, cy), max(y1, cy)
                for ny, nx in ((cy + 1, cx), (cy - 1, cx), (cy, cx + 1), (cy, cx - 1)):
                    if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = True
                        queue.append((ny, nx))
            found.append((count, x0, y0, x1, y1))
    return found


def main():
    sheet = Image.open(SRC).convert('RGBA')
    pixels = np.array(sheet)
    alpha = pixels[..., 3]
    solid = alpha > SOLID
    # Clear the specks: keep only what lies within KEEP_NEAR px of a solid part.
    near = np.array(Image.fromarray((solid * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(KEEP_NEAR * 2 + 1))) > 0
    pixels[..., 3] = np.where(near, alpha, 0)
    clean = Image.fromarray(pixels)

    height, width = solid.shape
    rows, cols = len(NAMES), len(NAMES[0])
    parts = [c for c in components(solid) if c[0] >= 200]

    shutil.rmtree(OUT, ignore_errors=True)
    OUT.mkdir(parents=True)
    CUT.mkdir(parents=True, exist_ok=True)
    (OUT / 'Contents.json').write_text(json.dumps({'info': {'author': 'xcode', 'version': 1}}, indent=2))

    for r in range(rows):
        for c in range(cols):
            name = NAMES[r][c]
            # The parts whose center falls in this cell (an icon and its sparks, arrows, hearts).
            mine = [p for p in parts if int((p[1] + p[3]) / 2 * cols / width) == c and int((p[2] + p[4]) / 2 * rows / height) == r]
            x0 = min(p[1] for p in mine) - KEEP_NEAR
            y0 = min(p[2] for p in mine) - KEEP_NEAR
            x1 = max(p[3] for p in mine) + KEEP_NEAR + 1
            y1 = max(p[4] for p in mine) + KEEP_NEAR + 1
            icon = clean.crop((x0, y0, x1, y1))
            side = int(max(icon.size) * (1 + PAD * 2))
            canvas = Image.new('RGBA', (side, side), (0, 0, 0, 0))
            canvas.paste(icon, ((side - icon.width) // 2, (side - icon.height) // 2))

            canvas.resize((APP_PX, APP_PX), Image.LANCZOS).save(CUT / f'{name}.png', optimize=True)
            folder = OUT / f'option-{name}.imageset'
            folder.mkdir()
            images = [{'idiom': 'universal', 'scale': '1x'}]
            for scale in (2, 3):
                size = POINTS * scale
                file = f'option-{name}@{scale}x.png'
                canvas.resize((size, size), Image.LANCZOS).save(folder / file, optimize=True)
                images.append({'idiom': 'universal', 'scale': f'{scale}x', 'filename': file})
            (folder / 'Contents.json').write_text(json.dumps({'images': images, 'info': {'author': 'xcode', 'version': 1}}, indent=2))
            print(f'{name}: {len(mine)} parts, {icon.width}x{icon.height} → {POINTS}pt')


if __name__ == '__main__':
    main()

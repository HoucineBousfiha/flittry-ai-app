"""Splits each mascot's card background sheet (design/cards-masctos/<mood>-bg-imgs.png, 2x2) into
the four card styles, trimming the tile edges.

Out: design/cards-masctos/cut/<mood>-<style>.jpg  (soft, cosmic, sticker, bubbles)
Run: python3 scripts/cut-card-bgs.py
"""
import os

from PIL import Image

MOODS = ['sweet', 'playful', 'sassy', 'chill', 'confident']
STYLES = [('soft', 0, 0), ('cosmic', 1, 0), ('sticker', 0, 1), ('bubbles', 1, 1)]
INSET = 16  # some sheets have rounded white tile corners

os.makedirs('design/cards-masctos/cut', exist_ok=True)
for mood in MOODS:
    sheet = Image.open(f'design/cards-masctos/{mood}-bg-imgs.png').convert('RGB')
    w, h = sheet.size[0] // 2, sheet.size[1] // 2
    for style, cx, cy in STYLES:
        tile = sheet.crop((cx * w + INSET, cy * h + INSET, (cx + 1) * w - INSET, (cy + 1) * h - INSET))
        tile.save(f'design/cards-masctos/cut/{mood}-{style}.jpg', quality=90)
        print(mood, style, tile.size)

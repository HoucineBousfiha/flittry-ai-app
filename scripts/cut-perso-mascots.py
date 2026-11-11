"""Cuts the 96 personalized-mood mascots out of design/mascots/perso-mascots/perso1-4.png.

Each sheet is 6 x 4 mascots on a transparent background, many with accessories (crowns, hearts,
stars, a hat, a pillow…) floating next to the ball. For every sheet:
  1. pieces = connected areas of clearly visible pixels (alpha >= 48);
  2. the 24 biggest are the balls; each ball's center and radius come from the largest circle
     inside it (so an attached hat or pillow doesn't pull the center off);
  3. every other piece goes to the ball whose edge is nearest (accessories stay with their mascot);
  4. only those pieces are kept, plus a 3 px soft edge: the faint haze and specks around them
     (sheet 4 has a lot) are dropped;
  5. each mascot is drawn on a 512 x 512 canvas, ball centered and the same size for all
     (300 px across), smaller only if an accessory would not fit.

Run with numpy + scipy + Pillow:  python scripts/cut-perso-mascots.py
Writes design/mascots/perso-mascots/cut/p<sheet>-<nn>.png (nn = 01..24, left to right, top to bottom).
"""
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

SRC = 'design/mascots/perso-mascots/perso{}.png'
OUT = 'design/mascots/perso-mascots/cut/p{}-{:02d}.png'
SIZE, BALL, MARGIN = 512, 150, 6  # canvas, ball radius on it, room kept at the edges

for sheet in range(1, 5):
    img = Image.open(SRC.format(sheet)).convert('RGBA')
    rgba = np.array(img)
    alpha = rgba[:, :, 3].astype(np.int32)
    solid = alpha >= 48
    labels, count = ndi.label(solid, structure=np.ones((3, 3)))
    ids = np.arange(1, count + 1)
    areas = ndi.sum(solid, labels, ids)
    order = np.argsort(-areas)
    ball_ids = [int(ids[k]) for k in order[:24]]

    # Ball center + radius: the deepest point of the ball (largest inscribed circle).
    balls = []
    for bid in ball_ids:
        sl = ndi.find_objects((labels == bid).astype(int))[0]
        piece = labels[sl] == bid
        dist = ndi.distance_transform_edt(piece)
        y, x = np.unravel_index(np.argmax(dist), dist.shape)
        balls.append({'id': bid, 'cx': x + sl[1].start, 'cy': y + sl[0].start, 'r': float(dist.max()), 'parts': [bid]})

    # Every other piece joins the ball whose edge is nearest to any of its pixels.
    for k in ids:
        if int(k) in ball_ids:
            continue
        ys, xs = np.nonzero(labels == k)
        gaps = [np.min(np.hypot(xs - b['cx'], ys - b['cy'])) - b['r'] for b in balls]
        best = int(np.argmin(gaps))
        if gaps[best] < 1.2 * balls[best]['r']:  # far-away stray specks are dropped
            balls[best]['parts'].append(int(k))

    # Reading order: rows top to bottom, then left to right.
    balls.sort(key=lambda b: (round(b['cy'] / (img.height / 4)), b['cx']))

    for n, b in enumerate(balls, start=1):
        keep = np.isin(labels, b['parts'])
        keep = ndi.binary_dilation(keep, iterations=3)  # the soft anti-aliased edge
        ys, xs = np.nonzero(keep)
        ext = max(np.max(np.abs(xs - b['cx'])), np.max(np.abs(ys - b['cy']))) + 2
        scale = min(BALL / b['r'], (SIZE / 2 - MARGIN) / ext)
        # Crop a square around the ball center, cut to this mascot's pixels only.
        half = int(np.ceil(ext))
        x0, y0 = int(b['cx']) - half, int(b['cy']) - half
        crop = np.zeros((2 * half, 2 * half, 4), np.uint8)
        sx0, sy0 = max(0, x0), max(0, y0)
        sx1, sy1 = min(img.width, x0 + 2 * half), min(img.height, y0 + 2 * half)
        part = rgba[sy0:sy1, sx0:sx1].copy()
        part[:, :, 3] = np.where(keep[sy0:sy1, sx0:sx1], part[:, :, 3], 0)
        crop[sy0 - y0:sy1 - y0, sx0 - x0:sx1 - x0] = part
        tile = Image.fromarray(crop)
        side = max(1, int(round(2 * half * scale)))
        tile = tile.resize((side, side), Image.LANCZOS)
        canvas = Image.new('RGBA', (SIZE, SIZE), (0, 0, 0, 0))
        canvas.alpha_composite(tile, (SIZE // 2 - side // 2, SIZE // 2 - side // 2))
        canvas.save(OUT.format(sheet, n), optimize=True)
    print(f'sheet {sheet}: {len(balls)} mascots, ball radius {min(b["r"] for b in balls):.0f}-{max(b["r"] for b in balls):.0f}px, pieces {sum(len(b["parts"]) for b in balls)}')

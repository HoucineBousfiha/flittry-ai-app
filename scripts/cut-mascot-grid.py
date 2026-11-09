# Cuts a 3x2 mascot expression sheet into 6 transparent PNGs, drops stray specks, and keeps
# each decoration (hearts, sparkles, zzz) with its nearest ball. Sheets with a solid black
# background are keyed out from the image edges, so black eyes and mouths stay intact.
# Usage: python3 scripts/cut-mascot-grid.py <sheet.png> <mood> <out-dir>   (prints crop + ball boxes as JSON)
import json
import sys
from collections import deque

import numpy as np
from PIL import Image, ImageFilter

src, mood, out = sys.argv[1:4]
A = np.array(Image.open(src).convert('RGBA'))
H, W = A.shape[:2]


def flood(start_mask, seeds):
    seen = np.zeros((H, W), bool)
    q = deque(s for s in seeds if start_mask[s])
    for s in q:
        seen[s] = True
    while q:
        y, x = q.popleft()
        for ny, nx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
            if 0 <= ny < H and 0 <= nx < W and start_mask[ny, nx] and not seen[ny, nx]:
                seen[ny, nx] = True
                q.append((ny, nx))
    return seen


if A[..., 3].min() == 255:  # opaque sheet: key out the black background from the edges
    dark = A[..., :3].astype(int).sum(2) < 60
    edge = [(y, x) for x in range(W) for y in (0, H - 1)] + [(y, x) for y in range(H) for x in (0, W - 1)]
    keep = ~flood(dark, edge)
    soft = Image.fromarray((keep * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(0.8))
    A[..., 3] = np.array(soft)

mask = A[..., 3] > 120
lab = np.zeros((H, W), np.int32)
comps = []
n = 0
for y in range(H):
    for x in np.nonzero(mask[y] & (lab[y] == 0))[0]:
        if lab[y, x]:
            continue
        n += 1
        q = deque([(y, x)])
        lab[y, x] = n
        cnt, x0, x1, y0, y1 = 0, x, x, y, y
        while q:
            cy, cx = q.popleft()
            cnt += 1
            x0, x1, y0, y1 = min(x0, cx), max(x1, cx), min(y0, cy), max(y1, cy)
            for ny, nx in ((cy + 1, cx), (cy - 1, cx), (cy, cx + 1), (cy, cx - 1)):
                if 0 <= ny < H and 0 <= nx < W and mask[ny, nx] and not lab[ny, nx]:
                    lab[ny, nx] = n
                    q.append((ny, nx))
        comps.append({'id': n, 'area': cnt, 'box': (int(x0), int(y0), int(x1), int(y1))})

balls = [c for c in comps if c['area'] > 40000]
assert len(balls) == 6, f'{mood}: expected 6 balls, found {len(balls)}'
small = [c for c in comps if 400 < c['area'] <= 40000]
top = sorted(balls, key=lambda c: c['box'][1])
rows = sorted(top[:3], key=lambda c: c['box'][0]) + sorted(top[3:], key=lambda c: c['box'][0])


def dist(ball, s):
    sx0, sy0, sx1, sy1 = s['box']
    cx, cy = (sx0 + sx1) / 2, (sy0 + sy1) / 2
    x0, y0, x1, y1 = ball['box']
    return (max(x0 - cx, 0, cx - x1) ** 2 + max(y0 - cy, 0, cy - y1) ** 2) ** 0.5


meta = []
for i, b in enumerate(rows, 1):
    ids = [b['id']] + [s['id'] for s in small if min(rows, key=lambda r: dist(r, s)) is b and dist(b, s) < 170]
    grow = Image.fromarray((np.isin(lab, ids) * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(7))
    m = np.array(grow) > 0
    ys, xs = np.nonzero(m)
    x0, y0 = max(xs.min() - 6, 0), max(ys.min() - 6, 0)
    x1, y1 = min(xs.max() + 6, W - 1), min(ys.max() + 6, H - 1)
    crop = A[y0 : y1 + 1, x0 : x1 + 1].copy()
    crop[..., 3] = np.where(m[y0 : y1 + 1, x0 : x1 + 1], crop[..., 3], 0)
    Image.fromarray(crop).save(f'{out}/{mood}-{i}.png')
    bx0, by0, bx1, by1 = b['box']
    meta.append({'W': int(x1 - x0 + 1), 'H': int(y1 - y0 + 1), 'ball': {'x': int(bx0 - x0), 'y': int(by0 - y0), 'w': int(bx1 - bx0 + 1), 'h': int(by1 - by0 + 1)}})
print(json.dumps(meta))

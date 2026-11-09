# Cuts "peeking" mascots (body + paws, with their decorations) out of a sheet, drops stray
# specks, and also saves each mascot's main decoration (heart bubble, bolt, zzz...) alone,
# for use as an emoji-style icon. Regions: "full" = the whole sheet holds one mascot,
# "grid2x2" = four mascots in quadrants (TL, TR, BL, BR).
# Usage: python3 scripts/cut-peek-mascots.py <sheet> <full|grid2x2> <mood[,mood,...]> <out-dir>
import json
import sys
from collections import deque

import numpy as np
from PIL import Image, ImageFilter

src, layout, moods, out = sys.argv[1], sys.argv[2], sys.argv[3].split(','), sys.argv[4]
A = np.array(Image.open(src).convert('RGBA'))
H, W = A.shape[:2]
regions = [(0, 0, W, H)] if layout == 'full' else [(0, 0, W // 2, H // 2), (W // 2, 0, W, H // 2), (0, H // 2, W // 2, H), (W // 2, H // 2, W, H)]
assert len(regions) == len(moods)


def components(mask):
    h, w = mask.shape
    lab = np.zeros((h, w), np.int32)
    comps = []
    n = 0
    for y in range(h):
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
                    if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not lab[ny, nx]:
                        lab[ny, nx] = n
                        q.append((ny, nx))
            comps.append({'id': n, 'area': cnt, 'box': (int(x0), int(y0), int(x1), int(y1))})
    return lab, comps


def save(region, lab, ids, path, pad=6):
    grow = Image.fromarray((np.isin(lab, ids) * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5))
    m = np.array(grow) > 0
    ys, xs = np.nonzero(m)
    h, w = m.shape
    x0, y0 = max(xs.min() - pad, 0), max(ys.min() - pad, 0)
    x1, y1 = min(xs.max() + pad, w - 1), min(ys.max() + pad, h - 1)
    crop = region[y0 : y1 + 1, x0 : x1 + 1].copy()
    crop[..., 3] = np.where(m[y0 : y1 + 1, x0 : x1 + 1], crop[..., 3], 0)
    Image.fromarray(crop).save(path)
    return int(x0), int(y0), int(x1 - x0 + 1), int(y1 - y0 + 1)


meta = {}
for (rx0, ry0, rx1, ry1), mood in zip(regions, moods):
    R = A[ry0:ry1, rx0:rx1]
    lab, comps = components(R[..., 3] > 140)
    body = max(comps, key=lambda c: c['area'])
    decor = [c for c in comps if c is not body and c['area'] > 1200]
    x0, y0, w, h = save(R, lab, [body['id']] + [c['id'] for c in decor], f'{out}/{mood}.png')
    bx0, by0, bx1, by1 = body['box']
    main = max(decor, key=lambda c: c['area'])
    save(R, lab, [main['id']], f'{out}/{mood}-emoji.png', pad=4)
    meta[mood] = {'W': w, 'H': h, 'body': {'x': bx0 - x0, 'y': by0 - y0, 'w': bx1 - bx0 + 1, 'h': by1 - by0 + 1}}
print(json.dumps(meta))

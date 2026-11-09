# Cuts the five mascots out of a transparent sheet, drops stray specks, and keeps each
# decoration (sparkles, zzz) with its nearest ball. Prints each crop size + ball box.
# Usage: python3 scripts/cut-mascots.py <sheet.png> <out-dir>
import sys, json
from collections import deque
import numpy as np
from PIL import Image, ImageFilter

src, out = sys.argv[1], sys.argv[2]
im = Image.open(src).convert('RGBA')
A = np.array(im)
alpha = A[..., 3]
mask = alpha > 60
H, W = mask.shape
lab = np.zeros((H, W), np.int32)
comps = []
n = 0
for y in range(H):
    row = mask[y]
    for x in np.nonzero(row & (lab[y] == 0))[0]:
        if lab[y, x]: continue
        n += 1; q = deque([(y, x)]); lab[y, x] = n; cnt = 0
        x0 = x1 = x; y0 = y1 = y
        while q:
            cy, cx = q.popleft(); cnt += 1
            if cx < x0: x0 = cx
            if cx > x1: x1 = cx
            if cy < y0: y0 = cy
            if cy > y1: y1 = cy
            for ny, nx in ((cy+1,cx),(cy-1,cx),(cy,cx+1),(cy,cx-1)):
                if 0 <= ny < H and 0 <= nx < W and mask[ny, nx] and not lab[ny, nx]:
                    lab[ny, nx] = n; q.append((ny, nx))
        comps.append(dict(id=n, area=cnt, box=(x0, y0, x1, y1)))
balls = [c for c in comps if c['area'] > 40000]
small = [c for c in comps if 600 < c['area'] <= 40000]
print('components', len(comps), 'balls', len(balls), 'decor candidates', [(c['area'], c['box']) for c in small])

def mean_color(c):
    m = lab == c['id']; return A[..., :3][m].mean(0)
def mood_of(rgb):
    r, g, b = rgb
    if g > r and g > b: return 'playful'
    if r > 200 and b > 120 and g < 160: return 'sweet'
    if r > 200: return 'sassy'
    if b > 200 and g > 150: return 'chill'
    return 'confident'

meta = {}
for b in balls:
    mood = mood_of(mean_color(b))
    bx0, by0, bx1, by1 = b['box']
    ids = [b['id']]
    for s in small:
        # each decoration belongs to its nearest ball only (center distance), within 160 px of its edge
        sx0, sy0, sx1, sy1 = s['box']; scx, scy = (sx0 + sx1) / 2, (sy0 + sy1) / 2
        def dist(bb):
            x0_, y0_, x1_, y1_ = bb['box']
            dx = max(x0_ - scx, 0, scx - x1_); dy = max(y0_ - scy, 0, scy - y1_)
            return (dx * dx + dy * dy) ** 0.5
        owner = min(balls, key=dist)
        if owner is b and dist(b) < 160:
            ids.append(s['id'])
    keep = np.isin(lab, ids)
    # grow 3 px so soft anti-aliased edges survive, then mask the original alpha
    grow = Image.fromarray((keep * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(7))
    m = np.array(grow) > 0
    ys, xs = np.nonzero(m)
    pad = 6
    x0, y0 = max(xs.min() - pad, 0), max(ys.min() - pad, 0)
    x1, y1 = min(xs.max() + pad, W - 1), min(ys.max() + pad, H - 1)
    crop = A[y0:y1+1, x0:x1+1].copy()
    crop[..., 3] = np.where(m[y0:y1+1, x0:x1+1], crop[..., 3], 0)
    Image.fromarray(crop).save(f'{out}/{mood}.png')
    meta[mood] = dict(W=int(x1 - x0 + 1), H=int(y1 - y0 + 1),
                      ball=dict(x=int(bx0 - x0), y=int(by0 - y0), w=int(bx1 - bx0 + 1), h=int(by1 - by0 + 1)),
                      decor=len(ids) - 1)
print(json.dumps(meta, indent=1))

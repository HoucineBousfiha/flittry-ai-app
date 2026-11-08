# Cuts named decorations ("marks") out of a transparent sheet: each region keeps its main
# shape plus the pieces close to it, and drops stray specks.
# Usage: python3 scripts/cut-marks.py <sheet.png> <out-dir> name=x0,y0,x1,y1 [name=...]
import sys
from collections import deque

import numpy as np
from PIL import Image, ImageFilter

src, out, *regions = sys.argv[1:]
A = np.array(Image.open(src).convert('RGBA'))

for spec in regions:
    name, box = spec.split('=')
    x0, y0, x1, y1 = map(int, box.split(','))
    R = A[y0:y1, x0:x1].copy()
    mask = R[..., 3] > 140
    h, w = mask.shape
    lab = np.zeros((h, w), np.int32)
    areas = {}
    n = 0
    for y in range(h):
        for x in np.nonzero(mask[y] & (lab[y] == 0))[0]:
            if lab[y, x]:
                continue
            n += 1
            q = deque([(y, x)])
            lab[y, x] = n
            cnt = 0
            while q:
                cy, cx = q.popleft()
                cnt += 1
                for ny, nx in ((cy + 1, cx), (cy - 1, cx), (cy, cx + 1), (cy, cx - 1)):
                    if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not lab[ny, nx]:
                        lab[ny, nx] = n
                        q.append((ny, nx))
            areas[n] = cnt
    biggest = max(areas.values())
    keep = [i for i, a in areas.items() if a > biggest * 0.03 and a > 250]
    m = np.array(Image.fromarray((np.isin(lab, keep) * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5))) > 0
    ys, xs = np.nonzero(m)
    cx0, cy0, cx1, cy1 = max(xs.min() - 4, 0), max(ys.min() - 4, 0), min(xs.max() + 4, w - 1), min(ys.max() + 4, h - 1)
    crop = R[cy0 : cy1 + 1, cx0 : cx1 + 1]
    crop[..., 3] = np.where(m[cy0 : cy1 + 1, cx0 : cx1 + 1], crop[..., 3], 0)
    Image.fromarray(crop).save(f'{out}/{name}.png')
    print(name, crop.shape[1], crop.shape[0])

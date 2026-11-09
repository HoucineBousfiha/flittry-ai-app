# Cleans a transparent hero image: keeps the real shapes (solid pieces above a minimum size),
# drops stray specks, and trims the margins.
# Usage: python3 scripts/clean-hero.py <in.png> <out.png> [min_area]
import sys
from collections import deque

import numpy as np
from PIL import Image, ImageFilter

src, out = sys.argv[1:3]
min_area = int(sys.argv[3]) if len(sys.argv) > 3 else 1500
A = np.array(Image.open(src).convert('RGBA'))
solid = A[..., 3] > 170
h, w = solid.shape
lab = np.zeros((h, w), np.int32)
kept = []
n = 0
for y in range(h):
    for x in np.nonzero(solid[y] & (lab[y] == 0))[0]:
        if lab[y, x]:
            continue
        n += 1
        lab[y, x] = n
        q = deque([(y, x)])
        count = 0
        while q:
            cy, cx = q.popleft()
            count += 1
            for ny, nx in ((cy + 1, cx), (cy - 1, cx), (cy, cx + 1), (cy, cx - 1)):
                if 0 <= ny < h and 0 <= nx < w and solid[ny, nx] and not lab[ny, nx]:
                    lab[ny, nx] = n
                    q.append((ny, nx))
        if count >= min_area:
            kept.append(n)
keep = np.isin(lab, kept)
# Grow a little so the shapes keep their soft edges.
mask = np.array(Image.fromarray((keep * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(7))) > 0
A[..., 3] = np.where(mask, A[..., 3], 0)
ys, xs = np.nonzero(A[..., 3] > 8)
y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
Image.fromarray(A[y0:y1, x0:x1]).save(out)
print(out, x1 - x0, y1 - y0, 'kept', len(kept), 'of', n)

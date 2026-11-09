"""Makes the 3D check badge: the glossy circle of a number mark, with its digit replaced by a
crisp white check.

Out: design/mascots/marks/cut/check-badge.png. Run: python3 scripts/make-check-mark.py
"""
from collections import deque

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

CUT = 'design/mascots/marks/cut'


def biggest(mask):
    h, w = mask.shape
    seen = np.zeros((h, w), bool)
    best = []
    for y in range(h):
        for x in np.nonzero(mask[y] & ~seen[y])[0]:
            if seen[y, x]:
                continue
            seen[y, x] = True
            q, comp = deque([(y, x)]), []
            while q:
                cy, cx = q.popleft()
                comp.append((cy, cx))
                for ny, nx in ((cy + 1, cx), (cy - 1, cx), (cy, cx + 1), (cy, cx - 1)):
                    if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = True
                        q.append((ny, nx))
            if len(comp) > len(best):
                best = comp
    out = np.zeros((h, w), bool)
    for y, x in best:
        out[y, x] = True
    return out


def white(a):
    rgb = a[..., :3].astype(int)
    return (rgb.min(axis=2) > 205) & (rgb.max(axis=2) - rgb.min(axis=2) < 45) & (a[..., 3] > 200)


# Circle without its digit: the digit's pixels are filled from a heavy blur of the circle around it.
circle = Image.open(f'{CUT}/num-1.png').convert('RGBA')
A = np.array(circle)
digit = biggest(white(A))
wide = np.array(Image.fromarray((digit * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(11))) > 0
fill = A[..., :3].astype(float).copy()
known = (~wide).astype(float)
for _ in range(120):
    blur = np.dstack([np.array(Image.fromarray(fill[..., c].astype(np.uint8)).filter(ImageFilter.BoxBlur(3))) for c in range(3)]).astype(float)
    fill[wide] = blur[wide]
A[..., :3] = np.where(wide[..., None], fill, A[..., :3]).astype(np.uint8)
base = Image.fromarray(A)

plain = base.copy()

# A crisp rounded check, drawn large and scaled down so its edges are smooth.
K = 6
W, H = base.width * K, base.height * K
points = [(0.335 * W, 0.53 * H), (0.455 * W, 0.665 * H), (0.675 * W, 0.355 * H)]
stroke = int(0.098 * W)
layer = Image.new('L', (W, H), 0)
d = ImageDraw.Draw(layer)
d.line(points, fill=255, width=stroke, joint='curve')
for px, py in points:
    d.ellipse((px - stroke / 2, py - stroke / 2, px + stroke / 2, py + stroke / 2), fill=255)
alpha = layer.resize(base.size, Image.LANCZOS)
shadow = Image.new('RGBA', base.size, (40, 15, 130, 0))
shadow.putalpha(alpha.point(lambda v: v * 110 // 255))
shadow = shadow.transform(base.size, Image.AFFINE, (1, 0, 0, 0, 1, -4)).filter(ImageFilter.GaussianBlur(3))
base.alpha_composite(shadow)
white_layer = Image.new('RGBA', base.size, (255, 255, 255, 0))
white_layer.putalpha(alpha)
base.alpha_composite(white_layer)
base.save(f'{CUT}/check-badge.png')
print(base.size)

# The gray "!" badge: same circle without color, with a drawn exclamation mark.
G = np.array(plain).astype(float)
lum = G[..., :3].mean(axis=2)
value = np.clip(lum * 0.72 + 92, 0, 255)
G[..., 0] = np.clip(value - 5, 0, 255)
G[..., 1] = np.clip(value - 5, 0, 255)
G[..., 2] = np.clip(value + 7, 0, 255)
gray = Image.fromarray(G.astype(np.uint8), 'RGBA')
layer = Image.new('L', (W, H), 0)
d = ImageDraw.Draw(layer)
stroke = int(0.098 * W)
top, bottom = (W / 2, 0.29 * H), (W / 2, 0.55 * H)
d.line([top, bottom], fill=255, width=stroke)
for px, py in (top, bottom):
    d.ellipse((px - stroke / 2, py - stroke / 2, px + stroke / 2, py + stroke / 2), fill=255)
dot = 0.062 * W
d.ellipse((W / 2 - dot, 0.74 * H - dot, W / 2 + dot, 0.74 * H + dot), fill=255)
alpha = layer.resize(gray.size, Image.LANCZOS)
ink = Image.new('RGBA', gray.size, (255, 255, 255, 0))
ink.putalpha(alpha)
gray.alpha_composite(ink)
gray.save(f'{CUT}/alert-gray.png')

"""The success medal without its painted check (design/paywell/cut/success-badge-plain.png).

The medal art (success-badge.png) has a green check painted in its bottom-right. The app draws its
own check on top (it animates, and can be smaller), so it needs the medal without it. The medal is
left-right symmetric: the check's area is filled with the mirrored bottom-left, matched in
brightness to the pixels around it and blended in softly.

    python3 scripts/make-plain-badge.py
"""
import math
from PIL import Image

SRC = 'design/paywell/cut/success-badge.png'
OUT = 'design/paywell/cut/success-badge-plain.png'
CX, CY, R, FEATHER = 478, 420, 133, 26  # the painted check, in the medal's pixels
MIRROR = lambda x: int(round(615 - x))   # around the medal's center (x 307.5)

im = Image.open(SRC).convert('RGBA')
w, h = im.size
src = im.copy()
px, sp = im.load(), src.load()

# Brightness: the right side is lit less than the left; compare genuine pixels around the check.
acc_o, acc_m = [0, 0, 0], [0, 0, 0]
for y in range(h):
    for x in range(w):
        d = math.hypot(x - CX, y - CY)
        mx = MIRROR(x)
        if R + 2 <= d <= R + 24 and 0 <= mx < w and sp[x, y][3] > 230 and sp[mx, y][3] > 230:
            for i in range(3):
                acc_o[i] += sp[x, y][i]
                acc_m[i] += sp[mx, y][i]
gain = [acc_o[i] / max(1, acc_m[i]) for i in range(3)]

for y in range(max(0, CY - R - FEATHER), min(h, CY + R + FEATHER)):
    for x in range(max(0, CX - R - FEATHER), min(w, CX + R + FEATHER)):
        d = math.hypot(x - CX, y - CY)
        mx = MIRROR(x)
        if d > R + FEATHER or not (0 <= mx < w):
            continue
        a = 1.0 if d <= R else 0.5 * (1 + math.cos(math.pi * (d - R) / FEATHER))
        o, m = sp[x, y], sp[mx, y]
        mc = [min(255, int(m[i] * gain[i])) for i in range(3)] + [m[3]]
        px[x, y] = tuple(int(o[i] * (1 - a) + mc[i] * a) for i in range(4))

im.save(OUT)
print('saved', OUT)

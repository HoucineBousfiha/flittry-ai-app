"""Default profile picture: cuts the glass orb out of its black background.

design/profile-picture-default/defeault-img.png (black around the orb, no alpha)
→ design/profile-picture-default/cut/avatar-default.png (square, transparent outside the circle),
then `node --env-file=.env scripts/upload-images.mjs avatar` puts it on ImageKit.
"""
from PIL import Image, ImageDraw, ImageFilter

SRC = 'design/profile-picture-default/defeault-img.png'
OUT = 'design/profile-picture-default/cut/avatar-default.png'

img = Image.open(SRC).convert('RGB')
w, h = img.size
# The orb: every pixel clearly brighter than the black around it.
gray = img.convert('L')
mask = gray.point(lambda v: 255 if v > 28 else 0)
left, top, right, bottom = mask.getbbox()
cx, cy = (left + right) / 2, (top + bottom) / 2
r = max(right - left, bottom - top) / 2
side = int(round(r * 2))
x0, y0 = int(round(cx - r)), int(round(cy - r))
crop = img.crop((x0, y0, x0 + side, y0 + side))

# A circle a hair inside the orb's edge, softened so it has no jagged rim.
scale = 4
big = Image.new('L', (side * scale, side * scale), 0)
ImageDraw.Draw(big).ellipse((scale * 2, scale * 2, side * scale - scale * 2, side * scale - scale * 2), fill=255)
alpha = big.resize((side, side), Image.LANCZOS).filter(ImageFilter.GaussianBlur(0.6))

out = crop.convert('RGBA')
out.putalpha(alpha)
out = out.resize((600, 600), Image.LANCZOS)
import os
os.makedirs(os.path.dirname(OUT), exist_ok=True)
out.save(OUT, optimize=True)
print('saved', OUT, out.size, 'circle', (x0, y0, side))

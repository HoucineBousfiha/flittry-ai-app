"""Makes mood-colored copies of the purple 3D marks (hue shift, shading kept).

Out: design/mascots/marks/cut/<mark>-<mood>.png. Run: python3 scripts/tint-marks.py
"""
import numpy as np
from PIL import Image

MARKS = ['burst', 'sparkles', 'swoosh', 'sparkle', 'heart']
# Target hue in degrees (the marks are ~265° purple). Confident is purple already.
MOODS = {'sassy': 350, 'sweet': 328, 'playful': 145, 'chill': 212}
BASE = 265

for mark in MARKS:
    src = Image.open(f'design/mascots/marks/cut/{mark}.png').convert('RGBA')
    rgb, a = src.convert('RGB'), src.getchannel('A')
    hsv = np.array(rgb.convert('HSV')).astype(np.int16)
    for mood, hue in MOODS.items():
        out = hsv.copy()
        out[..., 0] = (out[..., 0] + round((hue - BASE) / 360 * 255)) % 256
        img = Image.fromarray(out.astype(np.uint8), mode='HSV').convert('RGB')
        img.putalpha(a)
        img.save(f'design/mascots/marks/cut/{mark}-{mood}.png')
        print(mark, mood)

# The violet star in blue (notifications screen).
src = Image.open('design/mascots/marks/cut/star-violet.png').convert('RGBA')
a = src.getchannel('A')
hsv = np.array(src.convert('RGB').convert('HSV')).astype(np.int16)
hsv[..., 0] = (hsv[..., 0] + round((212 - BASE) / 360 * 255)) % 256
img = Image.fromarray(hsv.astype(np.uint8), 'HSV').convert('RGB')
img.putalpha(a)
img.save('design/mascots/marks/cut/star-sky.png')

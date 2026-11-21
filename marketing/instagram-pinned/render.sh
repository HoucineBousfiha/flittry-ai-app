#!/bin/zsh
# Renders the three pinned Instagram posts: one 3240×1350 strip (shared trail), cut into three 1080×1350 PNGs.
# Usage: marketing/instagram-pinned/render.sh
set -e
DIR=${0:a:h}
OUT="$DIR/en"
mkdir -p "$OUT"
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu --hide-scrollbars \
  --force-device-scale-factor=1 --window-size=3240,1350 --virtual-time-budget=4000 \
  --screenshot="$OUT/strip.png" "file://$DIR/source/en.html" 2>/dev/null
python3 - "$OUT" <<'EOF'
import sys
from PIL import Image
out = sys.argv[1]
im = Image.open(f"{out}/strip.png").convert("RGB")
assert im.size == (3240, 1350), im.size
for i in range(3):
    im.crop((i * 1080, 0, (i + 1) * 1080, 1350)).save(f"{out}/0{i+1}.png")
# profile-grid preview: Instagram shows posts as 3:4, centre-cropped
grid = Image.new("RGB", (3 * 1012 + 2 * 8, 1350), "white")
for i in range(3):
    grid.paste(im.crop((i * 1080 + 34, 0, i * 1080 + 34 + 1012, 1350)), (i * 1020, 0))
grid.resize((grid.width // 2, 675), Image.LANCZOS).save(f"{out}/grid-preview.png")
print("ok", out)
EOF

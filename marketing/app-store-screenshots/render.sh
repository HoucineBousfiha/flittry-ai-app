#!/bin/zsh
# Renders the App Store screenshots: one 6030×2622 panorama (shared background), cut into five 1206×2622 PNGs.
# Usage: marketing/app-store-screenshots/render.sh [en|fr|ar]
set -e
LANG_CODE=${1:-en}
DIR=${0:a:h}
OUT="$DIR/$LANG_CODE"
mkdir -p "$OUT"
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu --hide-scrollbars \
  --force-device-scale-factor=1 --window-size=6030,2622 --virtual-time-budget=4000 \
  --screenshot="$OUT/panorama.png" "file://$DIR/source/$LANG_CODE.html" 2>/dev/null
python3 - "$OUT" "$LANG_CODE" <<'EOF'
import sys
from PIL import Image
out, lang = sys.argv[1], sys.argv[2]
im = Image.open(f"{out}/panorama.png").convert("RGB")
assert im.size == (6030, 2622), im.size
for i in range(5):
    n = 5 - i if lang == "ar" else i + 1   # Arabic frames run right to left
    im.crop((i * 1206, 0, (i + 1) * 1206, 2622)).save(f"{out}/{n:02d}.png")
im.resize((1508, 656), Image.LANCZOS).save(f"{out}/preview.png")
print("ok", out)
EOF

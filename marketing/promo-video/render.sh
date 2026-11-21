#!/bin/zsh
# Rebuilds a promo video: frames (headless Chrome) + soundtrack -> MP4.
# Usage: render.sh [promo|doc|stage|defuse]   (promo = 30s "Never stuck", doc = 34s "Planet Phone", stage = 32s "Stage Fright", defuse = 32s "Defuse")
# Needs puppeteer-core outside the repo: PUPPETEER_FROM=/path/to/folder/package.json
set -e
DIR=${0:a:h}
WHICH=${1:-promo}
WORK=${WORK:-$(mktemp -d)}
if [[ $WHICH == doc ]]; then PAGE=doc.html; SECS=34; MIX=mix_doc.py; OUT=flittry-planet-phone-34s.mp4
elif [[ $WHICH == stage ]]; then PAGE=stage.html; SECS=32; MIX=mix_stage.py; OUT=flittry-stage-fright-32s.mp4
elif [[ $WHICH == defuse ]]; then PAGE=defuse.html; SECS=32; MIX=mix_defuse.py; OUT=flittry-defuse-32s.mp4
else PAGE=promo.html; SECS=30; MIX=mix.py; OUT=flittry-promo-30s.mp4; fi
PAGE=$PAGE node "$DIR/render-frames.mjs" "$WORK/frames" 30 $SECS
python3 "$DIR/$MIX" "$WORK/frames/events.json" "$WORK/mix.wav"
ffmpeg -v error -y -framerate 30 -i "$WORK/frames/%04d.jpg" -i "$WORK/mix.wav" -c:v libx264 -preset slow -crf 20 -maxrate 12M -bufsize 24M \
  -pix_fmt yuv420p -profile:v high -c:a aac -b:a 192k -af loudnorm=I=-14:TP=-1.5:LRA=11 -movflags +faststart -shortest "$DIR/$OUT"
echo "ok $DIR/$OUT"

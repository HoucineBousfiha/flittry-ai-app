#!/usr/bin/env python3
"""
Flittry logo concepts generator (OpenAI gpt-image-2, image edits endpoint).

Feeds the real Flittry mascots + the two reference boards to the model so every
concept keeps the brand's actual characters, then writes PNGs to ./output/.

Run on your Mac (Terminal):
    cd "/Users/houcine/Documents/apps/Flittry Ai/mascots/logo-concepts"
    export OPENAI_API_KEY="sk-..."          # never paste it into the script
    python3 generate_logos.py               # all 6 concepts, 2 variations each
    python3 generate_logos.py 1 3           # only concepts 1 and 3
    python3 generate_logos.py --n 4         # 4 variations per concept
    python3 generate_logos.py --dry-run     # print prompts, no API calls

Standard library only — no pip install needed.
"""
import base64, json, os, sys, time, uuid, urllib.request, urllib.error
from pathlib import Path

HERE = Path(__file__).resolve().parent
REF = HERE / "references"
OUT = HERE / "output"
MODEL = "gpt-image-2"
SIZE = "1024x1024"
QUALITY = "high"

MASCOTS = [
    "flittry-sweet-best.png", "flittry-sassy-best.png", "flittry-playful-best.png",
    "flittry-chill-best.png", "flittry-confident-best.png",
]
BOARDS = ["reference-board-1.png", "reference-board-2.png"]

BRAND = """
BRAND RULES (Flittry — an iOS keyboard that writes replies in the mood you pick):
- Use ONLY the five mascots shown in the attached mascot images, keeping their exact faces and colors:
  Sweet = pink #F880AE (closed happy eyes, blush), Sassy = coral red #FA4C60 (side-eye, slow smirk),
  Playful = mint green #6CD17E, Chill = sky blue #66BAFA (relaxed sleepy eyes),
  Confident = violet #5B39E3 (clear glasses, small smirk). No orange mascot, no sunglasses.
- Mascots are smooth, glossy 3D spheres with simple black line faces (NOT fluffy, NOT furry).
- Mood order whenever several appear: Sweet, Sassy, Playful, Chill, Confident.
- Materials: frosted glass, translucent acrylic, glossy inflated 3D. Soft studio light, ambient violet glow,
  no hard shadows. Palette: violet #7A4DF0, deep violet #5B39E3, lavender #CBB2F9, lilac #DCBAFC,
  pastel pink #EFC3FD, white.
- The four-point sparkle is the only AI symbol: exactly one, in violet.
- Use the attached reference boards ONLY for style, lighting, materials and composition energy.
- iOS app icon: one rounded-square (squircle) icon, centered, filling the frame, plain soft lavender
  backdrop around it. No text, no letters, no watermark, no extra mascots or characters.
- Must stay readable at 60 px: one clear focal point, bold silhouette, few elements.
"""

CONCEPTS = [
    {
        "slug": "01-peek-a-key",
        "name": "Peek-a-Key",
        "prompt": """Concept: the hero mascot peeks over a frosted glass keyboard.
The violet Confident mascot (with its clear glasses) rises from behind a chunky, inflated frosted-glass
mini keyboard, two small round glossy hands resting on the top edge. The center key is a raised violet
key with a white four-point sparkle. Background of the icon: a soft lavender-to-pastel-pink glass gradient.
The mascot fills the upper 55% of the icon, the keyboard the lower third, tilted slightly toward the viewer.""",
    },
    {
        "slug": "02-mood-bar",
        "name": "Mood Bar",
        "prompt": """Concept: the space bar of moods — the core Flittry idea.
A single wide, inflated frosted-glass space bar sits across the middle of the icon. On it rest the five
mascots as small glossy orbs in order Sweet, Sassy, Playful, Chill, Confident. The Playful (green)
orb is lifted higher and larger than the others with a soft green glow beneath, as if just picked.
One violet sparkle floats above the lifted orb. Icon background: lavender glass with a gentle radial glow.""",
    },
    {
        "slug": "03-bubble-buddy",
        "name": "Bubble Buddy (dark)",
        "prompt": """Concept: the dark-mode hero.
Deep violet (#2A1B5E to #5B39E3) glossy icon background. A large speech bubble outlined with a glowing
neon lilac glass rim fills the icon. Inside the bubble the Sassy (coral red) mascot looks out with its
side-eye smirk, and behind it the other four mascots peek in a soft arc (Sweet, Playful, Chill, Confident),
smaller and slightly blurred for depth. Neon glow, premium, night-time feel.""",
    },
    {
        "slug": "04-mood-fan",
        "name": "Mood Fan",
        "prompt": """Concept: pick-a-card moods fanning out of a reply.
Five small frosted-glass keycaps fan out in an arc at the top of the icon, each holding one mascot face
(Sweet, Sassy, Playful, Chill, Confident, left to right). Below them, the Sweet (pink) mascot sits in
front of a big white glossy speech bubble containing three violet typing dots. Light lilac-to-pink
glass background, soft glow.""",
    },
    {
        "slug": "05-orbit",
        "name": "Orbit",
        "prompt": """Concept: the AI keyboard in orbit.
A chunky frosted-glass keyboard floats at a dynamic 20-degree tilt in the center of the icon, its center
key violet with a white sparkle. A glossy violet ring orbits around the keyboard like a planet ring.
The Chill (sky blue) mascot peeks over the keyboard's back edge with its relaxed sleepy eyes.
Background: lavender glass fading to soft blue at the bottom. Calm, airy, premium.""",
    },
    {
        "slug": "06-sparkle-key",
        "name": "Sparkle Key (minimal)",
        "prompt": """Concept: the minimal mark for small sizes.
One single oversized inflated keycap in glossy violet (#7A4DF0 to #5B39E3) sits in the center of a
white-to-lavender frosted glass icon. On the keycap is a white four-point sparkle. Five tiny mascot orbs
(Sweet, Sassy, Playful, Chill, Confident) sit in a neat row along the bottom front edge of the keycap like
indicator lights, the green Playful one slightly lifted. Extremely simple, bold, iconic, Apple-quality.""",
    },
]


def multipart(fields, files):
    boundary = uuid.uuid4().hex
    body = bytearray()
    for k, v in fields.items():
        body += f"--{boundary}\r\nContent-Disposition: form-data; name=\"{k}\"\r\n\r\n{v}\r\n".encode()
    for k, path in files:
        body += (f"--{boundary}\r\nContent-Disposition: form-data; name=\"{k}\"; "
                 f"filename=\"{path.name}\"\r\nContent-Type: image/png\r\n\r\n").encode()
        body += path.read_bytes() + b"\r\n"
    body += f"--{boundary}--\r\n".encode()
    return bytes(body), f"multipart/form-data; boundary={boundary}"


def generate(concept, n, key):
    prompt = concept["prompt"].strip() + "\n" + BRAND
    files = [("image[]", REF / f) for f in MASCOTS + BOARDS]
    body, ctype = multipart(
        {"model": MODEL, "prompt": prompt, "size": SIZE, "quality": QUALITY, "n": str(n)}, files)
    req = urllib.request.Request(
        "https://api.openai.com/v1/images/edits", data=body, method="POST",
        headers={"Authorization": f"Bearer {key}", "Content-Type": ctype})
    with urllib.request.urlopen(req, timeout=600) as r:
        data = json.load(r)
    saved = []
    for i, item in enumerate(data["data"], 1):
        p = OUT / f"{concept['slug']}-v{i}.png"
        p.write_bytes(base64.b64decode(item["b64_json"]))
        saved.append(p.name)
    return saved


def main():
    args = sys.argv[1:]
    dry = "--dry-run" in args
    n, picks, i = 2, [], 0
    while i < len(args):
        if args[i] == "--n":
            n = int(args[i + 1]); i += 2; continue
        if args[i].isdigit():
            picks.append(args[i])
        i += 1
    todo = [c for i, c in enumerate(CONCEPTS, 1) if not picks or str(i) in picks]

    missing = [f for f in MASCOTS + BOARDS if not (REF / f).exists()]
    if missing:
        sys.exit(f"Missing reference files in {REF}: {missing}")

    if dry:
        for c in todo:
            print(f"=== {c['name']} ===\n{c['prompt'].strip()}\n{BRAND}")
        return

    key = os.environ.get("OPENAI_API_KEY", "").strip()
    if not key.startswith("sk-"):
        sys.exit("Set OPENAI_API_KEY to your OpenAI key (it starts with 'sk-'): export OPENAI_API_KEY=\"sk-...\"")

    OUT.mkdir(exist_ok=True)
    for c in todo:
        print(f"→ {c['name']} ({n} variations)…", flush=True)
        t = time.time()
        try:
            names = generate(c, n, key)
            print(f"  saved {', '.join(names)}  [{time.time() - t:.0f}s]")
        except urllib.error.HTTPError as e:
            print(f"  failed: HTTP {e.code} {e.read().decode(errors='replace')[:400]}")
        except Exception as e:  # network, timeout…
            print(f"  failed: {e}")
    print(f"\nDone. Open: {OUT}")


if __name__ == "__main__":
    main()

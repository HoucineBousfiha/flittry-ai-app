# Flittry — Logo Concepts

Six app-icon directions based on your two reference boards. All six follow the Flittry brand rules.

## What I kept from the references, and what I changed

**Kept:** the frosted glass and inflated 3D look, a mascot peeking over the keyboard, the space bar of moods, the speech bubble, the orbit ring, the single sparkle key and the soft violet glow.

**Changed to fit the brand:**

- The references show **fluffy** mascots. Your mascots are **smooth, glossy spheres**, so the prompts ask for glossy. Delete that line in `generate_logos.py` if you want to try fluffy.
- The **orange** mascot isn't one of the five moods, so it's dropped. The mascots stay Sweet (pink), Sassy (red), Playful (green), Chill (blue) and Confident (violet).
- **Sunglasses** are replaced by Confident's **clear glasses**.
- **Winks** are left out, because the logo rules say not to add one.
- Each icon has **one sparkle** only, as the brand rules ask.

## The six directions

| # | Name | Idea | Best for |
|---|---|---|---|
| 1 | **Peek-a-Key** | Confident (violet) peeks over a frosted keyboard with a sparkle key | Main App Store icon. Most "Flittry" at a glance |
| 2 | **Mood Bar** | The five moods on a glass space bar, with Playful lifted | Closest to the current logo idea. Tells the product story |
| 3 | **Bubble Buddy** | Sassy inside a neon speech bubble on deep violet | Dark-mode icon and social media |
| 4 | **Mood Fan** | Five mood keycaps fan out above a reply bubble with typing dots | Onboarding and marketing |
| 5 | **Orbit** | A tilted keyboard with a violet orbit ring, Chill peeking over it | A calm, premium alternative |
| 6 | **Sparkle Key** | One violet keycap with a sparkle and five tiny mood lights | Small sizes, favicon, notification icon |

**My recommendation as your designer:** use **#1 Peek-a-Key** as the main icon, **#3** for the dark appearance and **#6** for small sizes. Together they form one family: the same keyboard, the same sparkle and the same violet.

## How to generate the images

The script feeds the model your **real mascot cut-outs** (`references/flittry-*-best.png`) and your two reference boards, so the characters stay on-brand.

1. Open the Terminal app on your Mac.
2. Go to the folder:
   ```bash
   cd "/Users/houcine/Documents/apps/Flittry Ai/mascots/logo-concepts"
   ```
3. Set your OpenAI key. It starts with `sk-`.
   ```bash
   export OPENAI_API_KEY="sk-..."
   ```
4. Run the script:
   ```bash
   python3 generate_logos.py           # all 6 concepts, 2 variations each (12 images)
   python3 generate_logos.py 1 3 6     # only the recommended three
   python3 generate_logos.py --n 4 1   # 4 variations of Peek-a-Key
   ```

The images are saved to `output/` with names like `01-peek-a-key-v1.png`. Each image takes about 30–90 seconds and uses your OpenAI credits. A high-quality 1024 image costs roughly $0.17–0.25.

## After you pick a favorite

The image model's output is a concept, not the final app icon. Once you choose one, the next steps are:

- clean up the details
- check it still reads at 60 px
- make the dark and tinted versions
- export it for `app.json`

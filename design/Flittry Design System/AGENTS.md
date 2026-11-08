# Flittry design system — read me first (for AI agents)

Flittry is an iOS keyboard app (Expo / React Native). The user holds the space bar, slides to a mood, and Flittry writes the reply in that mood. Each mood is a glossy mascot. Use this folder as the source of truth for any UI you build.

Tagline: **Your mood. Your words. Your Flittry.**

## Folder map

| Path | What it is |
|---|---|
| `AGENTS.md` | This file. Quick rules and tokens. |
| `brand-guide.md` | Full brand book: voice, visuals, logo use, mascots. |
| `tokens/tokens.json` | All design tokens (colors light/dark, type, spacing, radius, shadows). The source of truth. |
| `tokens/tokens.css` | Same tokens as CSS variables, with dark mode. For web or HTML previews. |
| `tokens/theme.ts` | Same tokens for React Native: `Colors`, `Fonts`, `Type`, `Spacing`, `Radius`, `Shadows`, `Moods`, `DEFAULT_MOOD`, `BrandImages`. Put it at `<app>/assets/design-system/theme.ts`. |
| `components/KeyButton/` | The button. Every button is a soft key that sinks when pressed. `.tsx` + README + HTML preview. |
| `components/MoodStrip/` | The five-mood picker, Sassy centered and selected by default. `.tsx` + README + preview. |
| `components/LogoKit/` | How to show the logo and lockups. README + preview. |
| `components/Cover/` | Brand cover / hero layout preview. |
| `assets/mascots/` | The five mascot PNGs (`sweet`, `playful`, `sassy`, `chill`, `confident`). |
| `../Flittry Logo Kit/` | The logo: app icons (iOS, Android, web), lockups, marketing PNGs, and its own README. |

Open any `preview.html` in a browser to see the component rendered with real tokens.

## The five moods

Always in this order, left to right. Sassy is the default and sits in the center.

| Order | Mood | Color token | Hex | Meaning | Face | Logo-only cue |
|---|---|---|---|---|---|---|
| 1 | Sweet | `mood-sweet` | `#F880AE` | warm, lovely | happy closed eyes, blush | heart blush, small heart |
| 2 | Playful | `mood-playful` | `#6CD17E` | fun, silly | laugh, happy tears | tongue out |
| 3 | **Sassy (default)** | `mood-sassy` | `#FA4C60` | hot, flirty 🥵🔥 (18+) | side-eye, slow smirk | lip-bite smirk, flames |
| 4 | Chill | `mood-chill` | `#66BAFA` | cool, relaxed | half-closed eyes, flat mouth | frost, icicles |
| 5 | Confident | `mood-confident` | `#5B39E3` | self-assured | glasses, small smirk | glasses glint, raised brow |

- The logo-only cues (hearts, tongue, flames, frost, glint) appear **only in the logo**. In the app UI use the plain mascots from `assets/mascots/`.
- The selected mood is lifted, a bit larger and glows in its own color (Sassy: `0 0 24px rgba(250,76,96,.6)`).
- Mood colors are fills only, never text. `mood-sassy` is a mood, never an error color.
- Faces carry the meaning, so never rely on color alone.

## Core tokens

**Colors**

| Token | Light | Dark | Use |
|---|---|---|---|
| `surface-page` | `#F6F2FF` | `#170D30` | Page background |
| `surface-raised` | `#FFFFFF` | `#2A1F4F` | Cards, sheets, keys |
| `ink` | `#2A1B5E` | `#F3EFFF` | Main text |
| `ink-muted` | `#5D5288` | `#B9B0D9` | Secondary text |
| `violet` | `#7A4DF0` | same | Brand color, AI sparkle, big shapes |
| `violet-deep` | `#5B39E3` | same | Primary buttons and links (white text passes) |
| `lavender` / `lilac` / `pastel-pink` | `#CBB2F9` / `#DCBAFC` / `#EFC3FD` | same | Background washes and gradients |

**Type:** headings in Fredoka (`display`), text in Nunito (`body`); in the iOS app, body can use the rounded system font.

| Style | Size / line | Weight |
|---|---|---|
| `display-lg` | 48 / 52 | 600 |
| `display-md` | 32 / 38 | 600 |
| `title` | 22 / 28 | 600 |
| `body` | 16 / 24 | 500 |
| `body-strong` | 16 / 24 | 700 |
| `caption` | 13 / 18 | 600 |

**Spacing:** `space-1` 4, `space-2` 8, `space-4` 16 (card padding, phone gutters), `space-6` 24, `space-10` 40.
**Radius:** `radius-key` 14, `radius-card` 24, `radius-pill` 999 (buttons, space bar, mood chips).
**Shadows:** `glow-soft` (soft violet glow under raised glass), `key-rest`, `key-pressed`. No hard shadows.

## How the UI should look and feel

- Frosted glass, translucent acrylic, glossy 3D. Soft studio light, ambient glow.
- Inflated, rounded, pill shapes. Layered floating elements.
- Buttons are keys: at rest use `key-rest`; on press sink 2 px and switch to `key-pressed`.
- One four-point sparkle in `violet` marks AI. Use one at a time. Interface icons: SF Symbols, rounded.
- No emoji in UI chrome or as section markers (emoji is fine in user-written text).
- Support light and dark mode with the token pairs above. Leave room for French text and right-to-left Arabic.

## Writing (copy)

- Sound like a good friend texting: short, warm, a little cheeky.
- Say "you" and "your". Flittry suggests; the user edits and sends.
- Always "Flittry" with a capital F. Moods are capitalized: Sweet, Playful, Sassy, Chill, Confident.
- Never sell with numbers or percentages. Never say "spin" or "win".

## Logo

- One logo: the **Hold & Slide** icon (finger holding a frosted keyboard's space bar, five mood keycaps in an arc, Sassy centered and lifted). No separate flat mark or wordmark.
- Files are in `../Flittry Logo Kit/`. Light grounds: `-light`; dark grounds: `-dark`; 29–87 px: the `small` cut; below 29 px: favicons.
- Set the name "Flittry" in Fredoka SemiBold, `ink` on `surface-page` or `#F3EFFF` on `#170D30`.
- Clear space: a quarter of the icon width on every side.
- Don't stretch, rotate, recolor, reorder mascots, move Sassy out of the center, or add outlines or extra marks.

## Using it in code (Expo)

```ts
import { Colors, Type, Spacing, Radius, Moods, DEFAULT_MOOD, BrandImages } from '@/assets/design-system/theme';
import { KeyButton } from '@/components/KeyButton/KeyButton';
import { MoodStrip } from '@/components/MoodStrip/MoodStrip';

const [mood, setMood] = useState(DEFAULT_MOOD); // 'sassy'
<MoodStrip selected={mood} onSelect={setMood} />
<KeyButton label="Start my free 7 days" variant="primary" onPress={start} />
```

Expected app asset paths: mascots in `assets/images/mascots/`, logo kit in `assets/images/brand/logo-kit/` (see the logo kit README for the `app.json` snippet). When you move the `.tsx` files into the app, update their `theme` import path.

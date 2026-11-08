# Flittry

Flittry is an iOS keyboard that writes replies in the mood you pick, shown as a friendly mascot. This system holds its logo, colors, type and key-style controls.

**Tagline:** Your mood. Your words. Your Flittry.

**The logo idea, "Hold & Slide":** a finger holds the space bar of a frosted glass keyboard. The five mood keycaps fan out above it in order, Sweet, Playful, Sassy, Chill, Confident, and a two-way arrow shows you slide between them. Sassy, the default and the hot, flirty 🥵🔥 mood, sits in the center of the arc: lifted highest, larger, glowing warm red-orange, with small flames on its keycap, so it reads as the selected one. In the logo only, each mood shows what it does with one small cue: Sweet has heart blush and a little heart on top (warm, lovely), Playful laughs with its tongue out (fun, silly), Sassy has a lip-biting smirk and flames (hot, flirty), Chill sits in a frosted keycap with icicles (cool, relaxed), and Confident wears glasses with a raised brow and smug smirk (self-assured). The icon tells the whole product in one look: hold space, slide to a mood, and Flittry writes the reply.

## Content fundamentals

- Write the way a good friend texts: short, warm, a little cheeky. "Ugh, too real" beats "We understand this can be difficult".
- Say "you" and "your". The user stays in control: Flittry suggests, and the user edits and sends.
- Always write the name as "Flittry", with a capital F, never "flittry" or "FLITTRY".
- Name moods with a capital: Sweet, Playful, Sassy, Chill, Confident.
- Never use numbers or percentages to sell. Never say "spin" or "win".
- Interface languages are English, French and Arabic, so leave room for longer French text and right-to-left layouts.

## Visual foundations

- **Materials:** frosted glass, translucent acrylic and glossy 3D surfaces.
- **Color:** `violet` is the brand color. `lavender`, `lilac` and `pastel-pink` are background washes. The `mood-*` colors belong to the mascots and are fills only, never text.
- **Light:** soft studio light with an ambient glow. Use `glow-soft`, never hard shadows.
- **Shapes:** inflated, rounded, pill-shaped. Use `radius-key`, `radius-card` and `radius-pill`.
- **Depth:** layered floating elements with soft shadows.
- **Type:** `display` (Fredoka) for headings, `body` (Nunito) for text. In the iOS app, body text uses the rounded system font.
- **Buttons are keys:** the softest glow meets the softest keystrokes. Every button is a soft key that sinks when pressed (`key-rest`, `key-pressed`).

## Logo use

- **One logo, five forms:** the Hold & Slide icon. Use `flittry-app-icon-1024.png` on light grounds, `flittry-icon-dark-1024.png` on dark grounds and in iOS dark mode, and `flittry-icon-tinted-1024.png` for the iOS tinted home screen. There is no flat mark or separate wordmark.
- **Sizes:** use the master icon at 120 px and up. Between 29 and 87 px, use `flittry-icon-small-512.png`, the simplified cut with fewer keys and bigger keycaps. Below 29 px, use the favicons in the app repository.
- **Lockups:** the `flittry-lockup-*` files pair the icon with "Flittry" in `display`. Use horizontal lockups for headers and websites, and stacked ones for splash and square spaces. Put `-light` lockups on `surface-page` and `-dark` lockups on night `#170D30`. Use the tagline lockup only when there is room for the tagline at 14 px or more.
- **The name in type:** where you set "Flittry" yourself, use `display` in `ink` on `surface-page`, or white on `violet`. Always with a capital F.
- **Clear space:** keep a quarter of the icon's width empty on every side.
- **Don't:** stretch or rotate the icon, recolor or reorder the mascots, move Sassy out of the center or lift any other mood, add any accent beyond the five mood cues (Sweet's heart, Playful's tongue, Sassy's flames, Chill's frost, Confident's glasses), add outlines, or place the icon on a busy photo.

## Iconography

The four-point sparkle marks AI in the interface: use one at a time, in `violet`. It is not part of the logo, where each mood has its own cue instead. For interface icons use SF Symbols in the rounded style in the app. No emoji in the logo or as section markers.

## Mascots

Mascots are smooth glossy spheres with simple line faces. Faces carry the mood, so the system also works for colorblind users. Sweet has happy closed eyes and a blush, Sassy a smouldering half-lidded side-eye, one raised brow, a lip-biting smirk, heat blush and flames (the hot, flirty mood, and the default pick), Playful a big happy laugh, Chill half-closed eyes and a flat mouth, Confident glasses and a small smirk.

## Status

The Hold & Slide icons are generated 3D renders built from the real mascot art. The Android foreground still needs a check on a device for safe-zone cropping. Trademark clearance and CMYK or Pantone values are still open.

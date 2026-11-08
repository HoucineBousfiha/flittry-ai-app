# Flittry logo kit — Hold & Slide

**The idea:** you hold the space bar of a frosted glass keyboard. The five moods fan out above it (Sweet, Playful, Sassy, Chill, Confident), and you slide between them. Sassy, the default and the hot 🥵🔥 mood, sits in the center: lifted highest, glowing, with flames on its keycap, so it reads as the selected one.

**Each mood shows what it does, with one small cue:** Sweet has heart blush and a little heart on top (warm, lovely). Playful laughs with its tongue out (fun, silly). Sassy has a smouldering smirk and flames (hot, flirty). Chill sits in a frosted keycap with icicles (cool, relaxed). Confident wears glasses with a raised brow and smug smirk (self-assured). These cues exist only in the logo, not in the in-app mascots.

## What's inside

| Folder | Files | Use |
|---|---|---|
| `ios/` | `AppIcon-1024.png`, `AppIcon-dark-1024.png`, `AppIcon-tinted-1024.png` | iOS 18 light, dark and tinted app icons. They're full-bleed squares, because iOS rounds the corners itself. |
| `ios/` | `AppIcon-180 … AppIcon-20.png` | Older fixed sizes. Sizes 87 px and below use the simplified small-size artwork. |
| `android/` | `android-icon-foreground.png`, `android-icon-background.png`, `android-icon-monochrome.png` | Android adaptive icon, including the themed (monochrome) icon for Android 13+. |
| `android/` | `play-store-512.png` | Google Play listing icon. |
| `web/` | `splash-icon.png`, `favicon-192/48/32.png` | Expo splash screen and web favicons. |
| `marketing/` | `flittry-icon-{light,dark,small}-rounded-{1024,512,256}.png` | Icon with rounded corners on a transparent background, for decks, the website and social media. |
| `lockups/` | horizontal and stacked, each light and dark, plus a horizontal version with the tagline | Icon with the name "Flittry" in Fredoka SemiBold. |
| `source/` | the 1024 px renders | Master files for all of the above. |
| `flittry-logo-kit-board.png` | — | One board showing the whole kit, for sharing. |

## Rules

- **One logo:** the Hold & Slide icon. Don't recolor or reorder the mascots, and keep Sassy in the center as the lifted mood.
- **The name:** set "Flittry" in Fredoka SemiBold, with a capital F. Use ink `#2A1B5E` on `#F6F2FF`, or `#F3EFFF` on night `#170D30`.
- **Size:** use the full icon at 120 px and up. Between 29 and 87 px, use the small-size artwork. Below 29 px, use the favicons.
- **Clear space:** keep a quarter of the icon's width empty on every side.
- **Don't:** stretch, rotate, add outlines or extra sparkles, or place the icon on a busy photo.

## Expo `app.json`

Copy the kit into `assets/images/brand/logo-kit/`, then:

```json
{
  "expo": {
    "icon": "./assets/images/brand/logo-kit/ios/AppIcon-1024.png",
    "ios": {
      "icon": {
        "light": "./assets/images/brand/logo-kit/ios/AppIcon-1024.png",
        "dark": "./assets/images/brand/logo-kit/ios/AppIcon-dark-1024.png",
        "tinted": "./assets/images/brand/logo-kit/ios/AppIcon-tinted-1024.png"
      }
    },
    "android": {
      "adaptiveIcon": {
        "foregroundImage": "./assets/images/brand/logo-kit/android/android-icon-foreground.png",
        "backgroundImage": "./assets/images/brand/logo-kit/android/android-icon-background.png",
        "monochromeImage": "./assets/images/brand/logo-kit/android/android-icon-monochrome.png"
      }
    },
    "web": { "favicon": "./assets/images/brand/logo-kit/web/favicon-48.png" },
    "plugins": [
      ["expo-splash-screen", {
        "image": "./assets/images/brand/logo-kit/web/splash-icon.png",
        "imageWidth": 200,
        "backgroundColor": "#F6F2FF",
        "dark": { "backgroundColor": "#170D30" }
      }]
    ]
  }
}
```

**Note:** the Android foreground is the full-bleed icon, and Android crops its outer edges with circle or squircle masks. Check it on a device. If the finger gets clipped, ask for a version made for Android's safe zone.

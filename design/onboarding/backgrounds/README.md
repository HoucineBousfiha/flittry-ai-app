# Onboarding backgrounds

These are clean background images that match the onboarding screens, rebuilt from the colors in the screens. Each one comes in a light and a dark version.

| File | Use |
|---|---|
| `onboarding-bg-soft-{light,dark}` | Most screens: questions, lists and forms. A calm lavender and pink wash. |
| `onboarding-bg-hero-{light,dark}` | Big moments: Get started, Meet the Moods, Persona, You're all set, Paywall. Adds a soft center glow behind the mascots, faint orbit lines and sparkle dust. |

Sizes: `@3x` is 1290×2796 and `@2x` is 860×1864, both in iPhone portrait proportions. In the app, show them with `resizeMode="cover"`.

Colors used:

- **Light:** base #F1EBFA, lavender #CDBDFA (top left), pink #FBD3F2 (top right), lavender #D3C6FA (bottom right).
- **Dark:** base #170D30 (night), violet #3B2380 / #3A2490, plum #5A1F5E.

```tsx
import { ImageBackground, useColorScheme } from 'react-native';

const bg = {
  soft: { light: require('./onboarding-bg-soft-light@3x.png'), dark: require('./onboarding-bg-soft-dark@3x.png') },
  hero: { light: require('./onboarding-bg-hero-light@3x.png'), dark: require('./onboarding-bg-hero-dark@3x.png') },
};

const scheme = useColorScheme() ?? 'light';
<ImageBackground source={bg.soft[scheme]} resizeMode="cover" style={{ flex: 1 }}>{/* screen */}</ImageBackground>
```

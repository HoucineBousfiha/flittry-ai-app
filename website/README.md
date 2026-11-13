# Flittry website

The static site for Flittry: landing page, About, Contact, Support, Privacy policy and Terms of use.

```bash
npm install
npm run dev      # local preview with reload
npm run build    # writes ./dist, ready for any static host
npm run check    # typecheck
```

- **Facts in one place:** `src/lib/site.ts` holds the contact email, the App Store link and the maker's details. Set `SITE_URL` when building for the real address.
- **Stack:** Astro (static pages), React for the interactive parts, Three.js through React Three Fiber and drei for the hero (`src/components/hero`).
- **Design:** tokens from `design/Flittry Design System`; images load from ImageKit, like the app.

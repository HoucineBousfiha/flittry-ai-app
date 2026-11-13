import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';

// The public address of the site. Change it in one place: src/lib/site.ts reads the same value.
const SITE_URL = process.env.SITE_URL ?? 'https://flittry-website.flittryai.workers.dev';

export default defineConfig({
  site: SITE_URL,
  output: 'static',
  trailingSlash: 'ignore',
  integrations: [react(), sitemap()],
  vite: { build: { chunkSizeWarningLimit: 1200 } },
});

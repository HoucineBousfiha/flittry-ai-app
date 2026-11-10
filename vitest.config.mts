import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  // INNGEST_DEV: Inngest's local mode, as in development (no signing key).
  test: { environment: 'node', include: ['src/**/*.test.ts'], env: { INNGEST_DEV: '1', CLERK_WEBHOOK_SIGNING_SECRET: 'whsec_test', CLERK_SECRET_KEY: 'sk_test_unused' } },
});

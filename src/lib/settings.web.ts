/**
 * Web stand-in for iOS `Settings` (see `settings.ts`). React Native Web has no `Settings`, and Expo
 * renders the web pages on the server while exporting the API routes (`npm run deploy:server`), so
 * every module that reads a setting at load time crashed the export. Values live in memory only:
 * the web build is never used as an app.
 */
const values = new Map<string, unknown>();

export const Settings = {
  get: (key: string): unknown => values.get(key),
  set: (settings: Record<string, unknown>) => {
    for (const [key, value] of Object.entries(settings)) values.set(key, value);
  },
};

// Uploads .env.production.local to EAS's "production" environment, each variable with the
// visibility it needs (release-kit/MOBILE_APP_RELEASE_PLAYBOOK.md, section 4.9): EXPO_PUBLIC_ ones
// and plain settings are readable, server keys are "sensitive" (EAS Hosting can't deploy "secret"
// ones), and the Sentry token, used only while building, is "secret". Values still written
// <like this>, and empty ones, are skipped. Never prints a value.
//
//   npm run env:push              (or: node scripts/push-production-env.mjs [path])
//   npm run env:push -- --check   checks the file, uploads nothing

import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const args = process.argv.slice(2);
const checkOnly = args.includes('--check');
const path = args.find((arg) => !arg.startsWith('--')) ?? '.env.production.local';

// Development-only or unused settings that must never reach production (docs/app-store-release.md).
const FORBIDDEN = [
  'INNGEST_DEV', // turns off Inngest's signature check
  'APP_ATTEST_ALLOW_DEV', // accepts development builds' attestations
  'REVENUECAT_ALLOW_TEST_STORE', // free Test Store "purchases" would count as Plus
  'EXPO_PUBLIC_REVENUECAT_TEST_STORE_API_KEY', // RevenueCat crashes a release build that has it
  'ENABLE_MOCK_PURCHASES',
  'EMAIL_TEST_RECIPIENT',
  'BILLING_PROVIDER',
  'FACE_CROP',
  'FIREBASE_PROJECT_ID',
  'FIREBASE_CLIENT_EMAIL',
  'FIREBASE_PRIVATE_KEY',
  'APPLE_KEY_ID',
  'APPLE_PRIVATE_KEY',
];

// Values that would mean a development key slipped in.
const MUST = {
  EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: [/^pk_live_/, 'the production key (pk_live_…)'],
  CLERK_SECRET_KEY: [/^sk_live_/, 'the production key (sk_live_…)'],
  EXPO_PUBLIC_REVENUECAT_IOS_API_KEY: [/^appl_/, 'the App Store key (appl_…), never the Test Store one'],
  INNGEST_SIGNING_KEY: [/^signkey-prod-/, 'the Production environment key (signkey-prod-…)'],
  SENTRY_ENVIRONMENT: [/^production$/, '"production"'],
  APP_ATTEST_ENVIRONMENT: [/^production$/, '"production"'],
  EXPO_PUBLIC_APPLE_SIGN_IN: [/^true$/, '"true" (app.config.js adds the Sign in with Apple entitlement only then)'],
  EXPO_PUBLIC_APP_ATTEST: [/^true$/, '"true" (app.config.js reads exactly "true")'],
  EXPO_PUBLIC_API_URL: [/^https:\/\//, 'the live server address (https://…)'],
  INNGEST_SERVE_ORIGIN: [/^https:\/\/[^/]+$/, 'the live server origin, without a path (https://…)'],
};

const PLAIN = new Set([
  'SENTRY_ENVIRONMENT',
  'REVENUECAT_ALLOW_SANDBOX',
  'REVENUECAT_PROJECT_ID',
  'APP_ATTEST_REQUIRED',
  'APP_ATTEST_ENVIRONMENT',
  'APPLE_TEAM_ID',
  'MIN_APP_VERSION',
  'AI_PAUSED',
  'EMAIL_FROM',
  'EMAIL_REPLY_TO',
  'INNGEST_SERVE_ORIGIN',
]);
const BUILD_ONLY = new Set(['SENTRY_AUTH_TOKEN']);

function visibilityOf(name) {
  if (BUILD_ONLY.has(name)) return 'secret';
  if (name.startsWith('EXPO_PUBLIC_') || PLAIN.has(name)) return 'plaintext';
  return 'sensitive';
}

const entries = [];
const problems = [];
for (const line of readFileSync(path, 'utf8').split('\n')) {
  const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
  if (!match) continue;
  const [, name, raw] = match;
  const value = raw.replace(/^"(.*)"$/, '$1');
  if (FORBIDDEN.includes(name)) problems.push(`${name} is for development only (or unused). Remove it from ${path}.`);
  if (!value || /^<.*>$/.test(value)) {
    console.log(`– ${name}: skipped (empty or not filled in yet)`);
    continue;
  }
  const rule = MUST[name];
  if (rule && !rule[0].test(value)) problems.push(`${name} must be ${rule[1]}.`);
  entries.push({ name, value });
}

if (problems.length) {
  for (const problem of problems) console.error(`✗ ${problem}`);
  console.error('\nNothing was uploaded.');
  process.exit(1);
}

if (checkOnly) {
  for (const { name } of entries) console.log(`✓ ${name} (${visibilityOf(name)})`);
  console.log(`\nCheck passed: ${entries.length} variables ready. Nothing was uploaded.`);
  process.exit(0);
}

let failed = 0;
for (const { name, value } of entries) {
  const visibility = visibilityOf(name);
  const result = spawnSync(
    'npx',
    ['eas-cli@latest', 'env:set', '--environment', 'production', '--name', name, '--value', value, '--visibility', visibility, '--non-interactive'],
    { stdio: ['ignore', 'ignore', 'pipe'], encoding: 'utf8' },
  );
  if (result.status === 0) {
    console.log(`✓ ${name} (${visibility})`);
  } else {
    failed++;
    // EAS's message, with this value masked in case it echoes it.
    console.error(`✗ ${name}: ${result.stderr.trim().split('\n').pop()?.replaceAll(value, '<hidden>')}`);
  }
}

console.log(failed ? `\n${failed} failed.` : `\nDone: ${entries.length} variables in EAS "production".`);
process.exit(failed ? 1 : 0);

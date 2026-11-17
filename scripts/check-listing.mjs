// Checks the App Store texts in docs/app-store-listing.md against Apple's limits.
// Each field is a `<!-- field:<lang>.<name> max:<n> -->` marker followed by a ``` block.
// Shows characters and UTF-8 bytes: Apple's counter sometimes counts accented and Arabic letters
// as 2, so a field near the limit in bytes is flagged too.
//
//   node scripts/check-listing.mjs

import { readFileSync } from 'node:fs';

const text = readFileSync(new URL('../docs/app-store-listing.md', import.meta.url), 'utf8');
const pattern = /<!-- field:([\w.]+) max:(\d+) -->\s*```\n([\s\S]*?)\n```/g;

let failed = 0;
for (const [, field, maxRaw, value] of text.matchAll(pattern)) {
  const max = Number(maxRaw);
  const chars = [...value].length;
  const bytes = Buffer.byteLength(value, 'utf8');
  const status = chars > max ? '✗ too long' : bytes > max ? '~ ok in characters, over in bytes: watch Apple\'s counter' : '✓';
  if (chars > max) failed++;
  console.log(`${status.padEnd(60)} ${field.padEnd(16)} ${String(chars).padStart(4)} chars / ${String(bytes).padStart(4)} bytes (max ${max})`);
}

// Keyword lists: no spaces after commas, no word repeated from the name or subtitle.
for (const lang of ['en', 'fr', 'ar']) {
  const get = (name) => (text.match(new RegExp(`<!-- field:${lang}\\.${name} max:\\d+ -->\\s*\`\`\`\\n([\\s\\S]*?)\\n\`\`\``)) ?? [])[1] ?? '';
  const keywords = get('keywords');
  if (/, /.test(keywords)) {
    failed++;
    console.log(`✗ ${lang}.keywords: a space after a comma wastes a character`);
  }
  const taken = new Set(`${get('name')} ${get('subtitle')}`.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean));
  const repeated = keywords.toLowerCase().split(',').flatMap((k) => k.split(' ')).filter((w) => taken.has(w));
  if (repeated.length) console.log(`~ ${lang}.keywords repeat the name/subtitle (no ranking gain): ${repeated.join(', ')}`);
}

process.exit(failed ? 1 : 0);

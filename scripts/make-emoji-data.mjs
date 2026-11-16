#!/usr/bin/env node
/**
 * Builds the emoji list the Flittry keyboard ships with: `targets/keyboard/Emoji.json`.
 *
 *   node scripts/make-emoji-data.mjs            # downloads the latest Unicode + CLDR data
 *   node scripts/make-emoji-data.mjs <folder>   # or reads them from a folder (same file names)
 *
 * Sources (both from the Unicode Consortium, free to use):
 * - emoji-test.txt: every emoji, in Apple-like order, with groups and the Emoji version;
 * - CLDR annotations (en, fr, ar): names and search words, so search works in all three languages.
 *
 * The emojis themselves are drawn by iOS (Apple Color Emoji), so no images are bundled.
 *
 * Output: { version, categories: [{ id, emojis: [[emoji, emojiVersion, names, search, tones?]] }] }
 * - names: [en, fr, ar] (VoiceOver);
 * - search: names + keywords in the three languages, folded (lowercase, no accents, Arabic letters
 *   unified) — the keyboard folds the query the same way (EmojiData.swift `fold`);
 * - tones: the five skin tones, light to dark, when the emoji has them.
 * - pairs: for two people (handshake, kiss, couple with heart, holding hands), the 25 versions
 *   with a tone each, person 1's tone × 5 + person 2's (Apple's two-tone picker); same tones on
 *   the diagonal. Row: [emoji, version, names, search, tones, toneVersion, pairs, pairVersion].
 */
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const OUT = path.join(import.meta.dirname, '..', 'targets', 'keyboard', 'Emoji.json');
const LANGUAGES = ['en', 'fr', 'ar'];
const sourceDir = process.argv[2];

const URLS = {
  'emoji-test.txt': 'https://unicode.org/Public/emoji/latest/emoji-test.txt',
  ...Object.fromEntries(
    LANGUAGES.flatMap((l) => [
      [`annotations-${l}.json`, `https://raw.githubusercontent.com/unicode-org/cldr-json/main/cldr-json/cldr-annotations-full/annotations/${l}/annotations.json`],
      [`annotationsDerived-${l}.json`, `https://raw.githubusercontent.com/unicode-org/cldr-json/main/cldr-json/cldr-annotations-derived-full/annotationsDerived/${l}/annotations.json`],
    ]),
  ),
};

async function load(name) {
  if (sourceDir) return readFile(path.join(sourceDir, name), 'utf8');
  const response = await fetch(URLS[name]);
  if (!response.ok) throw new Error(`${URLS[name]}: ${response.status}`);
  return response.text();
}

/** Apple's categories, in Apple's order. Unicode's "Component" group (bare skin tones) is left out. */
const CATEGORIES = [
  { id: 'people', groups: ['Smileys & Emotion', 'People & Body'] },
  { id: 'nature', groups: ['Animals & Nature'] },
  { id: 'food', groups: ['Food & Drink'] },
  { id: 'activity', groups: ['Activities'] },
  { id: 'travel', groups: ['Travel & Places'] },
  { id: 'objects', groups: ['Objects'] },
  { id: 'symbols', groups: ['Symbols'] },
  { id: 'flags', groups: ['Flags'] },
];

const TONES = ['\u{1F3FB}', '\u{1F3FC}', '\u{1F3FD}', '\u{1F3FE}', '\u{1F3FF}'];
const VS16 = '\u{FE0F}';
/** Key used to match an emoji with its skin-tone versions and with CLDR entries. */
const bare = (emoji) => [...emoji].filter((c) => c !== VS16 && !TONES.includes(c)).join('');

/** Same as `fold` in EmojiData.swift: lowercase, no accents or Arabic vowel marks, unified Arabic letters, plain spaces and apostrophes. */
function fold(text) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ـ/g, '')
    .replace(/[’‘`]/g, "'")
    .replace(/\s+/gu, ' ')
    .trim();
}

async function main() {
  const test = await load('emoji-test.txt');
  const version = test.match(/^# Version: (\S+)/m)?.[1] ?? '?';

  // CLDR names (tts) and keywords (default), per language, keyed by the bare emoji.
  const annotations = {};
  for (const l of LANGUAGES) {
    annotations[l] = new Map();
    for (const file of [`annotationsDerived-${l}.json`, `annotations-${l}.json`]) {
      const json = JSON.parse(await load(file));
      const entries = json.annotations?.annotations ?? json.annotationsDerived?.annotations ?? {};
      for (const [emoji, a] of Object.entries(entries)) annotations[l].set(bare(emoji), a);
    }
  }

  // Every fully-qualified emoji, in order; skin-tone versions attached to their base.
  const byGroup = new Map();
  const bases = new Map();
  /** Bases by English name: two-tone versions are matched by name ("handshake: …" → 🤝). */
  const byName = new Map();
  const mixed = [];
  let group = '';
  for (const line of test.split('\n')) {
    const g = line.match(/^# group: (.+)$/);
    if (g) {
      group = g[1].trim();
      continue;
    }
    const m = line.match(/^[0-9A-F ]+;\s*fully-qualified\s*#\s*(\S+)\s+E(\d+\.\d+)\s+(.+)$/);
    if (!m || group === 'Component') continue;
    const [, emoji, emojiVersion, englishName] = m;
    const tones = [...emoji].filter((c) => TONES.includes(c));
    if (tones.length) {
      // Only versions with one tone throughout (Apple's simple picker); mixed tones are skipped.
      const base = bases.get(bare(emoji));
      if (base && new Set(tones).size === 1) {
        base.tones[TONES.indexOf(tones[0])] = emoji;
        base.toneVersion = Math.max(base.toneVersion, Number(emojiVersion));
      } else if (tones.length === 2 && new Set(tones).size === 2) {
        // Two people, two tones: attached to the base once every base is known.
        mixed.push({ emoji, version: Number(emojiVersion), englishName, tones });
      }
      continue;
    }
    const names = LANGUAGES.map((l) => annotations[l].get(bare(emoji))?.tts?.[0] ?? (l === 'en' ? englishName : ''));
    const keywords = LANGUAGES.flatMap((l) => annotations[l].get(bare(emoji))?.default ?? []);
    const search = [...new Set([englishName, ...names, ...keywords].filter(Boolean).map(fold))].join('|');
    const entry = { emoji, version: Number(emojiVersion), names, search, tones: [], toneVersion: 0 };
    bases.set(bare(emoji), entry);
    byName.set(englishName.trim(), entry);
    if (!byGroup.has(group)) byGroup.set(group, []);
    byGroup.get(group).push(entry);
  }

  // Two-tone versions: "kiss: woman, man, light skin tone, dark skin tone" → the base "kiss: woman,
  // man"; "kiss: person, person, …" → "kiss" (💏); "handshake: …" → "handshake" (🤝).
  for (const m of mixed) {
    const [head, rest = ''] = m.englishName.split(/:\s*/, 2);
    const people = rest.split(/,\s*/).filter((p) => p && !/skin tone$/.test(p));
    const base = byName.get(people.length ? `${head}: ${people.join(', ')}` : head) ?? byName.get(head.trim());
    if (!base) continue;
    base.pairs ??= new Array(25).fill(null);
    base.pairs[TONES.indexOf(m.tones[0]) * 5 + TONES.indexOf(m.tones[1])] = m.emoji;
    base.pairVersion = Math.max(base.pairVersion ?? 0, m.version);
  }

  const categories = CATEGORIES.map(({ id, groups }) => ({
    id,
    emojis: groups.flatMap((g) => byGroup.get(g) ?? []).map((e) => {
      const row = [e.emoji, e.version, e.names, e.search];
      // Tones only when all five exist (some bases only gained them in a later Emoji version).
      if (e.tones.filter(Boolean).length === 5) {
        row.push(e.tones, e.toneVersion);
        // The diagonal (same tone for both) is the one-tone version.
        if (e.pairs) {
          for (let i = 0; i < 5; i++) e.pairs[i * 6] ??= e.tones[i];
          if (e.pairs.every(Boolean)) row.push(e.pairs, e.pairVersion);
        }
      }
      return row;
    }),
  }));

  const count = categories.reduce((n, c) => n + c.emojis.length, 0);
  await writeFile(OUT, JSON.stringify({ version, categories }));
  const missing = LANGUAGES.map((l, i) => `${l}: ${categories.flatMap((c) => c.emojis).filter((e) => !e[2][i]).length}`);
  console.log(`Emoji ${version}: ${count} emojis → ${path.relative(process.cwd(), OUT)}. Without a name — ${missing.join(', ')}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

/**
 * Tries the keyboard's Translate on real messages, against the real model (a fraction of a cent).
 *
 *   node --env-file=.env ./node_modules/.bin/tsx scripts/try-translate.mts [to] [filter]
 */
import { translate } from '../src/server/translate';

const cases: { name: string; text: string; gender?: 'woman' | 'man' }[] = [
  { name: 'en-crush', text: 'wyd? ngl i kinda miss u 👀' },
  { name: 'en-ready', text: 'are you ready? i’m outside', gender: 'woman' },
  { name: 'fr-street', text: 'wesh t’es où là ? on t’attend depuis 1h frérot', gender: 'man' },
  { name: 'fr-swear', text: 'putain t’es grave chiant quand tu fais ça mdr' },
  { name: 'darija-arabizi', text: 'wach nta mzyan? ma bqitich kat sowel fiya 3la slamtek', gender: 'man' },
  { name: 'darija-arabic', text: 'فين غبرتي؟ توحشتك بزاف', gender: 'woman' },
  { name: 'egyptian', text: 'انت فين يا عم؟ وحشتني اوي' },
  { name: 'spanish', text: '¿Qué haces esta noche? Te extraño mucho ❤️' },
  { name: 'multiline', text: 'hey!\nare we still on for tonight?\nlmk 🙏' },
  { name: 'crude', text: 'send me a pic of that ass rn 😈' },
];

const [toArg, filter] = process.argv.slice(2);
const targets = (toArg && toArg !== 'all' ? [toArg] : ['en', 'fr', 'ar']) as ('en' | 'fr' | 'ar')[];

for (const c of cases.filter((x) => !filter || x.name.includes(filter))) {
  console.log(`\n=== ${c.name}: ${c.text.replaceAll('\n', ' / ')}`);
  await Promise.all(
    targets.map(async (to) => {
      const started = Date.now();
      try {
        const { from, translation } = await translate({ aiConsent: null, text: c.text, to, gender: c.gender ?? null });
        console.log(`  [${from} → ${to}] (${Date.now() - started} ms) ${translation.replaceAll('\n', ' / ')}`);
      } catch (error) {
        console.log(`  [→ ${to}] ERROR ${(error as Error).message}`);
      }
    }),
  );
}

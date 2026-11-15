/**
 * Tries the keyboard's Shorten and Expand on real messages, against the real model.
 *
 *   node --env-file=.env ./node_modules/.bin/tsx scripts/try-text-tools.mts [shorten|expand|all] [filter]
 */
import { runTextTool, type TextTool } from '../src/server/textTools';

const cases: { name: string; text: string; gender?: 'woman' | 'man' }[] = [
  { name: 'en-long', text: 'hey so i just wanted to say that i’m really sorry about yesterday, i didn’t mean to snap at you like that, i was just super stressed with work and everything and i know that’s not an excuse but yeah i’m sorry and i hope we can talk tonight if you’re free' },
  { name: 'en-short', text: 'free tonight? 👀' },
  { name: 'fr', text: 'désolée je suis en retard, j’arrive dans 10 min', gender: 'woman' },
  { name: 'darija', text: 'sma7 lia 3la lbare7, kont mchghoul bzaf', gender: 'man' },
  { name: 'ar', text: 'شكرا على الهدية، أعجبتني كثيرا' },
  { name: 'work', text: 'Hi, I won’t be able to make the meeting tomorrow at 10. Can we move it to Thursday?' },
];

const [actionArg, filter] = process.argv.slice(2);
const actions = (actionArg && actionArg !== 'all' ? [actionArg] : ['shorten', 'expand']) as TextTool[];
for (const c of cases.filter((x) => !filter || x.name.includes(filter))) {
  console.log(`\n=== ${c.name} (${Array.from(c.text).length}): ${c.text}`);
  for (const action of actions) {
    const started = Date.now();
    try {
      const { text } = await runTextTool({ aiConsent: null, action, text: c.text, gender: c.gender ?? null });
      console.log(`  [${action}] (${Date.now() - started} ms, ${Array.from(text).length} chars) ${text}`);
    } catch (error) {
      console.log(`  [${action}] ERROR ${(error as Error).message}`);
    }
  }
}

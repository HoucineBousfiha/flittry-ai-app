/**
 * Tries Chat Memory's "which conversation" decision and the replies on real cases, against the
 * real model (about a cent). Not a test: for reading the answers and tuning the prompt.
 *
 *   node --env-file=.env ./node_modules/.bin/tsx scripts/try-chat-memory.mts [case filter]
 */
import type { ChatMemory } from '../src/server/replies';
import { writeReplies, type ReplyProfile } from '../src/server/replies';

const profile: ReplyProfile = {
  gender: 'woman',
  isAdult: true,
  writingLanguages: ['en', 'fr', 'ar'],
  textingStyle: { laugh: 'haha', emojis: true, length: 'short', vibe: 'chaotic' },
  spiceLevel: 'teasing',
  appLanguage: 'en',
};

const min = 60;
/** Three chats going at once: a new match (English), mom (Darija in Arabizi), the boss. */
const memory: ChatMemory = {
  chats: [
    {
      summary: 'New Hinge match, a man, playful English, second day of texting. Teasing about pizza toppings; he suggested drinks, she said only if he picks the place.',
      turns: [
        { who: 'them', text: 'ok pineapple on pizza, yes or no. this decides everything', ago: 40 * min },
        { who: 'me', text: 'yes and i will not be taking questions', ago: 38 * min },
        { who: 'them', text: 'wow. ok drinks this week so i can change your mind?', ago: 6 * min },
        { who: 'me', text: 'only if u pick the place 😌', ago: 5 * min },
      ],
    },
    {
      summary: 'Her mom, Moroccan Darija in Arabizi, warm family chat, asking if she comes for dinner Friday.',
      turns: [
        { who: 'them', text: 'wach ghadi tji l3cha nhar jem3a a benti?', ago: 3 * 3600 },
        { who: 'me', text: 'ah a mama inchallah ghadi nji 🤍', ago: 3 * 3600 - 60 },
      ],
    },
    {
      summary: 'Her manager, professional English, about the quarterly report due Thursday.',
      turns: [{ who: 'them', text: 'Can you share the Q3 draft by Thursday?', ago: 26 * 3600 }],
    },
  ],
};

const cases: { name: string; message: string; expect: string }[] = [
  { name: 'follow-up-match', message: 'deal. thursday 8pm, there’s a rooftop bar near the station', expect: '0 (the match)' },
  { name: 'follow-up-mom', message: 'wakha a benti, ghadi nwjed lik tajine', expect: '1 (mom)' },
  { name: 'boss-reminder', message: 'Hi, just checking in on the Q3 draft, still on track for tomorrow?', expect: '2 (boss)' },
  { name: 'new-person', message: 'heyy it’s Lina from yoga!! are you coming saturday?', expect: '-1 (new)' },
  { name: 'ambiguous', message: 'lol ok', expect: '-1 or 0 (unsure)' },
];

const only = process.argv[2];
for (const c of cases.filter((c) => !only || c.name.includes(only))) {
  const started = Date.now();
  try {
    const r = await writeReplies({ aiConsent: null, mood: 'playful', message: c.message, memory }, profile);
    console.log(`\n=== ${c.name}  (${Date.now() - started} ms)  expected ${c.expect}  → index ${r.chat?.index}`);
    console.log(`moment: ${r.read?.moment}`);
    r.replies.forEach((reply, i) => console.log(`  ${i + 1}. ${reply}`));
    console.log(`summary: ${r.chat?.summary}`);
  } catch (error) {
    console.log(`\n=== ${c.name}: ${error instanceof Error ? error.message : error}`);
  }
}

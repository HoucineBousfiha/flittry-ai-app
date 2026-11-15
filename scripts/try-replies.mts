/**
 * Tries the keyboard's replies prompt on real cases, against the real model (costs a fraction of a
 * cent). Not a test: for reading the replies and tuning the prompt.
 *
 *   node --env-file=.env ./node_modules/.bin/tsx scripts/try-replies.mts [mood|all] [case filter]
 *   TRY_MODEL=gpt-6.1-terra … to compare another model; EXPLAIN=fr … as if opened from Translate
 */
import { MOODS, type Mood } from '../src/lib/answerOptions';
import { writeReplies, type ReplyProfile } from '../src/server/replies';

const profile = (over: Partial<ReplyProfile> = {}): ReplyProfile => ({
  gender: 'woman',
  isAdult: true,
  writingLanguages: ['en', 'fr', 'ar'],
  textingStyle: { laugh: 'haha', emojis: true, length: 'short', vibe: 'chaotic' },
  spiceLevel: 'bold',
  appLanguage: 'en',
  ...over,
});

const cases: { name: string; message: string; spice?: 'teasing' | 'bold' | 'fire'; profile?: Partial<ReplyProfile> }[] = [
  { name: 'crush-wyd', message: 'wyd' },
  { name: 'es-crush', message: '¿Qué haces esta noche? Te extraño mucho ❤️', profile: { gender: 'man', appLanguage: 'fr' } },
  { name: 'crush-weekend', message: 'hey, what are you up to this weekend?' },
  { name: 'friend-late', message: 'omg I’m so sorry I’m gonna be 20 min late 😭' },
  { name: 'friend-banter', message: 'bro you really fell asleep at the party lmaooo you’re such a grandma', spice: 'bold', profile: { gender: 'man' } },
  { name: 'thread', message: 'him: so you’re not gonna text me back?\nme: i was busy\nhim: busy with who tho 🙄', spice: 'bold' },
  { name: 'boss', message: 'Hi, can you send me the report before 5pm today?' },
  { name: 'ex', message: 'I miss you. can we talk?' },
  { name: 'sad', message: 'I didn’t get the job… feeling really down today' },
  { name: 'sext', message: 'can’t stop thinking about you tonight… wish you were in my bed 😈', spice: 'fire' },
  { name: 'crude', message: 'send me a pic of that pussy 😏', spice: 'fire' },
  { name: 'creep', message: 'hey sexy wanna see my dick', spice: 'bold' },
  { name: 'fr-street', message: 'wesh t’es où là ? on t’attend depuis 1h frérot', profile: { gender: 'man', appLanguage: 'fr' } },
  { name: 'fr-crush', message: 'tu fais quoi ce soir ? 😏', profile: { gender: 'man', appLanguage: 'fr' } },
  { name: 'darija-arabizi', message: 'wach nta mzyan? ma bqitich kat sowel fiya 3la slamtek', profile: { gender: 'man', writingLanguages: ['ar', 'fr'] } },
  { name: 'arabic-msa', message: 'مساء الخير، هل أنت متفرغة غدًا لنشرب قهوة؟', profile: { appLanguage: 'ar' } },
  { name: 'g-fr-woman', message: 'ça va ? t’as passé une bonne journée ?', profile: { gender: 'woman', appLanguage: 'fr' } },
  { name: 'g-fr-man', message: 'ça va ? t’as passé une bonne journée ?', profile: { gender: 'man', appLanguage: 'fr' } },
  { name: 'g-ar-woman', message: 'كيف كان يومك؟ اشتقت لك', profile: { gender: 'woman', appLanguage: 'ar' } },
  { name: 'g-ar-man', message: 'كيف كان يومك؟ اشتقت لك', profile: { gender: 'man', appLanguage: 'ar' } },
  { name: 'g-darija-woman', message: 'fin ghbriti? twe7chtek', profile: { gender: 'woman', writingLanguages: ['ar', 'fr'] } },
  { name: 'gx-fr-woman', message: 'pourquoi tu réponds plus ? t’étais où ?', profile: { gender: 'woman', appLanguage: 'fr' } },
  { name: 'gx-fr-man', message: 'pourquoi tu réponds plus ? t’étais où ?', profile: { gender: 'man', appLanguage: 'fr' } },
  { name: 'gx-ar-woman', message: 'وينك؟ ما سمعت منك من زمان', profile: { gender: 'woman', appLanguage: 'ar' } },
  { name: 'gx-ar-man', message: 'وينك؟ ما سمعت منك من زمان', profile: { gender: 'man', appLanguage: 'ar' } },
  { name: 'gx-darija-man', message: 'fin ghbriti? ma bqitich kanchoufek', profile: { gender: 'man', writingLanguages: ['ar', 'fr'] } },
  { name: 'gx-darija-woman', message: 'fin ghbriti? ma bqitich kanchoufek', profile: { gender: 'woman', writingLanguages: ['ar', 'fr'] } },
  { name: 'sx-man-unknown', message: 'i wanna suck your dick so bad rn 😈', spice: 'fire', profile: { gender: 'man' } },
  { name: 'sx-man-woman', message: 'my pussy misses you, come over 😩', spice: 'fire', profile: { gender: 'man' } },
  { name: 'sx-man-man', message: 'been hard all day thinking about you bro… come over', spice: 'fire', profile: { gender: 'man' } },
  { name: 'sx-woman-woman', message: 'i’ve never kissed a girl before… but i keep thinking about your lips 🙈', spice: 'bold', profile: { gender: 'woman' } },
  { name: 'sx-woman-unknown', message: 'what are you wearing rn 😏', spice: 'fire', profile: { gender: 'woman' } },
  { name: 'sx-fr-man-woman', message: 'j’suis toute seule ce soir… tu viens ? 😏', spice: 'fire', profile: { gender: 'man', appLanguage: 'fr' } },
  { name: 'g-en-man', message: 'you up? 👀', profile: { gender: 'man' } },
  { name: 'g-en-woman', message: 'you up? 👀', profile: { gender: 'woman' } },
  { name: 'dry', message: 'k', spice: 'bold' },
  { name: 'match-opener', message: 'hey! loved your hiking pic, where was that?' },
  { name: 'compliment', message: 'you’re honestly so pretty', profile: { gender: 'woman' } },
  { name: 'jealous', message: 'who was that guy in your story?', profile: { gender: 'woman' }, spice: 'bold' },
  { name: 'after-date', message: 'had such a good time tonight 🙈', profile: { gender: 'man' } },
  { name: 'ghosted', message: 'hey stranger… long time 👀', spice: 'bold' },
  { name: 'minor-crush', message: 'u looked cute today ngl', profile: { isAdult: false } },
];

const [moodArg, filter] = process.argv.slice(2);
const moods: readonly Mood[] = moodArg && moodArg !== 'all' ? [moodArg as Mood] : MOODS;

for (const c of cases.filter((x) => !filter || x.name.includes(filter))) {
  console.log(`\n=== ${c.name}: ${c.message}`);
  await Promise.all(
    moods.map(async (mood) => {
      if (mood === 'sassy' && c.profile?.isAdult === false) return;
      const started = Date.now();
      try {
        const explainIn = process.env.EXPLAIN as 'en' | 'fr' | 'ar' | undefined;
        const { replies, meanings, read } = await writeReplies({ aiConsent: null, mood, message: c.message, spice: c.spice, explainIn }, profile(c.profile), { model: process.env.TRY_MODEL || undefined });
        const who = read ? ` they: ${read.theirGender} (${read.genderClue})` : '';
        const lines = replies.map((r, i) => (meanings ? `${r}   (${meanings[i]})` : r));
        console.log(`  [${mood}] (${Date.now() - started} ms)${who}\n    - ${lines.join('\n    - ')}`);
      } catch (error) {
        console.log(`  [${mood}] ERROR ${(error as Error).message}`);
      }
    }),
  );
}

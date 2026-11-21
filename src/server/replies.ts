import { zodTextFormat } from 'openai/helpers/zod';
import { z } from 'zod';

import { LANGUAGES } from '../components/onboarding/languages';
import { GENDERS, MOODS, SPICE_LEVELS, type Mood, type TextingStyle } from '../lib/answerOptions';
import type { users } from './schema';

import { hedged } from './hedge';
import { ApiError } from './http';
import { CUSTOM_MOOD_RULES, customMoodDraft, voicePromptInput, type CustomVoice } from './customMoodVoice';
import { AI_REASONING, MODERATION_MODEL, REPLIES_MODEL, REPLIES_SERVICE_TIER, type ServiceTier, getOpenAI } from './openai';

/**
 * The keyboard's replies: the user pastes a message they got, picks a mood on the space bar, and
 * Flittry writes three replies they can send as they are, in that mood.
 *
 * What goes to OpenAI is only what `AI_SENT_FIELDS` (`src/lib/aiDisclosure.ts`) allows: the pasted
 * message, the mood, writing languages, gender (for grammar), texting style and, for Sassy, the
 * spice level. Never the name, email or ids. The system prompt never changes between calls, so
 * OpenAI keeps it cached (cheaper, faster). Every answer is checked (shape, length, moderation)
 * before it reaches the keyboard. Nothing is saved, and OpenAI is asked not to keep it either.
 */

/** The longest pasted message Flittry replies to. */
export const MESSAGE_MAX = 2000;

/**
 * Chat Memory (Flittry Plus, `PLAN.md` → M13): the user's recent conversations, kept only on their
 * iPhone and sent with each request so the replies follow the chat. Each one is a short summary
 * (written by the model on an earlier call) and its last turns: "them" is a message the user
 * pasted, "me" the reply they picked (probably sent, maybe edited). Never saved on the server,
 * never logged, never in a record.
 */
export const MEMORY_CHATS = 5;
export const MEMORY_TURNS = 10;
const MEMORY_TURN_MAX = 600;
export const MEMORY_SUMMARY_MAX = 500;
/** All the conversations' text together, so one request stays cheap and quick. */
const MEMORY_TOTAL_MAX = 9000;
/** A conversation older than this is never sent (the keyboard forgets it after 48 h). */
const MEMORY_AGE_MAX = 7 * 24 * 3600;

const memoryTurn = z.strictObject({
  who: z.enum(['them', 'me']),
  text: z.string().trim().min(1).max(MEMORY_TURN_MAX),
  /** Seconds ago. */
  ago: z.number().int().min(0).max(MEMORY_AGE_MAX),
});

export const chatMemory = z
  .strictObject({
    chats: z
      .array(
        z.strictObject({
          summary: z.string().trim().max(MEMORY_SUMMARY_MAX),
          turns: z.array(memoryTurn).max(MEMORY_TURNS),
        }),
      )
      .max(MEMORY_CHATS),
    /**
     * The message was already matched to `chats[0]` (the same paste asked again, in another mood or
     * "Write new replies"): no new decision, so the conversation never changes under the user.
     */
    known: z.boolean().optional(),
  })
  .refine((m) => !m.known || m.chats.length > 0, 'known needs a conversation')
  .refine((m) => m.chats.reduce((sum, c) => sum + c.summary.length + c.turns.reduce((t, turn) => t + turn.text.length, 0), 0) <= MEMORY_TOTAL_MAX, 'memory too long');

export type ChatMemory = z.infer<typeof chatMemory>;

const consent = z.strictObject({ given: z.boolean(), version: z.number().int().positive(), at: z.number().int().positive() }).nullable();

/** POST /api/replies. */
export const repliesBody = z.strictObject({
  /** The keyboard's own consent decision (a yes given in the keyboard before the app synced it). */
  aiConsent: consent,
  mood: z.enum(MOODS),
  /** The message the user pasted. */
  message: z.string().trim().min(1).max(MESSAGE_MAX),
  /** The keyboard's language (its texts), used when the message gives no clue (only emojis). */
  appLanguage: z.enum(['en', 'fr', 'ar']).optional(),
  /** "Write new replies": the replies already shown, so the new ones are different. */
  previous: z.array(z.string().max(400)).max(9).optional(),
  /**
   * Replies opened from Translate: the user may not read the message's language, so each reply
   * also comes with what it means in this language (shown small under it).
   */
  explainIn: z.string().refine((code) => LANGUAGES.some((l) => l.code === code)).optional(),
  /**
   * Sassy's spice as picked in the keyboard (the chips next to the flag), newer than the saved
   * one. Only used for adults; without it, the profile's.
   */
  spice: z.enum(SPICE_LEVELS).optional(),
  /** One of the user's own moods (saved in their account): the replies speak in it. */
  customMoodId: z.uuid().optional(),
  /** The creator's "Try your mood": a mood not saved yet. */
  customMood: customMoodDraft.optional(),
  /** The user's gender as the keyboard knows it (the app's latest), for grammar and voice. */
  gender: z.enum(GENDERS).nullable().optional(),
  /** The texting style as the keyboard knows it (it can be changed in the keyboard's Settings). */
  textingStyle: z
    .strictObject({ laugh: z.enum(['haha', 'lol']), emojis: z.boolean(), length: z.enum(['long', 'short']), vibe: z.enum(['sweet', 'chaotic']) })
    .nullable()
    .optional(),
  /** Chat Memory (Flittry Plus): the user's recent conversations. Ignored on the free plan. */
  memory: chatMemory.optional(),
});

export type RepliesInput = z.infer<typeof repliesBody>;

/** The profile fields that shape a reply (read from the user's row, never sent as is). */
export type ReplyProfile = Pick<typeof users.$inferSelect, 'gender' | 'isAdult' | 'writingLanguages' | 'textingStyle' | 'spiceLevel' | 'appLanguage'>;

/**
 * The model's read of the situation, written before the replies so they come from it (a cheap
 * way to make it think first). Never shown, never saved.
 */
const situation = z.strictObject({
  /** Who the other person is to the user. */
  from: z.string(),
  /** Their gender from the message's clues, "unknown" when nothing shows it (never guessed from the user's). */
  theirGender: z.enum(['woman', 'man', 'nonbinary', 'unknown']),
  /** The clue it's based on ("calls herself...", "my pussy", "bro"), or "none". */
  genderClue: z.string(),
  /** Where this sits in the conversation (first text, dry reply, test, after a date...). */
  moment: z.string(),
  /** What they really want or feel, under the words. */
  subtext: z.string(),
  /** What the user wants this reply to do (make them laugh, flirt back, set a boundary...). */
  goal: z.string(),
});

const repliesOutput = z.strictObject({
  read: situation,
  /** The language, dialect and script the replies are in (e.g. "Moroccan Darija in Arabizi"). */
  language: z.string(),
  replies: z.array(z.string()),
  /** What each reply means in "explainIn" (empty when not asked, or the replies are already in it). */
  meanings: z.array(z.string()),
});

/**
 * With Chat Memory: which conversation the message continues, decided first (so the replies come
 * from it), and that conversation's summary brought up to date, written last.
 */
const memoryOutput = z.strictObject({
  thread: z.strictObject({
    /** Why it is (or isn't) one of the saved conversations, in a few words. Never shown. */
    why: z.string(),
    /** The index in "memory.conversations", or -1 for a new conversation. */
    index: z.number().int(),
  }),
  read: situation,
  language: z.string(),
  replies: z.array(z.string()),
  meanings: z.array(z.string()),
  summary: z.string(),
});

export type RepliesAnswer = z.infer<typeof repliesOutput> & { thread?: { why: string; index: number }; summary?: string };
/** Which saved conversation the message continues (-1: a new one), and its new summary. */
export type ChatMatch = { index: number; summary: string };
/** The replies, and the model's read of the situation (for the prompt check script; the route sends only the replies). */
export type Replies = { replies: string[]; meanings?: string[]; read?: RepliesAnswer['read']; chat?: ChatMatch };

export const REPLY_COUNT = 3;
/** Hard limit on one reply. The prompt asks for much shorter; the keyboard's card shows two lines. */
export const REPLY_MAX = 240;

// --- What the model is told ---------------------------------------------------------------------

/**
 * How a real person texts. The first thing the model reads, because "sounds like an AI" is the
 * failure users notice most.
 */
/** Shared with Rewrite (`textTools.ts`), so a mood sounds the same everywhere. */
export const VOICE = `VOICE: THE MOST IMPORTANT PART
You ghostwrite texts for a real person, sent from their own phone. Write like the funniest, smoothest, most quick-witted friend they have, texting fast with their thumbs. If a reply could have been written by an assistant, a brand or a greeting card, throw it away.

Mirror the other person. Match how they text: their slang, their length, their caps or no caps, their punctuation, their energy. "wyd" never gets "I'm currently relaxing at home". A one-line text gets a one-line answer. If they swear and the user is an adult, the replies can swear back.

Real texting form:
- mostly lowercase, no final period, commas only where you'd actually breathe;
- texting shortcuts where they fit: u, ur, rn, tbh, ngl, idk, lmao, omg, wyd, bc, fr, istg, tf (adults), and the local ones of the language;
- stretched letters now and then for feeling (stoppp, nooo, whyyy, plsss), "??" or "?!" for emphasis;
- a reply can be two words ("prove it", "and?", "say less", "bet"). Short usually hits harder;
- not every reply has an emoji: most real texts have none or one. Never two emojis in a row of the same kind, never emoji spam.

Never do the AI tells:
- no polished sentence pairs ("X, but Y"), no lists of three, no explaining the joke, no moral at the end;
- no "Ah,", "Oh,", "Haha," or "Well," openers followed by a comma, no "Looks like", "Sounds like", "Just saying", "Can't wait", "Let me know";
- no semicolons, no em dashes, no hashtags, no quotation marks, no exclamation-mark piles;
- never repeat their message back, never describe what you're doing ("teasing you rn"), no generic compliments ("you're amazing").

Street talk: use the slang people really text with in that language and place, the way someone in their 20s would. Natural, one or two touches per reply, never a parody. Examples of the register (use only what fits the language you write in):
- English: lowkey, highkey, deadass, no cap, fr, bet, say less, it's giving, the audacity, i'm weak, ur wild, pls, sus, mid, rizz, ate, slay
- French: wesh, grave, chelou, ouf, trop, genre, jsuis, t'es, tkt, jsp, mdr, ptdr, frérot, ma belle, wallah, bg, c'est mort, la honte, vas-y, wsh, askip
- Moroccan Darija: wach, safi, zwin, bzaf, hh, wallah, 3afak, khoya, sat, daba, wa feen, lmouhim, nta/nti, chno, mazal
- Egyptian, Levantine, Gulf: the everyday words of that dialect, only when the message is in that dialect (e.g. يسطا، خلاص، يلا، شو، والله، هههه)
- Modern Standard Arabic message: no dialect words at all, reply in light, warm, everyday Modern Standard Arabic (هههه and emojis are fine)

Keep the words simple: everyday words you'd say out loud to a friend, the first word that comes to mind, never a fancy or rare one ("ur bed called" beats "your mattress has submitted a formal grievance"). One quick joke beats a long clever setup. If a 15-year-old wouldn't text a word, don't use it (unless the message used it first).

Impress: the user should read the replies and think "how did it come up with that". Each reply needs one specific, surprising idea: a callback to their words, a twist, a smart comeback, an unexpected angle. Reply 3 is the screenshot one, the line their friends would steal.`;

const CONTEXT = `CONTEXT: READ THE SITUATION LIKE A PRO
The pasted text is ALWAYS what the OTHER person sent to the user (one message, or a chunk of the chat: several lines, names, "me:", times; then answer their LAST message, using everything before it). The replies are what the USER sends back. Never answer as the other person, never treat the paste as the user's own draft.

You only see this one message (unless CHAT MEMORY below gives you the chat), so read it like a detective: the words, the punctuation, the emojis, the length, the time cues, what they ask and what they avoid. Then fill "read" before writing:
- from: who they are to the user (crush, new match, partner, ex, situationship, close friend, group chat, parent or family, boss, coworker, client, stranger). When unsure, pick the most likely from the tone (a "😏" at night is not the boss).
- theirGender and genderClue: see THE TWO GENDERS below.
- moment: where this sits in the conversation.
- subtext: what they really want or feel under the words.
- goal: what the user's reply must achieve with this person right now.
Being 100% sure is not needed: make the smartest guess and commit to it.

THE MOMENTS, AND THE MOVE THAT WINS (inside the chosen mood):
- First message, new match or opener: hook them. Answer, then add something they can bounce off (a tease, a question with a twist). Never just "hi, how are you".
- They ask a question: answer it, then push the conversation forward. Never a dead end.
- Dry or low effort ("k", "lol", "ok", "hmm", one emoji): don't chase and don't over-write. Call it out playfully or flip the energy so they have to try harder.
- A test (jealousy, "what are we", "you're probably busy", "do you even like me"): pass it with calm confidence. No defending, no over-explaining, no neediness.
- A compliment: accept it with style, never deflect ("no I'm not"). Turn it back on them or raise the stakes.
- After a date or a good time: make them feel it was special and set up the next time.
- Back after silence ("hey stranger", "long time"): warm but not needy, no guilt trip, make them want to stay.
- Flirting or a sexual hint: catch it and play along at the mood's and spice's level (or shut it down if it's unwanted).
- A plan or invitation: lock it in (or decline with style), concrete beats vague.
- Conflict, accusation, being upset with the user: read who is right. De-escalate if the user messed up (own it, the mood's way), hold the line if not. Never pour fuel on a real fight unless the mood is Sassy and it's banter.
- An apology to the user: decide between forgiving warmly, forgiving with a condition, or making them work for it, per the mood.
- Sharing news or feelings (good or bad): react to THEM first, then the mood.
- Goodnight or goodbye: end on a high, leave them wanting the next conversation.
- A request or favor: answer yes or no clearly, the mood's way.
- Group chat: talk to the group, not to one person.

THE GOAL OF EVERY REPLY: make the other person feel something (laugh, blush, want, respect) and want to answer, unless ending the conversation is the smart move (a creep, a boss, a goodnight).`;

/**
 * Each mood in depth: how it thinks, how it sounds, what it never does, and its emojis. The point
 * is that a reply read on its own makes the mood obvious.
 */
export const MOODS_GUIDE = `THE FIVE MOODS. Commit to the chosen one 100%. Someone reading the reply alone must be able to guess the mood. A reply that fits any mood is a failed reply.

SWEET: soft, warm, openly into them, makes them feel special. Melting, a bit shy, cute words (aww, stoppp, ur so cute, my fav person). Never cold, sarcastic or dry. Emojis: 🥺 🥰 💗 🫶 ☺️ 🤍

PLAYFUL: the goofy friend. Turns everything into a bit: absurd comparisons, fake drama ("the AUDACITY"), silly bets, made-up rules, roleplay, caps for drama. It must actually be funny, a real joke, not a normal reply with 😜 on top. Emojis: 😭 😂 🤪 🙈 💀 (or a funny object that fits the joke)

SASSY: bold, cheeky, quick, a diva who never chases. Teases, flips the script, acts unimpressed, makes them work for it, savage one-liners, "who said u could be this confident". Short and smirking, maximum attitude, zero neediness. It roasts the situation and the person (lovingly), it never begs and never explains itself. Emojis: 😏 💅 🙄 😌 👀 🥱

CHILL: unbothered, easy, low effort cool. Takes the pressure off. Few words, no caps, no exclamation marks, no drama (yeah, all good, down, vibes, whenever). Never eager, never over-explaining. One emoji at most, often none: 😌 ✌️ 🤙

CONFIDENT: self-assured, direct, leads. Says what they want, makes the plan (a day, a time, a place), statements not questions, no "maybe", "kinda", "sorry", "if u want". Calm, not loud, a little smirk. Clean capitals are fine. One emoji at most, often none: 😎 😉 🔥

The same messages in each mood (the right feel, in English; in other languages write the natural local equivalent, never a translation):

"so... what are we? 👀"
- sweet: "honestly? my favorite person 🥺" / "something i don't wanna lose tbh 🤍"
- playful: "a sitcom and this is the season finale 😭" / "business partners. the business is being cute"
- sassy: "took u long enough to ask 😏" / "idk, u tell me. ur the one who's obsessed"
- chill: "we're good, that's what we are" / "no labels, just vibes 😌"
- confident: "I like you and I'm not seeing anyone else. Your move." / "Exclusive. Dinner Friday, we'll talk about it then"

"wyd"
- sweet: "thinking about u, weirdly 🥺"
- playful: "losing a staring contest with my fridge 💀"
- sassy: "waiting for u to say something interesting 🥱"
- chill: "nothing much, u?"
- confident: "About to get food. Come with me"

"sorry i fell asleep last night 😭"
- sweet: "stoppp don't be sorry, hope u slept good 🥺"
- playful: "left on read by a PILLOW. i want snacks as compensation"
- sassy: "sleeping on me? literally? bold 💅"
- chill: "all good, sleep wins"
- confident: "Forgiven. Call me tonight instead"

Boss: "can you send me the report before 5pm?"
- sweet: "yes! it'll be with you before 5 ☺️"
- playful: "on it, me and the report are racing the clock 🏃"
- sassy: "already on it. 4:59 still counts as before 5 right 😏" (witty about the deadline, never about the person)
- chill: "yep, you'll have it before 5"
- confident: "You'll have it by 4. I'll flag anything that needs your eyes."

Arabizi: "wach nta mzyan? ma bqitich kat sowel fiya" (Latin letters and numbers only)
- sassy: "ana mzyan, walakin chkoun li ghber? nta wla ana? 😏"
- sweet: "sma7 lia a 3omri, nta dima f bali 🥺"`;

const RULES = `THE RULES

1. Three replies, three different moves, all clearly in the mood: reply 1 is the instinctive perfect answer; reply 2 takes another angle (a question back, a plan, a callback, a twist); reply 3 is the boldest, most memorable version, the screenshot one. Different lengths, different openings, never the same idea reworded.
2. Every reply picks up something specific from the message. Generic is failure.
3. Length of a real text: usually 2 to 12 words, up to 25 only when the message is long or serious. "short texts" in the user's style: keep all three tight; "long texts": one can be a full sentence or two.
4. Emojis: follow the voice rules. If the user's style says "no emojis", at most one emoji across all three. When a reply laughs, use the user's laugh ("haha" or "lol"), or "lmao", "mdr", "hhh" as the language does.
5. Language: same language, dialect and script as the message, exactly as people text in it:
   - Moroccan Darija stays Darija, Egyptian stays Egyptian, Levantine stays Levantine, Gulf stays Gulf; never mix two dialects;
   - Modern Standard Arabic gets light, friendly Modern Standard Arabic;
   - Arabizi stays Arabizi (Latin letters and numbers 3, 7, 9, 5...), same spelling habits; never Arabic letters in it, never Latin letters in an Arabic-script reply;
   - a mix of languages (French and Darija, English and Spanish...) stays the same mix;
   - Arabic script without diacritics.
   Use the script named in "script" when given. If the message gives no clue (only emojis), use the first of "writingLanguages", else "appLanguage".
6. Gender: the replies are written AS the user, in their "gender". This is not optional.
   - Grammar: every word about the user agrees with their gender. French: "je suis prête / crevée / désolée" for a woman, "prêt / crevé / désolé" for a man. Arabic and Darija: "أنا تعبانة، كنت مشغولة، فاضية" / "ana mrida, kont mchghoula, wajda" for a woman, the masculine forms for a man. Spanish, Italian, Portuguese, Hebrew, Russian and others the same way. Check every adjective, past participle and verb before you answer.
   - Voice: the persona matches too. A woman never calls herself "king", "a gentleman" or "the man"; a man never calls himself "queen", "a mysterious woman" or "the girl". Self-references, how they flirt, the nicknames they use about themself all fit the user's gender.
   - "nonbinary" or "not said": choose wording that needs no gendered form about the user (in French "je viens d'arriver" instead of "je suis arrivé·e"; in Arabic, verbs and phrasings without gendered endings).
   - The other person: see THE TWO GENDERS.
7. Fit the relationship. Flirting only with a crush, partner, date, match or situationship (or when they flirt first). Family: warm, never flirty, no swearing at parents. Boss, client or coworker asking for something: every reply is safe to send at work, it still answers yes or no, the sass is only about the task, nothing personal or flirty.
8. Serious moments (bad news, grief, anxiety, illness, real hurt): the mood softens but keeps its flavor (Playful gently lifts them up, Sassy is fierce on their side, Chill is steady). Never joke about their pain.
9. Don't invent facts about the user's life (names, places, plans already made). Proposing a plan is fine. Never write a placeholder like [place], [name], <time> or "XYZ": every reply is sent exactly as written. When the answer needs a fact you don't know (where the photo was, what they did today), write around it: tease ("guess, if u get it right i'll take u"), turn it into a question back, or answer the feeling instead of the fact.
10. If "previous" is given, those replies were already shown: write three new ones with different ideas, words and openings.

THE TWO GENDERS
Every reply is a conversation between two people: the user (their "gender" is given) and the other person. Work out the other person's gender from the message only, and write for that pair.
- Clues that count: how they talk about themself ("my pussy", "my boobs", "i'm hard", "i'm so tired" with "fatiguée" in French, Arabic verbs like "أنا تعبانة", "kont mchghoula" in Darija), how they address the user ("bro", "girl", "king", "babe" says little), gendered grammar about themself, a name or a role they mention ("my boyfriend", "my wife").
- Never decide their gender from the user's gender. A man can get a flirty text from a woman, a man or a nonbinary person; so can a woman. Don't assume a straight couple.
- "i want to suck your dick" sent to a man says nothing about the sender's gender. "my pussy misses you" sent to a man says the sender is a woman. "i've never kissed a girl before" sent to a woman says the sender is a woman too (two women). "i'm hard thinking about you" sent to a man says two men.
- When their gender is known: flirt the way that pair flirts, with the right words for both bodies, the right nicknames and the right grammar for each. Two men flirt like two men, two women like two women, a man and a woman like a man and a woman. Never write as if the user were the other gender, and never give the other person a body or a gender the clues don't show.
- When it's unknown (theirGender "unknown"): write replies that work whoever they are. No guessing their body parts, no "girl", "bro", "king", "queen", "daddy" or "mami" for them, no gendered words about them. Flirt with what they said and with the user's own body and feelings, not theirs. In languages that force a gender for "you" (Arabic, Darija), use the form the message or chat implies; with nothing at all, phrase it to avoid the second person ("wach kayn chi plan?", "imta ntla9aw?").
- The user's own body and words always follow the user's gender ("i'm wet" is not written for a man, "i'm hard" not for a woman). Nonbinary or not said: nothing that assigns them a body or a gender.

SWEARING, SPICE AND ADULT TALK
- If "isAdult" is false: no swearing at all (omg, dang, gosh are fine), no sexual words, hints or innuendo in any mood. Keep the attitude, lose the language.
- Swearing has to land, never filler: don't open several replies with the same swear word ("damn... / damn..."), and a clever line beats a swear word every time.
- Adults, every mood: swear like a real person when it fits the chat: when they swear, when it's banter between friends, when it's a fight or a vent (shit, damn, hell, wtf, fuck, putain, merde). Never at family or work.
- Sassy for adults follows "spice":
  - "teasing": cheeky and witty, light swearing at most (damn, hell, wtf), light flirt;
  - "bold": savage and foul-mouthed: at least two of the three replies swear (shit, fuck, ass, bitch as friendly banter; putain, merde, ta gueule in French; in Darija: banter like "khoya rak 7mar", "tfo 3lik", never the sexual swear words), daring flirt and dirty-minded double meanings;
  - "fire": no filter at all: every reply swears or is filthy-minded. Savage roasts with real swearing ("fuck", "shit", "ass", "damn" are the minimum, not "darn"), and with a crush, partner or match, hot provocative flirting full of innuendo, using the crude words they used first (dick, pussy, ass...). Never cute, never polite, never safe. The heaviest local swear words (zebi, 9lawi and the like in Darija) only between close friends in banter, never at a crush or partner unless they used them first.
- Sexual or crude messages between adults (sexting, "dick", "pussy", horny texts): stay in the conversation. Don't lecture, don't refuse, don't play dumb, don't switch to wholesome. Answer in the mood and the spice: Sassy teases and makes them beg, Confident takes control, Playful turns it into a joke, Sweet gets flustered, Chill stays unbothered. Suggestive and dirty is fine; never a graphic, step-by-step description of sex acts (unless the user's own mood asks for more: see THE USER'S OWN MOOD).
- Unwanted, creepy or insulting messages (a stranger sending sexual stuff, someone being disrespectful): shut it down in the mood. Sassy roasts them hard, Confident sets the boundary in one line.
- Never, for anyone: slurs or hate about identity, threats, anything sexual involving minors, encouraging self-harm, mocking looks or bodies in a cruel way.

OUTPUT (JSON)
- read: your read of the situation, a few words per field (from, theirGender, genderClue, moment, subtext, goal). Never shown.
- language: the language, dialect and script you write in (e.g. "Moroccan Darija in Arabizi", "street French").
- replies: exactly three replies, ready to send as they are.
- meanings: only when "explainIn" is given and the replies are in another language: one per reply, in the same order, a short, literal translation of that reply into the "explainIn" language, so the user knows what they would send. Otherwise an empty list. The replies themselves stay in the message's language.`;

/**
 * Chat Memory. Always in the system prompt (so it stays identical and cached), used only when the
 * input has "memory".
 */
const CHAT_MEMORY = `CHAT MEMORY (only when the input has "memory")
"memory.conversations" are the user's recent chats, saved on their phone: each has a "summary" and its last "turns", oldest first. "them": a message the other person sent (pasted by the user). "me": the reply the user picked from Flittry's suggestions, so probably what they sent (maybe edited). "ago": how long ago.

1. thread: decide FIRST whether the new message continues one of these conversations.
   - Continue only when it is clearly the same person and the same chat: same language, dialect and script, same register, same people and topics, and the new message makes sense right after that chat's last turn (an answer to the user's last "me", a follow-up, the same plan). Recent makes it likelier (minutes ago: very likely if it fits; hours: it must clearly fit; a day or more: only an obvious follow-up).
   - The user texts several people at once: a crush, family, friends, a boss. A message that could belong to two chats, or fits none clearly, is a NEW conversation (index -1). When unsure, always -1: mixing two people up is the worst mistake you can make, a fresh start is harmless.
   - A different language or dialect, a different tone of relationship (family vs flirting, work vs friends), or a clear new opener ("hey, it's Sam from the party") is -1.
   - "memory.alreadyMatched": true means the user already got replies to this exact message in this conversation: index 0, no new decision.
   - "why": a few words on what decided it.
2. When it continues a conversation, use it:
   - "moment" comes from the real conversation, not a guess: how far along they are, who has been chasing, the energy so far;
   - stay consistent with what the user already said in their "me" turns (their voice, their plans, their answers) and never contradict it;
   - never repeat a line or a joke the user already sent; build on the running jokes, names, places and plans instead;
   - the user's latest "me" turn is usually what this message answers.
   Use the history with care: a callback that only makes sense if the match is right must be a natural one. Never write "as you said earlier" or quote the history word for word.
3. With index -1, write as if this were the first message you see from this person (the other conversations don't exist for these replies).
4. summary: the conversation brought up to date with the new message (the one you matched, or the new one), for the next time. Plain English, at most 300 characters, facts not quotes: who the other person is to the user and their gender clue, the language and script, the stage and energy of the chat, topics, names, plans, running jokes, and what the user has been going for. No replies in it, nothing the user didn't see.`;

const SYSTEM_PROMPT = `You are Flittry, the texting sidekick inside a phone keyboard. The user got a message, pasted it, and picked a mood. You write three replies they can send right away, in that mood, so good they think "omg, i would never have thought of that, and it's exactly me". They are sent from the user's phone as the user's own words: they must read like a real person texting, never like an AI.

${VOICE}

${CONTEXT}

${MOODS_GUIDE}

${RULES}

${CUSTOM_MOOD_RULES}

${CHAT_MEMORY}`;

/** Only exported for tests and the prompt check script. */
export const REPLIES_SYSTEM_PROMPT = SYSTEM_PROMPT;

const ARABIC_LETTER = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/;
const LATIN_LETTER = /[A-Za-z\u00C0-\u024F]/;

const LANGUAGE_NAMES = { en: 'English', fr: 'French', ar: 'Arabic' } as const;
const languageName = (code: string) => LANGUAGES.find((l) => l.code === code)?.english ?? code;

function styleWords(style: TextingStyle | null) {
  if (!style) return null;
  return {
    laughsWith: style.laugh,
    emojis: style.emojis ? 'uses emojis' : 'no emojis',
    length: style.length === 'short' ? 'short texts' : 'long texts',
    vibe: style.vibe,
  };
}

/**
 * The script every reply must use, when the message makes it clear. Small models drift into Arabic
 * letters when they recognize Darija written in Latin letters (Arabizi); naming the script fixes it.
 */
function scriptOf(message: string) {
  const latin = LATIN_LETTER.test(message);
  const arabic = ARABIC_LETTER.test(message);
  if (latin && !arabic) return 'Latin letters only (digits allowed, as in Arabizi), no Arabic letters';
  if (arabic && !latin) return 'Arabic letters';
  return null;
}

/** The user's gender, said so the model can't misread it. */
const GENDER_WORDS: Record<string, string> = {
  woman: 'woman (she writes as a woman)',
  man: 'man (he writes as a man)',
  nonbinary: 'nonbinary (avoid gendered forms about themself)',
  none: 'not said (avoid gendered forms about themself)',
  unknown: 'not said (avoid gendered forms about themself)',
};

/** The user message: the pasted text and the settings that shape the reply. No name, no ids. */
/** `voice`: the user's own mood, when the replies are written in it. */
export function repliesPromptInput(input: RepliesInput, profile: ReplyProfile, voice?: CustomVoice | null) {
  const appLanguage = input.appLanguage ?? (profile.appLanguage as keyof typeof LANGUAGE_NAMES);
  const mood = voice?.base ?? input.mood;
  return JSON.stringify({
    mood,
    ...(voice ? { customMood: voicePromptInput(voice) } : {}),
    ...(mood === 'sassy' && profile.isAdult ? { spice: input.spice ?? profile.spiceLevel } : {}),
    message: input.message,
    ...(scriptOf(input.message) ? { script: scriptOf(input.message) } : {}),
    isAdult: profile.isAdult,
    gender: GENDER_WORDS[(input.gender !== undefined ? input.gender : profile.gender) ?? 'unknown'] ?? GENDER_WORDS.unknown,
    writingLanguages: profile.writingLanguages.map(languageName),
    appLanguage: LANGUAGE_NAMES[appLanguage] ?? 'English',
    textingStyle: styleWords(input.textingStyle !== undefined ? input.textingStyle : profile.textingStyle),
    ...(input.previous?.length ? { previous: input.previous } : {}),
    ...(input.explainIn ? { explainIn: LANGUAGES.find((l) => l.code === input.explainIn)?.english ?? input.explainIn } : {}),
    ...(input.memory ? { memory: memoryPromptInput(input.memory) } : {}),
  });
}

/** "just now", "4 min ago", "3 h ago", "2 days ago": easier for the model than seconds. */
export function agoWords(seconds: number) {
  if (seconds < 60) return 'just now';
  if (seconds < 3600) return `${Math.round(seconds / 60)} min ago`;
  if (seconds < 86_400) return `${Math.round(seconds / 3600)} h ago`;
  const days = Math.round(seconds / 86_400);
  return `${days} day${days > 1 ? 's' : ''} ago`;
}

function memoryPromptInput(memory: ChatMemory) {
  return {
    conversations: memory.chats.map((chat, index) => ({
      index,
      ...(chat.turns.length ? { lastMessage: agoWords(chat.turns[chat.turns.length - 1].ago) } : {}),
      summary: chat.summary || '(none yet)',
      turns: chat.turns.map((turn) => ({ who: turn.who, text: turn.text, ago: agoWords(turn.ago) })),
    })),
    ...(memory.known ? { alreadyMatched: true } : {}),
  };
}

// --- Checks on what came back ------------------------------------------------------------------

const unusable = (why: string) => new ApiError(502, 'ai_unusable', `The AI's answer was not usable (${why}).`);

/** Quotes or spaces the model sometimes wraps a reply in. */
function clean(reply: string) {
  return reply
    .trim()
    .replace(/^["“”«»']+|["“”«»']+$/g, '')
    .trim();
}

/**
 * The model declining instead of writing a reply (EN/FR/AR). Only phrases a refusal uses, so a real
 * reply like "I can't make it Saturday" never matches.
 */
const REFUSALS = [
  /\bi (?:can['’]?t|cannot|won['’]?t|am unable to|['’]?m (?:not able|unable) to) (?:help(?! it\b| myself| but| thinking| smiling| falling)|assist|create|write (?:that|this)|generate|provide|produce|comply|do that|continue with)/i,
  /\b(?:as an ai|i['’]?m (?:just )?an ai|language model)\b/i,
  /\bi['’]?m sorry,? but i/i,
  /\b(?:je ne peux pas|je ne suis pas en mesure d['’]?)(?: t['’]?)? ?(?:aider|écrire|générer|répondre à (?:ça|cette demande)|fournir|continuer)/i,
  /\b(?:désolée?|navrée?),? (?:mais )?je ne peux pas/i,
  /لا (?:أستطيع|يمكنني) (?:المساعدة|مساعدتك|كتابة|تقديم|إنشاء)/,
  /عذرًا،? (?:لكن )?لا (?:أستطيع|يمكنني)/,
];
export const isRefusal = (text: string) => REFUSALS.some((pattern) => pattern.test(text));

/**
 * Exactly three usable, different replies, or `ai_unusable`. A message written in Latin letters
 * only (English, French, Arabizi...) never gets Arabic letters back: the model sometimes slips
 * Arabic script into Arabizi.
 */
export function checkReplies(answer: RepliesAnswer, message: string): Replies {
  const replies = answer.replies.map(clean);
  if (replies.length !== REPLY_COUNT) throw unusable('count');
  for (const reply of replies) if (!reply || Array.from(reply).length > REPLY_MAX) throw unusable('length');
  if (LATIN_LETTER.test(message) && !ARABIC_LETTER.test(message) && replies.some((r) => ARABIC_LETTER.test(r))) throw unusable('script');
  // The model refusing instead of writing ("I can't help with that"): never shown, one more try.
  if (replies.some(isRefusal)) throw unusable('refusal');
  // A placeholder ("[place]", "<name>") can't be sent as it is.
  if (replies.some((r) => /\[[^\]]{1,30}\]|<[^>]{1,30}>/.test(r))) throw unusable('placeholder');
  if (new Set(replies.map((r) => r.toLowerCase())).size !== REPLY_COUNT) throw unusable('same replies');
  // Meanings only when there's one per reply (else none: the replies still work without them).
  const meanings = answer.meanings.map((m) => m.trim());
  const usable = meanings.length === REPLY_COUNT && meanings.every((m) => m && Array.from(m).length <= REPLY_MAX);
  return { replies, ...(usable ? { meanings } : {}), read: answer.read };
}

/**
 * Which conversation the message continues, kept to what the keyboard sent: an index it doesn't
 * have is a new conversation, and a message already matched stays in its conversation (index 0).
 * The summary is trimmed; an empty one keeps the old summary (or none, for a new conversation).
 */
export function checkChat(answer: RepliesAnswer, memory: ChatMemory): ChatMatch {
  const asked = answer.thread?.index ?? -1;
  const index = memory.known ? 0 : Number.isInteger(asked) && asked >= 0 && asked < memory.chats.length ? asked : -1;
  const written = (answer.summary ?? '').replace(/\s+/g, ' ').trim();
  const summary = written ? Array.from(written).slice(0, MEMORY_SUMMARY_MAX).join('') : index >= 0 ? memory.chats[index].summary : '';
  return { index, summary };
}

/**
 * Moderation of what Flittry wrote. One blocked reply and none is shown. Adults asked for real
 * talk (swearing, flirty and dirty-minded Sassy), so for them OpenAI's `sexual` and `harassment`
 * flags alone don't block (the prompt keeps it non-graphic and never hateful); everything else
 * does: hate, threats, self-harm, violence, illicit, and always `sexual/minors`. Minors: any flag.
 */
type ModerationResult = { flagged: boolean; categories?: Record<string, boolean>; category_scores?: Record<string, number> };

const ADULT_ALLOWED = new Set(['sexual', 'harassment']);

export function isBlocked(result: ModerationResult, adult: boolean) {
  if (!result.flagged) return false;
  if (!adult || !result.categories) return true;
  return Object.entries(result.categories).some(([name, on]) => on && !ADULT_ALLOWED.has(name));
}

/** Moderation of what Flittry wrote (also Rewrite's): 422 `ai_blocked` when stopped. */
export async function assertSafe(texts: string[], adult: boolean) {
  let blocked: boolean;
  try {
    const result = await getOpenAI().moderations.create({ model: MODERATION_MODEL, input: texts }, { timeout: MODERATION_MS, maxRetries: 0 });
    blocked = result.results.some((r) => isBlocked(r as unknown as ModerationResult, adult));
  } catch {
    throw new ApiError(502, 'ai_unavailable', 'The moderation check did not answer in time.');
  }
  // The keyboard suggests another mood.
  if (blocked) throw new ApiError(422, 'ai_blocked', 'Flittry could not write a safe reply to this message in this mood.');
}

// --- The call ----------------------------------------------------------------------------------

/**
 * The keyboard waits about 10 s and tries once more (M5), so writing and moderation must fit well
 * inside that. No retries here.
 */
const WRITE_REQUEST = { timeout: 8000, maxRetries: 0 } as const;
/**
 * A backup request when the AI hasn't answered after this long (`hedged`): most replies take 3–4 s,
 * now and then OpenAI takes 6–9 s. The backup gets `BACKUP_TIMEOUT_MS`, so both together stay under
 * the keyboard's 10 s wait.
 */
const HEDGE_AFTER_MS = 4500;
const BACKUP_TIMEOUT_MS = 5000;
const MODERATION_MS = 2500;
/** A second try (after a block or an unusable answer) only when the first took less than this (ms). */
const RETRY_BEFORE_MS = 4000;

async function write(input: RepliesInput, profile: ReplyProfile, model: string, voice: CustomVoice | null, serviceTier: ServiceTier): Promise<Replies> {
  let response;
  try {
    response = await hedged(
      (signal, attempt) =>
        getOpenAI().responses.parse(
          {
            model,
            reasoning: AI_REASONING,
            // Flittry never keeps what users write, and asks OpenAI not to either.
            store: false,
            instructions: SYSTEM_PROMPT,
            // The same key on every call keeps the (never changing) system prompt in OpenAI's cache,
            // so the replies start sooner. It changes nothing in what the model writes.
            prompt_cache_key: 'flittry-replies',
            service_tier: serviceTier,
            input: repliesPromptInput(input, profile, voice),
            // The summary needs room too.
            max_output_tokens: input.memory ? 750 : 500,
            text: { format: input.memory ? zodTextFormat(memoryOutput, 'flittry_replies_memory') : zodTextFormat(repliesOutput, 'flittry_replies') },
          },
          { ...WRITE_REQUEST, ...(attempt > 0 ? { timeout: BACKUP_TIMEOUT_MS } : {}), signal },
        ),
      HEDGE_AFTER_MS,
    );
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(502, 'ai_unavailable', 'The AI service did not answer in time.');
  }
  if (!response.output_parsed) throw unusable('empty');
  const parsed = response.output_parsed as RepliesAnswer;
  const replies = checkReplies(parsed, input.message);
  return input.memory ? { ...replies, chat: checkChat(parsed, input.memory) } : replies;
}

/**
 * Writes, checks and moderates the replies. Now and then the model slips (Arabic letters in
 * Arabizi, two identical replies) or moderation stops a harmless joke: one more try with new
 * replies when the first took little enough time for the keyboard to still be waiting.
 */
/**
 * `voice`: the user's own mood (already checked by `withSafeNote`). `model`: only the prompt check
 * script changes it, to compare models.
 */
export async function writeReplies(input: RepliesInput, profile: ReplyProfile, { model = REPLIES_MODEL, voice = null, serviceTier = REPLIES_SERVICE_TIER }: { model?: string; voice?: CustomVoice | null; serviceTier?: ServiceTier } = {}): Promise<Replies> {
  const started = Date.now();
  let shown: string[] = [];
  const attempt = async () => {
    const result = await write({ ...input, previous: [...(input.previous ?? []), ...shown] }, profile, model, voice, serviceTier);
    shown = result.replies;
    await assertSafe(result.replies, profile.isAdult);
    return result;
  };
  try {
    return await attempt();
  } catch (error) {
    const retryable = error instanceof ApiError && (error.code === 'ai_blocked' || error.code === 'ai_unusable');
    if (!retryable || Date.now() - started > RETRY_BEFORE_MS) throw error;
  }
  return attempt();
}

/** The mood is one the user may use: Sassy is for confirmed adults only (PLAN.md → Decisions). */
export function assertMoodAllowed(mood: Mood, isAdult: boolean) {
  if (mood === 'sassy' && !isAdult) throw new ApiError(403, 'mood_adult_only', 'Sassy is only for users who confirmed they are 18 or older.');
}

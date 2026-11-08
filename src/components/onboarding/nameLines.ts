import type { MoodId } from '@/theme';

/**
 * Screen 6 conversations: one mascot opens, a different one reacts to the name.
 * Keep lines short so they fit the bubble in two lines with a 16-character name.
 * This screen comes before the 18+ question, so Sassy stays teasing, never suggestive.
 */
export type NameLine = {
  /** Mascot and line while the field is empty. */
  idle: { mood: MoodId; line: string };
  /** Mascot and line once a name is typed. */
  reply: { mood: MoodId; line: (name: string) => string };
};

const say = (mood: MoodId, line: string) => ({ mood, line });
const react = (mood: MoodId, line: (name: string) => string) => ({ mood, line });

export const NAME_LINES: NameLine[] = [
  // Sweet opens
  { idle: say('sweet', 'hi you. we saved you a seat 🥰'), reply: react('playful', (n) => `${n}! ok I love it 😜`) },
  { idle: say('sweet', 'no pressure. we like you already 💗'), reply: react('sassy', (n) => `${n}, huh? you’ll do 😏`) },
  { idle: say('sweet', 'what do your favorite people call you? 🌸'), reply: react('chill', (n) => `${n}. smooth name 😌`) },
  { idle: say('sweet', 'go on, we’re all ears 🥰'), reply: react('confident', (n) => `${n}. strong choice 😎`) },
  { idle: say('sweet', 'this is the cozy part, promise 💗'), reply: react('playful', (n) => `${n}!! say it again 🎉`) },
  { idle: say('sweet', 'we’ve been waiting for you 💗'), reply: react('sassy', (n) => `${n}. about time 😏`) },

  // Playful opens
  { idle: say('playful', 'we don’t bite. mostly 😜'), reply: react('sassy', (n) => `ooh, ${n}. nice name 😏`) },
  { idle: say('playful', 'no fake names. ok, maybe one 🤪'), reply: react('sweet', (n) => `${n}! that’s so pretty 🥰`) },
  { idle: say('playful', 'go on, we promise not to laugh 😜'), reply: react('confident', (n) => `${n}. I approve 😎`) },
  { idle: say('playful', 'bet your name is cooler than mine 🤪'), reply: react('chill', (n) => `${n}. yeah, that’s cool 😌`) },
  { idle: say('playful', 'type fast, Sassy’s getting nosy 😜'), reply: react('sassy', (n) => `relax. ${n}? not bad 😏`) },
  { idle: say('playful', 'quick, before Chill falls asleep 🤪'), reply: react('chill', (n) => `${n}… sorry, I’m up 😌`) },

  // Sassy opens
  { idle: say('sassy', 'go on. impress me 😏'), reply: react('sweet', (n) => `${n}! don’t mind Sassy 🥰`) },
  { idle: say('sassy', 'don’t be shy. I’ll find out anyway 😏'), reply: react('playful', (n) => `${n}! busted 😜`) },
  { idle: say('sassy', 'pick a good one. I’ll be saying it a lot 😏'), reply: react('confident', (n) => `${n}. good pick 😎`) },
  { idle: say('sassy', 'I don’t do nameless 💅'), reply: react('chill', (n) => `${n}. see? easy 😌`) },
  { idle: say('sassy', 'let me guess. something trouble? 😏'), reply: react('sweet', (n) => `${n}! not trouble at all 🥰`) },

  // Chill opens
  { idle: say('chill', 'no rush. whenever you’re ready 😌'), reply: react('playful', (n) => `${n}! worth the wait 😜`) },
  { idle: say('chill', 'a nickname’s cool too 😌'), reply: react('sassy', (n) => `${n}? I can work with that 😏`) },
  { idle: say('chill', 'take your time. we’re not going anywhere 😌'), reply: react('sweet', (n) => `aw, ${n}. I like it 🥰`) },
  { idle: say('chill', 'just vibes here. name? 😌'), reply: react('confident', (n) => `${n}. noted 😎`) },
  { idle: say('chill', 'first name’s fine. we’re casual 😌'), reply: react('sassy', (n) => `${n}. cute. I guess 😏`) },

  // Confident opens
  { idle: say('confident', 'a name. I’ll take it from there 😎'), reply: react('chill', (n) => `${n}. all good 😌`) },
  { idle: say('confident', 'one word. make it count 😎'), reply: react('sassy', (n) => `${n}? bold. I like bold 😏`) },
  { idle: say('confident', 'you and me, first-name basis 😎'), reply: react('sweet', (n) => `hi, ${n}! so happy you’re here 🥰`) },
  { idle: say('confident', 'I’ll remember it. I remember everything 😎'), reply: react('playful', (n) => `${n}! not even kidding 😜`) },
  { idle: say('confident', 'the name. then we get to work 😎'), reply: react('chill', (n) => `nice to meet you, ${n} 😌`) },
  { idle: say('confident', 'go ahead. I already like your style 😎'), reply: react('playful', (n) => `${n}! style confirmed 😜`) },
];

let last = -1;

/** A random conversation, never the same one twice in a row. */
export function pickNameLine(): NameLine {
  let i = Math.floor(Math.random() * NAME_LINES.length);
  if (i === last) i = (i + 1) % NAME_LINES.length;
  last = i;
  return NAME_LINES[i];
}

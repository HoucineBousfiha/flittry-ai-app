/**
 * Screen 12 (texting style): incoming messages and the reply in each style.
 * The laugh ("haha"/"lol") and emojis are added by the screen, so bodies have neither.
 * Under-18s see this screen too: keep it friendly.
 */
export type StylePrompt = {
  incoming: string;
  short: { sweet: string; chaotic: string };
  long: { sweet: string; chaotic: string };
};

export const STYLE_PROMPTS: StylePrompt[] = [
  {
    incoming: 'wanna hang later?',
    short: { sweet: 'yes, can’t wait', chaotic: 'SAY LESS' },
    long: { sweet: 'yes!! I was hoping you’d ask, can’t wait to see you', chaotic: 'YES. cancelling everything, see you there' },
  },
  {
    incoming: 'I made you a playlist',
    short: { sweet: 'that’s so sweet', chaotic: 'PRESSING PLAY' },
    long: { sweet: 'wait that’s so sweet, listening to it on repeat today', chaotic: 'OK if there’s no song I hate on it, I’ll be offended' },
  },
  {
    incoming: 'guess who just passed their exam',
    short: { sweet: 'so proud of you', chaotic: 'NO WAY' },
    long: { sweet: 'I knew you would, so proud of you, we’re celebrating', chaotic: 'NO WAY. I’m screaming, we’re throwing a party right now' },
  },
  {
    incoming: 'sorry, running 10 min late',
    short: { sweet: 'no worries, take your time', chaotic: 'I’M LEAVING' },
    long: { sweet: 'no worries at all, I’ll grab us a table, take your time', chaotic: 'it’s fine. I’ve already ordered for you. you’re getting the weird one' },
  },
  {
    incoming: 'what are you up to?',
    short: { sweet: 'thinking of you', chaotic: 'CRIMES' },
    long: { sweet: 'just finished my day, was hoping you’d text actually', chaotic: 'eating cereal for dinner and questioning every life choice' },
  },
  {
    incoming: 'I can’t sleep',
    short: { sweet: 'want to talk?', chaotic: 'SAME. CHAOS' },
    long: { sweet: 'want to talk for a bit? I’m here, no rush', chaotic: 'perfect, let’s rank every snack we’ve ever eaten' },
  },
  {
    incoming: 'did you see what they posted??',
    short: { sweet: 'omg yes, so cute', chaotic: 'I’M DECEASED' },
    long: { sweet: 'yes, it made my whole day honestly, so cute', chaotic: 'I saw it, gasped, dropped my phone, and now I need to talk' },
  },
  {
    incoming: 'movie night this friday?',
    short: { sweet: 'yes please', chaotic: 'I’M BRINGING SNACKS' },
    long: { sweet: 'yes please, you pick the movie, I’ll bring the blanket', chaotic: 'yes but I’m picking the movie and it’s going to be terrible' },
  },
  {
    incoming: 'I got the job!!',
    short: { sweet: 'you deserve it', chaotic: 'LET’S GOOO' },
    long: { sweet: 'you deserve it so much, I’m so happy for you', chaotic: 'LET’S GOOO. first paycheck buys my dinner, those are the rules' },
  },
  {
    incoming: 'thinking about you',
    short: { sweet: 'same here', chaotic: 'OBVIOUSLY' },
    long: { sweet: 'same here, honestly you’ve been on my mind all day', chaotic: 'obviously. I’m very thinkable-about. what’s the thought' },
  },
];

let bag: StylePrompt[] = [];
let last: StylePrompt | undefined;

/** A random prompt: all of them come up before any repeats, never the same twice in a row. */
export function nextStylePrompt(): StylePrompt {
  if (bag.length === 0) {
    bag = [...STYLE_PROMPTS];
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
    if (bag[bag.length - 1] === last) [bag[0], bag[bag.length - 1]] = [bag[bag.length - 1], bag[0]];
  }
  last = bag.pop() as StylePrompt;
  return last;
}

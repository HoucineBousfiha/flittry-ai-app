import type { MoodId } from '@/theme';

/**
 * Screen 10 (glow-up version): everyday texts and their rewrite in each mood.
 * Keep rewrites short so they fit the bubble. Under-18s see this screen too,
 * so Sassy stays teasing, never suggestive.
 */
export type GlowUpText = { text: string; rewrites: Record<MoodId, string> };

export const GLOW_UP_TEXTS: GlowUpText[] = [
  {
    text: 'ok see you tomorrow',
    rewrites: {
      sweet: 'can’t wait to see you tomorrow 🌸💗',
      playful: 'tomorrow?? clearing my whole schedule 🤪',
      sassy: 'see you tomorrow. try to keep up 😏',
      chill: 'tomorrow works. see ya 😌',
      confident: 'see you tomorrow. I’ll pick the place 😎',
    },
  },
  {
    text: 'sorry I was busy',
    rewrites: {
      sweet: 'sorry! you were on my mind all day 🥺💗',
      playful: 'sorry, I was busy being amazing 🤪',
      sassy: 'I was busy. miss me already? 😏',
      chill: 'my bad, crazy day. you good? 😌',
      confident: 'I was busy. free now, what’s up? 😎',
    },
  },
  {
    text: 'lol',
    rewrites: {
      sweet: 'you always make me smile 🥰',
      playful: 'stop, I’m actually crying 😂',
      sassy: 'cute. is that your best one? 😏',
      chill: 'haha fair enough 😌',
      confident: 'ok that was good. my turn 😎',
    },
  },
  {
    text: 'happy birthday',
    rewrites: {
      sweet: 'happy birthday to my favorite human 🎂💗',
      playful: 'another year, still a menace 🎉🤪',
      sassy: 'happy birthday. you’re aging well 😏',
      chill: 'hbd. hope it’s a good one 😌',
      confident: 'happy birthday. dinner’s on me 😎',
    },
  },
  {
    text: 'can’t make it tonight',
    rewrites: {
      sweet: 'so sorry, can we do tomorrow instead? 🥺',
      playful: 'my couch took me hostage, send snacks 🤪',
      sassy: 'not tonight. you’ll survive 😏',
      chill: 'gonna skip tonight. next time 😌',
      confident: 'not tonight. I’ll plan the next one 😎',
    },
  },
  {
    text: 'good luck today',
    rewrites: {
      sweet: 'you’ve got this, rooting for you 💗',
      playful: 'go be iconic, no pressure 🤪',
      sassy: 'luck? you won’t need it 😏',
      chill: 'you’ll be fine. breathe 😌',
      confident: 'you’re ready. go get it 😎',
    },
  },
  {
    text: 'i miss you',
    rewrites: {
      sweet: 'the day’s better when you’re in it 🥺💗',
      playful: 'come back, I have no one to annoy 🤪',
      sassy: 'I miss you. don’t let it go to your head 😏',
      chill: 'been thinking about you. that’s all 😌',
      confident: 'I miss you. when are you free? 😎',
    },
  },
  {
    text: 'are you mad at me?',
    rewrites: {
      sweet: 'did I upset you? I want to fix it 🥺',
      playful: 'scale of 1 to mad, where are we? 🤪',
      sassy: 'you’re quiet. that’s new. talk 😏',
      chill: 'hey, we good? 😌',
      confident: 'something’s off. let’s talk about it 😎',
    },
  },
  {
    text: 'what are you doing',
    rewrites: {
      sweet: 'hi you. how’s your day going? 🌸',
      playful: 'quick, tell me something chaotic 🤪',
      sassy: 'bored already? I get it 😏',
      chill: 'what’s up with you today? 😌',
      confident: 'free later? I’ve got an idea 😎',
    },
  },
  {
    text: 'thanks',
    rewrites: {
      sweet: 'you’re the sweetest, thank you 💗',
      playful: 'I owe you one. or twelve 🤪',
      sassy: 'ok fine, you were right. thanks 😏',
      chill: 'appreciate you, for real 😌',
      confident: 'thanks. I won’t forget it 😎',
    },
  },
  {
    text: 'sorry',
    rewrites: {
      sweet: 'I’m really sorry. you matter to me 🥺',
      playful: 'sorry! may I offer one (1) snack? 🤪',
      sassy: 'I’m sorry. enjoy this, it’s rare 😏',
      chill: 'my bad. I shouldn’t have said that 😌',
      confident: 'I was wrong. I’ll make it right 😎',
    },
  },
  {
    text: 'wyd this weekend',
    rewrites: {
      sweet: 'can I see you this weekend? 🥰',
      playful: 'weekend plan: you, me, too many snacks 🤪',
      sassy: 'clear your weekend. I’m that fun 😏',
      chill: 'anything going on this weekend? 😌',
      confident: 'saturday, you and me. pick a time 😎',
    },
  },
];

let bag: GlowUpText[] = [];
let last: GlowUpText | undefined;

/** A random text: every one comes up once before any repeats, never the same twice in a row. */
export function nextGlowUpText(): GlowUpText {
  if (bag.length === 0) {
    bag = [...GLOW_UP_TEXTS];
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
    if (bag[bag.length - 1] === last) [bag[0], bag[bag.length - 1]] = [bag[bag.length - 1], bag[0]];
  }
  last = bag.pop() as GlowUpText;
  return last;
}

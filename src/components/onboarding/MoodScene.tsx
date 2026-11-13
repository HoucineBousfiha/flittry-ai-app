import { SymbolView } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  FadeOut,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { DIR, isRTL, useT } from '@/i18n';
import { Fonts, ONBOARDING_MOODS, useTheme, type MoodId } from '@/theme';

import { Mascot } from './Mascot';
import { useOB } from './tokens';

/**
 * The story, step by step. The whole scene is one phone screen: a chat on top, the keyboard under it.
 *   BORING      Sam sends a text that's hard to answer; a gray keyboard answers a flat "ok.";
 *   WAKE        the keyboard shakes and becomes Flittry's;
 *   0 … 9       two steps per mood. Even: a finger holds the space bar, the moods come up, it slides
 *               to one and lets go. Odd: the chat cuts to another familiar look and the answer is
 *               written that mood's way;
 *   FINALE      the moods stay up: any of them, in any chat.
 * The mascots are shown in one place only: the mood picker over the keyboard (plus a small one
 * signing each answer).
 */
export const BORING = -2;
export const WAKE = -1;
export const FINALE = ONBOARDING_MOODS.length * 2;
/** True while the finger is picking a mood (the even steps). */
export const isPicking = (step: number) => step >= 0 && step < FINALE && step % 2 === 0;

type Props = {
  step: number;
  /** A tap anywhere on the scene. */
  onPress?: () => void;
};

/**
 * The looks of the chat. `plain` is Flittry's own (theme colors). The three others recall the kinds
 * of chats people text in every day: green bubbles on a paper wall, gradient bubbles, and lines with
 * a colored bar. Their colors are fixed on purpose (one set per appearance): they stand for those
 * familiar chats, not for Flittry. No app's name or logo is shown.
 */
type Look = { kind: 'bubbles' | 'lines'; header: string; wall: string; text: string; muted: string; incoming: string; sent: string; sentText: string; sentGradient?: string };
const LOOKS: Record<'green' | 'gradient' | 'lines', Record<'light' | 'dark', Look>> = {
  green: {
    light: { kind: 'bubbles', header: '#FFFFFF', wall: '#EFE7DD', text: '#111B21', muted: '#667781', incoming: '#FFFFFF', sent: '#D9FDD3', sentText: '#111B21' },
    dark: { kind: 'bubbles', header: '#1F2C33', wall: '#0B141A', text: '#E9EDEF', muted: '#8696A0', incoming: '#1F2C33', sent: '#005C4B', sentText: '#E9EDEF' },
  },
  gradient: {
    light: { kind: 'bubbles', header: '#FFFFFF', wall: '#FFFFFF', text: '#101010', muted: '#737373', incoming: '#EFEFEF', sent: '#6B4CF6', sentText: '#FFFFFF', sentGradient: 'linear-gradient(135deg, #A033FF 0%, #3B6CF6 100%)' },
    dark: { kind: 'bubbles', header: '#000000', wall: '#000000', text: '#F5F5F5', muted: '#A8A8A8', incoming: '#262626', sent: '#6B4CF6', sentText: '#FFFFFF', sentGradient: 'linear-gradient(135deg, #A033FF 0%, #3B6CF6 100%)' },
  },
  lines: {
    light: { kind: 'lines', header: '#FFFFFF', wall: '#FFFFFF', text: '#16191C', muted: '#6E7378', incoming: '#0EADFF', sent: '#F23C57', sentText: '#16191C' },
    dark: { kind: 'lines', header: '#121212', wall: '#121212', text: '#FFFFFF', muted: '#9BA0A5', incoming: '#0EADFF', sent: '#F23C57', sentText: '#FFFFFF' },
  },
};
/** Which chat each mood answers in. */
const CHAT_OF: Record<MoodId, keyof typeof LOOKS> = { sweet: 'green', playful: 'gradient', sassy: 'lines', chill: 'green', confident: 'gradient' };

/** The keyboard's measures (points on a 402 pt phone), shared by the keys, the finger and the picker. */
const KB = { pad: 9, key: 27, gap: 6, side: 40, enter: 62 };
const KB_HEIGHT = KB.pad * 2 + KB.key * 4 + KB.gap * 3;
/** The sliding always starts on the middle mood (Sassy). */
const MIDDLE = 2;

/** Types `text` out letter by letter (whole at once when `instant`). */
function useTyped(text: string, instant: boolean, ms = 22) {
  const letters = Array.from(text);
  const [shown, setShown] = useState(instant ? letters.length : 0);
  useEffect(() => {
    if (instant) return;
    const timer = setInterval(() => setShown((n) => (n >= letters.length ? n : n + 1)), ms);
    return () => clearInterval(timer);
    // One run per message: the message is remounted for each new text.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return { typed: letters.slice(0, shown).join(''), done: shown >= letters.length };
}

/**
 * Screen 4's scene: a phone in the middle of a chat. First with a plain keyboard and a flat answer,
 * then with Flittry's: hold the space bar, slide to a mood, and the same answer is said its way.
 */
export function MoodScene({ step, onPress }: Props) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const reduceMotion = useReducedMotion();

  const finale = step >= FINALE;
  const picking = isPicking(step);
  // The mood whose answer is in the chat: while the finger picks the next one, still the one before.
  const answered = step < 0 ? -1 : finale ? ONBOARDING_MOODS.length - 1 : picking ? (step >> 1) - 1 : step >> 1;
  const mood: MoodId | undefined = ONBOARDING_MOODS[answered];
  const target: MoodId | undefined = picking ? ONBOARDING_MOODS[step >> 1] : undefined;

  const plain: Look = { kind: 'bubbles', header: t.surfaceRaised, wall: t.surfacePage, text: t.ink, muted: t.inkMuted, incoming: t.surfaceRaised, sent: t.bubbleGrey, sentText: t.inkMuted };
  const lookName = mood ? CHAT_OF[mood] : 'plain';
  const look = mood ? LOOKS[CHAT_OF[mood]][t.scheme] : plain;

  return (
    <Pressable style={{ flex: 1 }} onPress={onPress} accessible={false}>
      <View style={{ flex: 1, borderRadius: ob.s(30), overflow: 'hidden', borderWidth: 1, borderColor: t.glassBorder, backgroundColor: t.surfaceRaised, boxShadow: t.glassShadow }}>
        {/* The chat changes look with a cut, like switching apps. */}
        <Animated.View key={lookName} entering={reduceMotion ? undefined : FadeIn.duration(260)} style={{ flex: 1, backgroundColor: look.wall }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: ob.s(10), height: ob.s(52), paddingHorizontal: ob.s(14), backgroundColor: look.header, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: `${look.muted}55` }}>
            <SymbolView name={isRTL ? 'chevron.right' : 'chevron.left'} size={ob.s(16)} weight="semibold" tintColor={look.text} />
            <View>
              <View style={{ width: ob.s(34), height: ob.s(34), borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundImage: t.primaryGradient }}>
                <Text style={{ fontFamily: Fonts.displayBold, fontSize: ob.s(16), color: t.onPrimary }}>{tr.chat.initial}</Text>
              </View>
              {/* Online */}
              <View style={{ position: 'absolute', end: -1, bottom: -1, width: ob.s(11), height: ob.s(11), borderRadius: 999, backgroundColor: t.success, borderWidth: 2, borderColor: look.header }} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(15), lineHeight: ob.s(19), color: look.text, textAlign: 'left' }}>{tr.chat.name}</Text>
              <Text style={{ fontFamily: Fonts.body, fontSize: ob.s(11.5), lineHeight: ob.s(15), color: look.muted, textAlign: 'left' }}>{tr.chat.online}</Text>
            </View>
            <SymbolView name="phone" size={ob.s(17)} tintColor={look.text} />
            <SymbolView name="video" size={ob.s(19)} tintColor={look.text} />
          </View>

          {/* The newest message sits just above the field, as in any chat. */}
          <View style={{ flex: 1, justifyContent: 'flex-end', gap: ob.s(10), paddingHorizontal: ob.s(14), paddingVertical: ob.s(12) }}>
            <Message side="them" look={look} text={tr.meetMoods.incoming} label={tr.chat.name} instant />
            {mood ? (
              <Animated.View key={mood} entering={reduceMotion ? undefined : FadeInDown.duration(240)}>
                <Message side="me" look={look} text={tr.meetMoods.lines[mood]} label={tr.meetMoods.me} instant={reduceMotion} signedBy={mood} receipt={tr.chat.read} />
              </Animated.View>
            ) : (
              <Message key="boring" side="me" look={plain} text={tr.meetMoods.boring} label={tr.meetMoods.me} instant={reduceMotion || step !== BORING} slow />
            )}
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: ob.s(8), paddingHorizontal: ob.s(12), paddingBottom: ob.s(10) }}>
            <SymbolView name="plus.circle.fill" size={ob.s(26)} tintColor={look.muted} />
            <View style={{ flex: 1, height: ob.s(36), borderRadius: 999, justifyContent: 'center', paddingHorizontal: ob.s(14), backgroundColor: look.kind === 'lines' ? look.wall : look.incoming, borderWidth: StyleSheet.hairlineWidth, borderColor: `${look.muted}88` }}>
              <Text style={{ fontFamily: Fonts.body, fontSize: ob.s(14.5), color: look.muted, textAlign: 'left' }}>{tr.chat.message}</Text>
            </View>
            <SymbolView name="arrow.up.circle.fill" size={ob.s(28)} tintColor={t.accent} />
          </View>
        </Animated.View>

        <Keyboard alive={step >= WAKE} waking={step === WAKE} target={target} open={finale} label={!picking && mood ? tr.moods[mood] : undefined} still={reduceMotion} />
      </View>
    </Pressable>
  );
}

type MessageProps = {
  side: 'me' | 'them';
  look: Look;
  text: string;
  label: string;
  instant: boolean;
  slow?: boolean;
  /** The mood that wrote it: a small mascot on the bubble's corner. */
  signedBy?: MoodId;
  /** Shown under the message once it's written ("Read"). */
  receipt?: string;
};

/** One message, drawn the way the current chat draws them: a bubble, or a line with a colored bar. */
function Message({ side, look, text, label, instant, slow, signedBy, receipt }: MessageProps) {
  const ob = useOB();
  // The plain answer starts a moment after Sam's text.
  const { typed, done } = useTyped(slow ? `    ${text}` : text, instant, slow ? 190 : 22);
  const me = side === 'me';
  const font = { fontFamily: Fonts.bodySemi, fontSize: ob.s(15.5), lineHeight: ob.s(21) } as const;
  const color = look.kind === 'lines' ? look.text : me ? look.sentText : look.text;
  // The full text holds the size while the letters arrive.
  const words = (
    <View>
      <Text style={[font, { color: 'transparent' }]}>{text}</Text>
      <Text style={[font, StyleSheet.absoluteFill, { color }]}>{typed.trimStart()}</Text>
    </View>
  );
  const sign = signedBy && <Mascot mood={signedBy} set="hero" size={ob.s(22)} glow={false} />;

  if (look.kind === 'lines') {
    const bar = me ? look.sent : look.incoming;
    return (
      <View style={{ alignSelf: 'stretch', borderStartWidth: 3, borderStartColor: bar, paddingStart: ob.s(10) }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: ob.s(6) }}>
          <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(11), lineHeight: ob.s(16), color: bar, textTransform: 'uppercase' }}>{label}</Text>
          {sign}
        </View>
        <View style={{ alignSelf: 'flex-start' }}>{words}</View>
      </View>
    );
  }
  return (
    <View style={{ alignSelf: me ? 'flex-end' : 'flex-start', maxWidth: '84%', alignItems: me ? 'flex-end' : 'flex-start' }}>
      <View
        style={[
          { paddingHorizontal: ob.s(14), paddingVertical: ob.s(9), borderRadius: ob.s(20), backgroundColor: me ? look.sent : look.incoming },
          me ? { borderBottomEndRadius: ob.s(6) } : { borderBottomStartRadius: ob.s(6) },
          me && look.sentGradient ? { backgroundImage: look.sentGradient } : null,
        ]}>
        {words}
        {sign && <View style={{ position: 'absolute', start: -ob.s(9), bottom: -ob.s(7) }}>{sign}</View>}
      </View>
      {receipt && done && (
        <Animated.Text entering={FadeIn.duration(200)} style={{ marginTop: ob.s(3), fontFamily: Fonts.body, fontSize: ob.s(11), color: look.muted }}>
          {receipt}
        </Animated.Text>
      )}
    </View>
  );
}

type KeyboardProps = {
  alive: boolean;
  waking: boolean;
  /** The mood the finger is going for (while it holds the space bar). */
  target?: MoodId;
  /** The picker stays up, all moods in color, no finger (the last picture). */
  open: boolean;
  /** The picked mood's name, on the space bar. */
  label?: string;
  still: boolean;
};

/**
 * The keyboard in two coats, one over the other: gray and flat, and Flittry's own. On Flittry's, a
 * finger holds the space bar, the moods come up above the keys, and it slides to one of them.
 */
function Keyboard({ alive, waking, target, open, label, still }: KeyboardProps) {
  const ob = useOB();
  const t = useTheme();
  const lit = useSharedValue(alive ? 1 : 0);
  const shake = useSharedValue(0);
  /** Where the finger is along the moods: 0 (first) … 4 (last). */
  const at = useSharedValue(MIDDLE);
  /** 0 → 1 as the finger presses down. */
  const press = useSharedValue(0);
  const goal = target ? ONBOARDING_MOODS.indexOf(target) : -1;

  useEffect(() => {
    lit.set(still ? (alive ? 1 : 0) : withTiming(alive ? 1 : 0, { duration: 520 }));
  }, [alive, lit, still]);
  useEffect(() => {
    if (!waking || still) return;
    shake.set(withSequence(...[-5, 5, -4, 4, -2, 2, 0].map((x) => withTiming(x, { duration: 55 }))));
  }, [waking, shake, still]);
  // Hold in the middle, then slide to the mood.
  useEffect(() => {
    if (goal < 0) {
      press.set(still ? 0 : withTiming(0, { duration: 160 }));
      return;
    }
    if (still) {
      at.set(goal);
      press.set(1);
      return;
    }
    at.set(MIDDLE);
    press.set(withTiming(1, { duration: 200 }));
    at.set(withDelay(330, withTiming(goal, { duration: 430, easing: Easing.inOut(Easing.cubic) })));
  }, [goal, at, press, still]);

  const shell = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }] }));
  const coat = useAnimatedStyle(() => ({ opacity: lit.value }));
  const finger = ob.s(38);
  // Along the space bar the finger travels less than the picker is wide, as on the real keyboard.
  const travel = ob.s(30);
  const touch = useAnimatedStyle(() => ({
    opacity: press.value,
    transform: [{ translateX: (at.value - MIDDLE) * travel * DIR }, { scale: 1.5 - 0.5 * press.value }],
  }));
  // The space bar isn't in the middle of the keyboard: the key after it is wider than the one before.
  const spaceShift = ob.s((KB.side - KB.enter) / 2);

  return (
    <Animated.View style={shell}>
      <Keys />
      <Animated.View style={[StyleSheet.absoluteFill, coat]}>
        <Keys live label={label} dim={goal >= 0} />
      </Animated.View>
      {(goal >= 0 || open) && <Picker at={at} open={open} />}
      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: 'absolute',
            left: '50%',
            marginLeft: spaceShift - finger / 2,
            bottom: ob.s(KB.pad) + ob.s(KB.key) / 2 - finger / 2,
            width: finger,
            height: finger,
            borderRadius: finger / 2,
            backgroundColor: t.glass,
            borderWidth: 2,
            borderColor: t.accent,
            boxShadow: t.glassShadow,
          },
          touch,
        ]}
      />
    </Animated.View>
  );
}

/** The moods, in a glass bar floating over the keys: the one under the finger in color and bigger, the others gray. */
function Picker({ at, open }: { at: SharedValue<number>; open: boolean }) {
  const t = useTheme();
  const ob = useOB();
  const reduceMotion = useReducedMotion();
  return (
    <Animated.View
      entering={reduceMotion ? undefined : FadeInDown.duration(200)}
      exiting={reduceMotion ? undefined : FadeOut.duration(160)}
      pointerEvents="none"
      style={{ position: 'absolute', left: 0, right: 0, bottom: ob.s(KB_HEIGHT) - ob.s(KB.key) - ob.s(KB.pad) + ob.s(8), alignItems: 'center' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: ob.s(12), paddingHorizontal: ob.s(16), paddingVertical: ob.s(9), borderRadius: 999, backgroundColor: t.surfaceRaised, borderWidth: 1, borderColor: t.glassBorder, boxShadow: t.glassShadow }}>
        {ONBOARDING_MOODS.map((m, i) => (
          <PickerMood key={m} mood={m} index={i} at={at} open={open} />
        ))}
      </View>
    </Animated.View>
  );
}

function PickerMood({ mood, index, at, open }: { mood: MoodId; index: number; at: SharedValue<number>; open: boolean }) {
  const ob = useOB();
  const size = ob.s(34);
  // 1 right under the finger, 0 one mood away or more.
  const lift = useAnimatedStyle(() => {
    const on = open ? 0 : Math.max(0, 1 - Math.abs(at.value - index));
    return { transform: [{ scale: 1 + 0.32 * on }, { translateY: -ob.s(5) * on }] };
  });
  const inColor = useAnimatedStyle(() => ({ opacity: open ? 1 : Math.max(0, 1 - Math.abs(at.value - index)) }));
  return (
    <Animated.View style={[{ width: size, height: size }, lift]}>
      <Mascot mood={mood} set="hero" size={size} glow={false} gray />
      <Animated.View style={[StyleSheet.absoluteFill, inColor]}>
        <Mascot mood={mood} set="hero" size={size} glow={false} />
      </Animated.View>
    </Animated.View>
  );
}

/** One coat of the keyboard. `live`: Flittry's; otherwise the gray one. */
function Keys({ live, label, dim }: { live?: boolean; label?: string; /** The keys step back while the space bar is held. */ dim?: boolean }) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const shadow = live ? (t.scheme === 'dark' ? '0 1px 0 rgba(0,0,0,0.4)' : '0 1px 0 rgba(120,110,160,0.35)') : undefined;
  const key = { height: ob.s(KB.key), borderRadius: ob.s(7), alignItems: 'center', justifyContent: 'center', backgroundColor: live ? t.key : t.keyDark, boxShadow: shadow } as const;
  const letter = { fontFamily: Fonts.bodySemi, fontSize: ob.s(13), color: live ? t.ink : t.inkMuted, opacity: live ? 1 : 0.7 } as const;
  const side = { ...key, width: ob.s(KB.side), backgroundColor: t.keyDark, opacity: live ? 1 : 0.7 } as const;
  const faded = { opacity: dim ? 0.45 : 1 };
  return (
    <View style={{ padding: ob.s(KB.pad), gap: ob.s(KB.gap), backgroundColor: live ? t.bubbleGrey : t.bubbleGrey, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.divider }}>
      {tr.keyboard.rows.map((row, r) => (
        <View key={r} style={[{ flexDirection: 'row', gap: ob.s(5), paddingHorizontal: r === 1 ? ob.s(13) : 0 }, faded]}>
          {r === 2 && <View style={side} />}
          {Array.from(row).map((ch, i) => (
            <View key={i} style={[key, { flex: 1 }]}>
              <Text style={letter}>{ch}</Text>
            </View>
          ))}
          {r === 2 && <View style={side} />}
        </View>
      ))}
      <View style={{ flexDirection: 'row', gap: ob.s(5) }}>
        <View style={[side, faded]}>
          <Text style={[letter, { fontSize: ob.s(10.5) }]}>{tr.keyboard.numbers}</Text>
        </View>
        {/* The space bar: once a mood is picked, its name. */}
        <View style={[key, { flex: 1 }]}>
          {live && !!label && (
            <Animated.Text key={label} entering={FadeIn.duration(200)} style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(12.5), color: t.inkMuted }}>
              {label}
            </Animated.Text>
          )}
        </View>
        <View style={[side, { width: ob.s(KB.enter) }, faded]}>
          <Text numberOfLines={1} adjustsFontSizeToFit style={[letter, { fontSize: ob.s(10.5) }]}>
            {tr.keyboard.return}
          </Text>
        </View>
      </View>
    </View>
  );
}

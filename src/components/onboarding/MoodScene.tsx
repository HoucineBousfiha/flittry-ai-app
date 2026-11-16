import { SymbolView, type SFSymbol } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  SlideInRight,
  SlideOutLeft,
  useReducedMotion,
} from 'react-native-reanimated';

import { useT } from '@/i18n';
import { Fonts, ONBOARDING_MOODS, useTheme, type MoodId } from '@/theme';

import { SlideKeyboard } from './SlideKeyboard';
import { useOB } from './tokens';
import { Text } from '@/components/AppText';

/**
 * The story, step by step. The whole scene plays inside a phone: a chat on top, the keyboard under it.
 *   START       a chat with Sam's text waiting (the one the user was stuck on, on the screen before);
 *   0 … 9       two steps per mood. Even: the chat slides to another app's look, where Sam's text is
 *               waiting; a finger holds the space bar, the moods come up, and it slides to one.
 *               Odd: the answer is typed in the message field that mood's way, and sent;
 *   FINALE      the last answer stays.
 * Sam's text, the answers and the keyboard are the next screen's own, where the user does it for
 * real. The mascots are shown in the keyboard's mood bar, and nowhere else.
 */
export const START = -1;
/**
 * The old opening steps (gray keyboard, then the keyboard waking), still used by the screen's
 * timing (`src/app/onboarding/moods.tsx`). The scene no longer draws them: both show the START chat.
 */
export const BORING = -2;
export const WAKE = START;
export const FINALE = ONBOARDING_MOODS.length * 2;
/** True while the finger is picking a mood (the even steps). */
export const isPicking = (step: number) => step >= 0 && step < FINALE && step % 2 === 0;

type Props = {
  step: number;
  /** A tap anywhere on the scene. */
  onPress?: () => void;
};

/**
 * The looks of the chat. The three are drawn like
 * the kinds of chats people text in every day, so the scene feels like their own phone: green
 * bubbles on a paper wall with times and ticks; gradient bubbles on white with a camera in the
 * field; and cards with a ME / name label. Their colors are fixed on purpose (one set per
 * appearance): they stand for those familiar chats, not for Flittry. No app's name or logo is shown.
 */
type LookId = 'green' | 'gradient' | 'cards';
type Look = {
  id: LookId;
  header: string;
  wall: string;
  text: string;
  muted: string;
  incoming: string;
  sent: string;
  sentText: string;
  sentGradient?: string;
  /** Icons and links. */
  tint: string;
  bar: string;
  field: string;
  /** `cards`: the label colors. */
  me?: string;
  them?: string;
};
const LOOKS: Record<LookId, Record<'light' | 'dark', Look>> = {
  green: {
    light: { id: 'green', header: '#F6F6F6', wall: '#E5DDD5', text: '#111111', muted: '#8E8E93', incoming: '#FFFFFF', sent: '#DCF8C6', sentText: '#111111', tint: '#007AFF', bar: '#F6F6F6', field: '#FFFFFF' },
    dark: { id: 'green', header: '#1F2C33', wall: '#0B141A', text: '#E9EDEF', muted: '#8696A0', incoming: '#1F2C33', sent: '#005C4B', sentText: '#E9EDEF', tint: '#53BDEB', bar: '#1F2C33', field: '#2A3942' },
  },
  gradient: {
    light: { id: 'gradient', header: '#FFFFFF', wall: '#FFFFFF', text: '#000000', muted: '#737373', incoming: '#EFEFEF', sent: '#7B3FF2', sentText: '#FFFFFF', sentGradient: 'linear-gradient(180deg, #8A3FFC 0%, #5B51F5 100%)', tint: '#3797F0', bar: '#FFFFFF', field: '#EFEFEF' },
    dark: { id: 'gradient', header: '#000000', wall: '#000000', text: '#F5F5F5', muted: '#A8A8A8', incoming: '#262626', sent: '#7B3FF2', sentText: '#FFFFFF', sentGradient: 'linear-gradient(180deg, #8A3FFC 0%, #5B51F5 100%)', tint: '#3797F0', bar: '#000000', field: '#262626' },
  },
  cards: {
    light: { id: 'cards', header: '#F2F3F5', wall: '#F7F8FA', text: '#16191C', muted: '#9AA0A6', incoming: '#FFFFFF', sent: '#FFFFFF', sentText: '#16191C', tint: '#16191C', bar: '#F2F3F5', field: '#E6E8EB', me: '#E1425A', them: '#3CA9E8' },
    dark: { id: 'cards', header: '#1A1A1A', wall: '#121212', text: '#FFFFFF', muted: '#8D9399', incoming: '#1E1E1E', sent: '#1E1E1E', sentText: '#FFFFFF', tint: '#FFFFFF', bar: '#1A1A1A', field: '#2A2A2A', me: '#F0566E', them: '#4DB5F0' },
  },
};
/** Which chat each mood answers in. */
const CHAT_OF: Record<MoodId, LookId> = { sweet: 'green', playful: 'gradient', sassy: 'cards', chill: 'green', confident: 'gradient' };
/** The phone's status bar: the chats' headers leave this much room above them. */
const STATUS = 52;
/** The time printed in the chats that show one. */
const CLOCK = '21:50';

/** Types `text` out letter by letter once `active` (whole at once when `instant`). */
function useTyped(text: string, active: boolean, instant: boolean, ms: number) {
  const letters = Array.from(text);
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (!active || instant) return;
    const timer = setInterval(() => setShown((n) => (n >= letters.length ? n : n + 1)), ms);
    return () => clearInterval(timer);
    // `letters` is the same text for the life of the chat.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, instant, ms]);
  const count = !active ? 0 : instant ? letters.length : shown;
  return { typed: letters.slice(0, count).join(''), done: active && count >= letters.length };
}

/**
 * Screen 4's scene: the user's own phone, in the middle of a chat, with Flittry's keyboard: hold
 * the space bar, slide to a mood, and the answer is
 * written its way, in whichever app they text in.
 */
export function MoodScene({ step, onPress }: Props) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const reduceMotion = useReducedMotion();
  const [box, setBox] = useState({ w: 0, h: 0 });

  const finale = step >= FINALE;
  const picking = isPicking(step);
  // The chat on screen: the one of the mood being picked or answering (the first one from the start).
  const turn = finale ? ONBOARDING_MOODS.length - 1 : Math.max(0, step >> 1);
  const mood = ONBOARDING_MOODS[turn];
  const look = LOOKS[CHAT_OF[mood]][t.scheme];

  // The phone: as tall as the scene, and the whole screen inside it drawn at the keyboard's real
  // size (the next screen's), then scaled down to fit, so nothing in it is laid out differently.
  const bezel = ob.s(6);
  // Close to a real phone's shape (about half as wide as it is tall), not a wide slab.
  const phoneW = Math.min(box.w, box.h * 0.54);
  const screenW = phoneW - bezel * 2;
  const screenH = box.h - bezel * 2;
  const bleed = ob.s(8);
  const fullW = ob.content + bleed * 2;
  const scale = screenW / fullW;
  const fullH = screenH / scale;
  const frame = t.scheme === 'dark' ? t.surfaceRaised : t.ink;

  return (
    <Pressable style={{ flex: 1, alignItems: 'center' }} onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })} onPress={onPress} accessible={false}>
      {box.h > 0 && (
        <View style={{ width: phoneW, height: box.h, borderRadius: phoneW * 0.17, borderCurve: 'continuous', padding: bezel, backgroundColor: frame, boxShadow: '0 16px 36px rgba(40,20,120,0.26)' }}>
          <View style={{ flex: 1, borderRadius: phoneW * 0.17 - bezel, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: look.wall }}>
            {/* Centered, then scaled around its center: it lands exactly on the screen, in Arabic too. */}
            <View style={{ position: 'absolute', left: (screenW - fullW) / 2, top: (screenH - fullH) / 2, width: fullW, height: fullH, transform: [{ scale }] }}>
              <View style={{ flex: 1 }}>
                {/* From one chat to the next the way apps change: the new one slides in. */}
                <Animated.View
                  key={turn}
                  entering={reduceMotion || turn === 0 ? undefined : SlideInRight.duration(300).easing(Easing.out(Easing.cubic))}
                  exiting={reduceMotion ? undefined : SlideOutLeft.duration(300).easing(Easing.out(Easing.cubic))}
                  style={[StyleSheet.absoluteFill, { backgroundColor: look.wall }]}>
                  <Chat
                    look={look}
                    answer={tr.aha.replies[mood]}
                    // Typed once the mood is picked.
                    writing={step >= 0 && !picking}
                    instant={reduceMotion || finale}
                  />
                </Animated.View>
                {/* The phone's own status bar stays put over the chats. */}
                <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, height: ob.s(STATUS), paddingTop: ob.s(12), flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: ob.s(38), direction: 'ltr' }}>
                  <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(15), lineHeight: ob.s(20), color: look.text }}>9:41</Text>
                  <View style={{ position: 'absolute', left: '50%', marginLeft: -ob.s(52), top: ob.s(12) + (ob.s(STATUS - 12) - ob.s(30)) / 2, width: ob.s(104), height: ob.s(30), borderRadius: 999, backgroundColor: '#000' }} />
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: ob.s(5) }}>
                    <Icon name="wifi" size={ob.s(14)} color={look.text} />
                    <Icon name="battery.100" size={ob.s(17)} color={look.text} />
                  </View>
                </View>
              </View>
              <View style={{ paddingHorizontal: bleed, paddingBottom: ob.s(6), backgroundColor: t.surfacePage }}>
                {/* The very keyboard of the next screen, where the user does it for real; here it plays by itself. */}
                <View style={{ marginTop: ob.s(6) }}>
                  <SlideKeyboard onPick={() => {}} demo={picking ? mood : null} />
                </View>
              </View>
            </View>
          </View>
        </View>
      )}
    </Pressable>
  );
}

type ChatProps = { look: Look; answer: string; writing: boolean; instant: boolean };

/** One chat: Sam's text, then the user's answer typed in the field and sent. */
function Chat({ look, answer, writing, instant }: ChatProps) {
  const ob = useOB();
  const tr = useT();
  const [sentLate, setSentLate] = useState(false);
  const { typed, done } = useTyped(answer, writing, instant, 16);
  // A beat with the full text in the field, then it's sent.
  useEffect(() => {
    if (!done || instant) return;
    const timer = setTimeout(() => setSentLate(true), 220);
    return () => clearTimeout(timer);
  }, [done, instant]);
  const sent = instant ? writing : sentLate;

  return (
    <View style={{ flex: 1 }}>
      <Header look={look} />
      {/* The newest message sits just above the field, as in any chat. */}
      <View style={{ flex: 1, justifyContent: 'flex-end', gap: ob.s(look.id === 'cards' ? 8 : 6), paddingHorizontal: ob.s(look.id === 'cards' ? 10 : 12), paddingVertical: ob.s(10) }}>
        <Message side="them" look={look} text={tr.chat.opening} />
        {sent && (
          <Animated.View entering={instant ? undefined : FadeInDown.duration(220)}>
            <Message side="me" look={look} text={answer} />
          </Animated.View>
        )}
      </View>
      <Field look={look} draft={sent ? '' : typed} />
    </View>
  );
}

function Avatar({ size }: { size: number }) {
  const t = useTheme();
  const tr = useT();
  return (
    <View style={{ width: size, height: size, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundImage: t.primaryGradient }}>
      <Text style={{ fontFamily: Fonts.displayBold, fontSize: size * 0.48, color: t.onPrimary }}>{tr.chat.initial}</Text>
    </View>
  );
}

const Icon = ({ name, size, color }: { name: SFSymbol; size: number; color: string }) => <SymbolView name={name} size={size} tintColor={color} style={{ width: size * 1.15, height: size * 1.15 }} />;

/** The top of the chat, laid out the way that kind of chat lays it out. */
function Header({ look }: { look: Look }) {
  const ob = useOB();
  const tr = useT();
  const name = tr.chat.name;
  const line = { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: `${look.muted}55` };
  const bar = { flexDirection: 'row', alignItems: 'center', height: ob.s(46 + STATUS), paddingTop: ob.s(STATUS), paddingHorizontal: ob.s(12), backgroundColor: look.header } as const;

  if (look.id === 'cards') {
    return (
      <View style={[bar, { gap: ob.s(10) }]}>
        <Avatar size={ob.s(34)} />
        <Text style={{ flex: 1, fontFamily: Fonts.bodyBold, fontSize: ob.s(19), color: look.text, textAlign: 'left' }}>{name}</Text>
        <Icon name="chevron.forward" size={ob.s(17)} color={look.text} />
      </View>
    );
  }
  if (look.id === 'gradient') {
    return (
      <View style={[bar, line, { gap: ob.s(10) }]}>
        <Icon name="chevron.backward" size={ob.s(17)} color={look.text} />
        <Avatar size={ob.s(30)} />
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: ob.s(3) }}>
            <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(14.5), lineHeight: ob.s(18), color: look.text }}>{name}</Text>
            <Icon name="chevron.forward" size={ob.s(9)} color={look.muted} />
          </View>
          <Text style={{ fontFamily: Fonts.body, fontSize: ob.s(11), lineHeight: ob.s(14), color: look.muted, textAlign: 'left' }}>{name.toLowerCase()}</Text>
        </View>
        <Icon name="phone" size={ob.s(18)} color={look.text} />
        <Icon name="video" size={ob.s(20)} color={look.text} />
      </View>
    );
  }
  // green: back, picture, name over "online", and its call buttons.
  return (
    <View style={[bar, line, { gap: ob.s(8) }]}>
      <Icon name="chevron.backward" size={ob.s(18)} color={look.tint} />
      <Avatar size={ob.s(32)} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(15), lineHeight: ob.s(19), color: look.text, textAlign: 'left' }}>{name}</Text>
        <Text style={{ fontFamily: Fonts.body, fontSize: ob.s(11.5), lineHeight: ob.s(14), color: look.muted, textAlign: 'left' }}>{tr.chat.online}</Text>
      </View>
      {look.id === 'green' && (
        <>
          <Icon name="video" size={ob.s(20)} color={look.tint} />
          <Icon name="phone" size={ob.s(18)} color={look.tint} />
        </>
      )}
    </View>
  );
}

/** One message, drawn the way that kind of chat draws them. */
function Message({ side, look, text }: { side: 'me' | 'them'; look: Look; text: string }) {
  const ob = useOB();
  const tr = useT();
  const me = side === 'me';
  const font = { fontFamily: Fonts.body, fontSize: ob.s(15.5), lineHeight: ob.s(21) } as const;

  if (look.id === 'cards') {
    // Cards from the leading edge, each under its sender's label.
    return (
      <View style={{ alignSelf: 'flex-start', maxWidth: '92%', paddingHorizontal: ob.s(11), paddingVertical: ob.s(8), borderRadius: ob.s(9), backgroundColor: look.incoming, boxShadow: '0 1px 3px rgba(0,0,0,0.12)' }}>
        <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(11), lineHeight: ob.s(15), letterSpacing: 0.4, color: me ? look.me : look.them, textTransform: 'uppercase', textAlign: 'left' }}>{me ? tr.meetMoods.me : tr.chat.name}</Text>
        <Text style={[font, { fontSize: ob.s(16), color: look.text, textAlign: 'left' }]}>{text}</Text>
      </View>
    );
  }
  if (look.id === 'green') {
    // Squarer bubbles; the time (and the two ticks on sent ones) at the end of the text.
    return (
      <View style={{ alignSelf: me ? 'flex-end' : 'flex-start', maxWidth: '84%', flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'flex-end', columnGap: ob.s(8), paddingHorizontal: ob.s(10), paddingVertical: ob.s(6), borderRadius: ob.s(9), backgroundColor: me ? look.sent : look.incoming, boxShadow: '0 1px 1px rgba(0,0,0,0.13)' }}>
        <Text style={[font, { flexShrink: 1, color: me ? look.sentText : look.text }]}>{text}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: ob.s(2) }}>
          <Text style={{ fontFamily: Fonts.body, fontSize: ob.s(10.5), color: look.muted }}>{CLOCK}</Text>
          {me && (
            <View style={{ flexDirection: 'row' }}>
              <Icon name="checkmark" size={ob.s(8.5)} color={look.tint} />
              <View style={{ marginStart: -ob.s(6) }}>
                <Icon name="checkmark" size={ob.s(8.5)} color={look.tint} />
              </View>
            </View>
          )}
        </View>
      </View>
    );
  }
  // gradient: round bubbles, Sam's picture next to Sam's.
  const bubble = (
    <View
      style={[
        { flexShrink: 1, paddingHorizontal: ob.s(13), paddingVertical: ob.s(8), borderRadius: ob.s(20), backgroundColor: me ? look.sent : look.incoming },
        me && look.sentGradient ? { backgroundImage: look.sentGradient } : null,
      ]}>
      <Text style={[font, { color: me ? look.sentText : look.text }]}>{text}</Text>
    </View>
  );
  return (
    <View style={{ alignSelf: me ? 'flex-end' : 'flex-start', maxWidth: '84%', flexDirection: 'row', alignItems: 'flex-end', gap: ob.s(6) }}>
      {!me && look.id === 'gradient' && <Avatar size={ob.s(22)} />}
      {bubble}
    </View>
  );
}

/** The message field, with that chat's own buttons around it. `draft`: what is being typed. */
function Field({ look, draft }: { look: Look; draft: string }) {
  const ob = useOB();
  const tr = useT();
  const words = (
    <Text numberOfLines={1} style={{ flex: 1, fontFamily: Fonts.body, fontSize: ob.s(14.5), lineHeight: ob.s(20), color: draft ? look.text : look.muted, textAlign: 'left' }}>
      {draft || tr.chat.message}
    </Text>
  );
  const h = ob.s(36);
  const row = { flexDirection: 'row', alignItems: 'center', gap: ob.s(9), paddingHorizontal: ob.s(10), paddingVertical: ob.s(7), backgroundColor: look.bar } as const;

  if (look.id === 'gradient') {
    return (
      <View style={row}>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: ob.s(9), height: ob.s(40), borderRadius: 999, paddingStart: ob.s(5), paddingEnd: ob.s(12), backgroundColor: look.field }}>
          <View style={{ width: ob.s(30), height: ob.s(30), borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: look.tint }}>
            <Icon name="camera.fill" size={ob.s(14)} color="#FFFFFF" />
          </View>
          {words}
          <Icon name="mic" size={ob.s(17)} color={look.text} />
          <Icon name="photo" size={ob.s(17)} color={look.text} />
          <Icon name="plus.circle" size={ob.s(18)} color={look.text} />
        </View>
      </View>
    );
  }
  if (look.id === 'cards') {
    return (
      <View style={row}>
        <View style={{ width: h, height: h, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: look.field }}>
          <Icon name="camera.fill" size={ob.s(16)} color={look.muted} />
        </View>
        <View style={{ flex: 1, height: h, borderRadius: 999, flexDirection: 'row', alignItems: 'center', paddingHorizontal: ob.s(14), backgroundColor: look.field }}>{words}</View>
        <Icon name="mic.fill" size={ob.s(18)} color={look.muted} />
        <Icon name="face.smiling" size={ob.s(20)} color={look.muted} />
      </View>
    );
  }
  return (
      <View style={row}>
        <Icon name="plus" size={ob.s(20)} color={look.tint} />
        <View style={{ flex: 1, height: ob.s(34), borderRadius: 999, flexDirection: 'row', alignItems: 'center', paddingHorizontal: ob.s(13), backgroundColor: look.field, borderWidth: StyleSheet.hairlineWidth, borderColor: `${look.muted}99` }}>{words}</View>
        <Icon name="camera" size={ob.s(19)} color={look.tint} />
        <Icon name="mic" size={ob.s(19)} color={look.tint} />
      </View>
  );
}

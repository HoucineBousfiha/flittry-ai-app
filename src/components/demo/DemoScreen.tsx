import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown, FadeInUp, FadeOut, SlideInDown, SlideInRight, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';

import { goBack, RoundButton } from '@/components/NotificationsScreen';
import { PrimaryButton, SecondaryButton } from '@/components/onboarding/Buttons';
import { ChatHeader, IncomingBubble, OutgoingBubble } from '@/components/onboarding/ChatParts';
import { Mascot } from '@/components/onboarding/Mascot';
import { Screen } from '@/components/onboarding/Screen';
import { useOB } from '@/components/onboarding/tokens';
import { useT } from '@/i18n';
import { appIconUri } from '@/lib/imagekit';
import { Fonts, MoodColors, ONBOARDING_MOODS, useTheme } from '@/theme';
import { MAX_FONT_SCALE, Text } from '@/components/AppText';

/**
 * "See how Flittry works" (Settings → Help, and the end of the Home tips): a phone where a finger
 * walks through the whole service in about 13 seconds, one caption per scene:
 *   1 Settings → Flittry → Keyboards: Flittry on, Allow Full Access on;
 *   2 a chat, a message comes in, tap to type: the Flittry keyboard;
 *   3 tap the bar: the message is pasted;  4 hold the space bar and slide to a mascot;
 *   5 tap ✨: the mascot writes, three replies;  6 tap one: sent;  7 "Enjoy Flittry!": it's over.
 * Built from the app's own pieces (chat bubbles, mascots, the sample message and replies). Replay
 * starts over. Reduce Motion: no finger travel, scenes change in place.
 */

const SCENES = ['settings', 'chat', 'paste', 'mood', 'write', 'send', 'end'] as const;
type Scene = (typeof SCENES)[number];
/** The mood the demo writes in. */
const DEMO_MOOD = 'sweet' as const;

/** Where things are on the phone's screen, as fractions of its width and height (the finger aims here). */
const AT = {
  keyboardsRow: { x: 0.5, y: 0.3 },
  flittryToggle: { x: 0.84, y: 0.26 },
  accessToggle: { x: 0.84, y: 0.35 },
  textField: { x: 0.45, y: 0.93 },
  pasteBar: { x: 0.42, y: 0.545 },
  wand: { x: 0.87, y: 0.545 },
  /** The space bar (see SPACE); held, it opens into the 5 mascots, along the same row. */
  space: { x: 0.6, y: 0.895 },
  moods: ONBOARDING_MOODS.map((_, i) => ({ x: 0.14 + i * 0.18, y: 0.895 })),
  replies: [0.735, 0.82, 0.905].map((y) => ({ x: 0.5, y })),
  rest: { x: 0.7, y: 1.08 },
};

/** The space bar on the keys' bottom row (fractions of the screen width). */
const SPACE = { left: 0.402, width: 0.398 };

type Phase = {
  scene: Scene;
  settingsPage: 'app' | 'keyboards';
  flittryOn: boolean;
  accessOn: boolean;
  incoming: boolean;
  keyboard: boolean;
  pasted: boolean;
  mood: number | null;
  /** The space bar is held: the mascots show, `hover` is the one under the finger. */
  holding: boolean;
  hover: number;
  writing: 'off' | 'thinking' | 'replies';
  sent: boolean;
  ended: boolean;
};
const START: Phase = { scene: 'settings', settingsPage: 'app', flittryOn: false, accessOn: false, incoming: false, keyboard: false, pasted: false, mood: null, holding: false, hover: 2, writing: 'off', sent: false, ended: false };

export function DemoScreen() {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const reduceMotion = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const s = tr.demo;
  const [phase, setPhase] = useState<Phase>(START);
  const [run, setRun] = useState(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  // The phone: as big as fits above the caption and buttons.
  const phoneW = Math.min(width - ob.gutter * 2, ob.s(300), (height - ob.s(330)) / 2.02);
  const phoneH = phoneW * 2.02;
  const bezel = ob.s(9);
  const SW = phoneW - bezel * 2;
  const SH = phoneH - bezel * 2;

  // The finger: where it is, and its tap (a press and a ripple).
  const hx = useSharedValue(AT.rest.x * SW);
  const hy = useSharedValue(AT.rest.y * SH);
  const press = useSharedValue(1);
  const ripple = useSharedValue(0);
  const handStyle = useAnimatedStyle(() => ({ transform: [{ translateX: hx.get() }, { translateY: hy.get() }, { scale: press.get() }] }));
  const rippleStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: hx.get() - 18 }, { translateY: hy.get() - 18 }, { scale: 0.4 + ripple.get() * 1.2 }],
    opacity: ripple.get() > 0 ? 0.55 * (1 - ripple.get()) : 0,
  }));

  const moveTo = useCallback(
    (p: { x: number; y: number }, ms = 520) => {
      const go = (v: number) => (reduceMotion ? v : withTiming(v, { duration: ms, easing: Easing.bezier(0.3, 0.7, 0.2, 1) }));
      hx.set(go(p.x * SW));
      hy.set(go(p.y * SH));
    },
    [hx, hy, SW, SH, reduceMotion],
  );
  /** Press and keep the finger down (the space bar). */
  const hold = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    press.set(withTiming(0.82, { duration: 120 }));
    ripple.set(0);
    ripple.set(withTiming(1, { duration: 420 }));
  }, [press, ripple]);
  const release = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    press.set(withTiming(1, { duration: 160 }));
  }, [press]);
  /** The finger slid onto another mascot: a tick, and it's highlighted. */
  const hover = useCallback((i: number) => {
    Haptics.selectionAsync().catch(() => {});
    setPhase((p) => ({ ...p, hover: i }));
  }, []);
  const tap = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    press.set(withSequence(withTiming(0.82, { duration: 90 }), withTiming(1, { duration: 140 })));
    ripple.set(0);
    ripple.set(withTiming(1, { duration: 420 }));
  }, [press, ripple]);

  // The timeline: [when (ms), what happens].
  useEffect(() => {
    const set = (patch: Partial<Phase>) => setPhase((p) => ({ ...p, ...patch }));
    const steps: [number, () => void][] = [
      [300, () => moveTo(AT.keyboardsRow)],
      [900, () => (tap(), set({ settingsPage: 'keyboards' }))],
      [1300, () => moveTo(AT.flittryToggle)],
      [1850, () => (tap(), set({ flittryOn: true }))],
      [2200, () => moveTo(AT.accessToggle, 360)],
      [2650, () => (tap(), set({ accessOn: true }))],
      [3300, () => (set({ scene: 'chat' }), moveTo(AT.rest, 400))],
      [3700, () => set({ incoming: true })],
      [4200, () => moveTo(AT.textField)],
      [4800, () => (tap(), set({ keyboard: true }))],
      [5400, () => (set({ scene: 'paste' }), moveTo(AT.pasteBar))],
      [6000, () => (tap(), set({ pasted: true }))],
      // Hold the space bar: the mascots open; slide right, then back left, and let go on Sweet.
      [6600, () => (set({ scene: 'mood' }), moveTo(AT.space))],
      [7200, () => (hold(), set({ holding: true, hover: 2 }))],
      ...[3, 4, 3, 2, 1, 0].map((i, k): [number, () => void] => [7550 + k * 230, () => (moveTo(AT.moods[i], 200), hover(i))]),
      [9150, () => (release(), set({ holding: false, mood: 0 }))],
      [9700, () => (set({ scene: 'write' }), moveTo(AT.wand))],
      [10300, () => (tap(), set({ writing: 'thinking' }))],
      [10700, () => moveTo(AT.rest, 400)],
      [11700, () => (set({ writing: 'replies' }), Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}))],
      [12600, () => (set({ scene: 'send' }), moveTo(AT.replies[0]))],
      [13200, () => (tap(), set({ sent: true, keyboard: false, writing: 'off' }))],
      [13600, () => moveTo(AT.rest, 450)],
      // The end: the phone says goodbye, so it's clear the demo is over.
      [14600, () => (set({ scene: 'end', ended: true }), Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}))],
    ];
    timers.current = steps.map(([at, act]) => setTimeout(act, at));
    return () => timers.current.forEach(clearTimeout);
  }, [run, moveTo, tap, hold, release, hover]);

  const replay = () => {
    timers.current.forEach(clearTimeout);
    hx.set(AT.rest.x * SW);
    hy.set(AT.rest.y * SH);
    setPhase(START);
    setRun((n) => n + 1);
  };

  const sceneIndex = SCENES.indexOf(phase.scene);
  const caption = s.scenes[phase.scene];
  const frame = t.scheme === 'dark' ? t.surfaceRaised : t.ink;

  return (
    <Screen gutterPt={ob.gutter}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: ob.space.sm }}>
        <RoundButton icon="xmark" label={tr.common.close} onPress={goBack} />
        <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={{ flex: 1, textAlign: 'center', fontFamily: Fonts.displayBold, fontSize: ob.s(22), color: t.ink }}>
          {s.title}
        </Text>
        <View style={{ width: ob.s(42) }} />
      </View>

      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        {/* The phone */}
        <View style={{ width: phoneW, height: phoneH, borderRadius: phoneW * 0.15, borderCurve: 'continuous', padding: bezel, backgroundColor: frame, boxShadow: '0 18px 40px rgba(40,20,120,0.28)' }}>
          {/* direction 'ltr': the phone is drawn on a fixed grid the finger aims at; in Arabic, React
              Native would mirror every left/right (not the finger's moves) and the finger would miss.
              Arabic text inside still reads right to left. */}
          <View accessible accessibilityLabel={`${caption.title}. ${caption.body}`} style={{ flex: 1, direction: 'ltr', borderRadius: phoneW * 0.12, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: t.surfacePage }}>
            {phase.scene === 'settings' ? <SettingsScene phase={phase} SW={SW} SH={SH} /> : <ChatScene phase={phase} SW={SW} SH={SH} />}
            {phase.scene === 'end' && <EndScene SW={SW} SH={SH} />}

            {/* Dynamic Island */}
            <View style={{ position: 'absolute', top: SH * 0.018, alignSelf: 'center', width: SW * 0.3, height: SH * 0.036, borderRadius: 999, backgroundColor: '#000' }} />

            {/* The finger and its ripple */}
            <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0, width: 36, height: 36, borderRadius: 18, backgroundColor: t.accent }, rippleStyle]} />
            <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: -8, top: -4 }, handStyle]}>
              <SymbolView name="hand.point.up.left.fill" size={ob.s(36)} tintColor={t.onPrimary} style={{ shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 6, shadowOffset: { width: 0, height: 3 } }} />
            </Animated.View>
          </View>
        </View>

        {/* What's happening */}
        <Animated.View key={phase.scene} entering={reduceMotion ? undefined : FadeInDown.duration(260)} style={{ marginTop: ob.space.lg, minHeight: ob.s(70), paddingHorizontal: ob.space.md, alignItems: 'center' }}>
          <Text style={{ fontFamily: Fonts.displayBold, fontSize: ob.s(21), color: t.ink, textAlign: 'center' }}>
            {sceneIndex + 1}. {caption.title}
          </Text>
          <Text style={{ marginTop: ob.s(4), fontFamily: Fonts.body, fontSize: ob.s(15), lineHeight: ob.s(20), color: t.inkMuted, textAlign: 'center' }}>{caption.body}</Text>
        </Animated.View>
        <View style={{ flexDirection: 'row', gap: ob.s(6), marginTop: ob.space.sm }}>
          {SCENES.map((id, i) => (
            <View key={id} style={{ width: i === sceneIndex ? ob.s(18) : ob.s(7), height: ob.s(7), borderRadius: 4, backgroundColor: i <= sceneIndex ? t.accent : t.divider }} />
          ))}
        </View>
      </View>

      <View style={{ flexDirection: 'row', gap: ob.space.md, paddingTop: ob.space.sm, paddingBottom: ob.space.sm, opacity: phase.ended ? 1 : 0.6 }}>
        <SecondaryButton label={s.replay} onPress={replay} style={{ width: ob.s(120) }} />
        <PrimaryButton label={s.done} onPress={goBack} style={{ flex: 1 }} />
      </View>
    </Screen>
  );
}

type SceneProps = { phase: Phase; SW: number; SH: number };

/** iOS Settings, Flittry's page, then Keyboards with the two switches. */
function SettingsScene({ phase, SW, SH }: SceneProps) {
  const t = useTheme();
  const tr = useT();
  const s = tr.demo;
  const font = SW * 0.052;
  const row = (y: number, label: string, right: React.ReactNode, key: string) => (
    <View key={key} style={{ position: 'absolute', left: SW * 0.05, right: SW * 0.05, top: y * SH - SH * 0.033, height: SH * 0.066, borderRadius: SW * 0.035, paddingHorizontal: SW * 0.05, flexDirection: 'row', alignItems: 'center', backgroundColor: t.surfaceRaised }}>
      <Text numberOfLines={1} style={{ flex: 1, fontFamily: Fonts.bodySemi, fontSize: font, color: t.ink }}>
        {label}
      </Text>
      {right}
    </View>
  );
  const chevron = <SymbolView name="chevron.right" size={font * 0.8} tintColor={t.inkSoft} />;
  const toggle = (on: boolean) => (
    <View style={{ width: SW * 0.15, height: SW * 0.09, borderRadius: 999, padding: 2, justifyContent: 'center', backgroundColor: on ? '#34C759' : t.divider }}>
      <Animated.View style={{ width: SW * 0.09 - 4, height: SW * 0.09 - 4, borderRadius: 999, backgroundColor: '#FFF', alignSelf: on ? 'flex-end' : 'flex-start' }} />
    </View>
  );
  return (
    <View style={{ flex: 1, backgroundColor: t.bubbleGrey }}>
      {phase.settingsPage === 'app' ? (
        <Animated.View key="app" exiting={FadeOut.duration(150)} style={{ flex: 1 }}>
          <View style={{ position: 'absolute', top: SH * 0.09, left: 0, right: 0, alignItems: 'center', gap: SH * 0.01 }}>
            {/* Flittry's app icon, as iOS Settings shows it */}
            <Image source={{ uri: appIconUri(t.scheme) }} style={{ width: SW * 0.18, height: SW * 0.18, borderRadius: SW * 0.18 * 0.225 }} contentFit="cover" cachePolicy="memory-disk" />
            <Text style={{ fontFamily: Fonts.displayBold, fontSize: font * 1.25, color: t.ink }}>Flittry</Text>
          </View>
          {row(AT.keyboardsRow.y, s.keyboards, chevron, 'kb')}
          {row(AT.keyboardsRow.y + 0.075, s.notifications, chevron, 'nt')}
        </Animated.View>
      ) : (
        <Animated.View key="kbs" entering={SlideInRight.duration(260)} style={{ flex: 1 }}>
          <Text style={{ position: 'absolute', top: SH * 0.1, left: SW * 0.07, fontFamily: Fonts.displayBold, fontSize: font * 1.35, color: t.ink }}>{s.keyboards}</Text>
          {row(AT.flittryToggle.y, 'Flittry', toggle(phase.flittryOn), 'f')}
          {row(AT.accessToggle.y, s.fullAccess, toggle(phase.accessOn), 'a')}
          <Text style={{ position: 'absolute', top: (AT.accessToggle.y + 0.05) * SH, left: SW * 0.07, right: SW * 0.07, fontFamily: Fonts.body, fontSize: font * 0.75, color: t.inkMuted }}>{s.fullAccessNote}</Text>
        </Animated.View>
      )}
    </View>
  );
}

/** A chat with Sam; the Flittry keyboard with the paste bar, the moods, the keys, then the replies. */
function ChatScene({ phase, SW, SH }: SceneProps) {
  const t = useTheme();
  const tr = useT();
  const s = tr.demo;
  const font = SW * 0.045;
  const replies = tr.moodCreator.previewReplies[DEMO_MOOD];
  const message = tr.moodCreator.sampleMessage;
  const kbTop = 0.5 * SH;
  const chatScale = Math.min(1, SW / 330);
  return (
    <View style={{ flex: 1 }}>
      {/* The conversation, scaled to the phone */}
      <View style={{ position: 'absolute', top: SH * 0.07, left: SW * 0.04, right: SW * 0.04, gap: SH * 0.02 }}>
        <View style={{ transform: [{ scale: chatScale }], transformOrigin: 'left top', width: SW * 0.92 / chatScale }}>
          <ChatHeader />
        </View>
        {phase.incoming && (
          <Animated.View entering={FadeInUp.duration(260)} style={{ alignSelf: 'flex-start', transform: [{ scale: chatScale }], transformOrigin: 'left top' }}>
            <IncomingBubble text={message} />
          </Animated.View>
        )}
        {phase.sent && (
          <Animated.View entering={FadeInUp.duration(280)} style={{ alignSelf: 'flex-end', maxWidth: '90%', transform: [{ scale: chatScale }], transformOrigin: 'right top' }}>
            <OutgoingBubble text={replies[0]} />
          </Animated.View>
        )}
      </View>

      {/* The text field (before the keyboard) */}
      {!phase.keyboard && (
        <View style={{ position: 'absolute', left: SW * 0.05, right: SW * 0.05, top: AT.textField.y * SH - SH * 0.028, height: SH * 0.056, borderRadius: 999, borderWidth: 1, borderColor: t.rowBorder, backgroundColor: t.surfaceRaised, justifyContent: 'center', paddingHorizontal: SW * 0.04 }}>
          <Text style={{ fontFamily: Fonts.body, fontSize: font, color: t.inkSoft }}>{phase.sent ? '' : s.typeHere}</Text>
        </View>
      )}

      {/* The Flittry keyboard, as the real one draws it */}
      {phase.keyboard && (
        <Animated.View entering={SlideInDown.duration(300)} style={{ position: 'absolute', left: 0, right: 0, top: kbTop, bottom: 0, backgroundImage: `linear-gradient(to bottom, ${t.keyboardTop}, ${t.keyboardBottom})`, backgroundColor: t.keyboardBottom }}>
          <PasteBar pasted={phase.pasted} message={message} SW={SW} SH={SH} kbTop={kbTop} />

          {phase.writing === 'off' ? (
            <>
              <DemoKeys phase={phase} SW={SW} SH={SH} kbTop={kbTop} />
            </>
          ) : (
            // The replies panel: the mascot writes, then three replies
            <Animated.View entering={FadeIn.duration(220)} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}>
              <View style={{ position: 'absolute', top: 0.6 * SH - kbTop, left: SW * 0.05, right: SW * 0.05, height: SH * 0.04, flexDirection: 'row', alignItems: 'center', gap: SW * 0.02 }}>
                <Mascot mood={DEMO_MOOD} size={SH * 0.035} glow={false} />
                <Text style={{ fontFamily: Fonts.bodyBold, fontSize: font * 0.9, color: t.ink }}>
                  {phase.writing === 'thinking' ? s.writing(tr.moods[DEMO_MOOD]) : tr.moods[DEMO_MOOD]}
                </Text>
              </View>
              {AT.replies.map((p, i) => (
                <View key={i} style={{ position: 'absolute', left: SW * 0.04, right: SW * 0.04, top: p.y * SH - kbTop - SH * 0.036, height: SH * 0.072, borderRadius: SW * 0.035, justifyContent: 'center', paddingHorizontal: SW * 0.04, backgroundColor: t.kbKey }}>
                  {phase.writing === 'replies' ? (
                    <Animated.Text maxFontSizeMultiplier={MAX_FONT_SCALE} entering={FadeIn.delay(i * 120).duration(240)} numberOfLines={2} style={{ fontFamily: Fonts.bodySemi, fontSize: font * 0.9, color: t.ink }}>
                      {replies[i]}
                    </Animated.Text>
                  ) : (
                    <View style={{ width: '60%', height: SH * 0.012, borderRadius: 999, backgroundColor: t.divider }} />
                  )}
                </View>
              ))}
            </Animated.View>
          )}
        </Animated.View>
      )}
    </View>
  );
}

/** The keys' layout, as fractions of the phone's screen (letters, then the bottom row). */
const KEY = { w: 0.085, h: 0.068, gap: 0.012, rows: [0.64, 0.725, 0.81, 0.895] };

/**
 * The paste bar, as on the keyboard: a violet-tinted pill with ✨, the hint (or the pasted message),
 * then the write button once a message is in, and ✕.
 */
function PasteBar({ pasted, message, SW, SH, kbTop }: { pasted: boolean; message: string; SW: number; SH: number; kbTop: number }) {
  const t = useTheme();
  const tr = useT();
  const h = SH * 0.052;
  const font = SW * 0.042;
  const dark = t.scheme === 'dark';
  return (
    <View
      style={{
        position: 'absolute',
        left: SW * 0.025,
        right: SW * 0.025,
        top: AT.pasteBar.y * SH - kbTop - h / 2,
        height: h,
        borderRadius: 999,
        flexDirection: 'row',
        alignItems: 'center',
        paddingStart: SW * 0.035,
        paddingEnd: SW * 0.015,
        gap: SW * 0.025,
        backgroundColor: `${t.accent}${dark ? '38' : '14'}`,
        borderWidth: 1,
        borderColor: dark ? `${t.accent}73` : t.glassBorder,
      }}>
      <SymbolView name="sparkles" size={font * 1.05} tintColor={t.accent} />
      <Text numberOfLines={1} style={{ flex: 1, fontFamily: Fonts.bodySemi, fontSize: font, color: pasted ? t.ink : t.inkMuted }}>
        {pasted ? message : tr.demo.pasteHere}
      </Text>
      {pasted && (
        <Animated.View entering={FadeIn.duration(200)} style={{ width: h * 0.72, height: h * 0.72, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: t.violetDeep }}>
          <SymbolView name="wand.and.stars" size={font * 0.85} tintColor={t.onPrimary} />
        </Animated.View>
      )}
      <View style={{ width: h * 0.62, height: h * 0.62, borderRadius: 999, alignItems: 'center', justifyContent: 'center', borderWidth: 1.2, borderColor: t.inkSoft, opacity: pasted ? 1 : 0.5 }}>
        <SymbolView name="xmark" size={font * 0.6} weight="bold" tintColor={t.inkMuted} />
      </View>
    </View>
  );
}

/**
 * The keys, as on the Flittry keyboard: QWERTY in capitals, shift and delete around the third row,
 * then 123, the language, emoji, the space bar (↔ and the current mood's mascot, faint) and return.
 * Held, the space bar opens into the 5 mascots and the one under the finger grows, in its color.
 */
function DemoKeys({ phase, SW, SH, kbTop }: SceneProps & { kbTop: number }) {
  const t = useTheme();
  const h = KEY.h * SH;
  const font = SW * 0.05;
  const keyStyle = (left: number, width: number, row: number, fn = false) =>
    ({
      position: 'absolute',
      left: left * SW,
      width: width * SW,
      top: KEY.rows[row] * SH - kbTop - h / 2,
      height: h,
      borderRadius: SW * 0.018,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: fn ? t.kbFn : t.kbKey,
      boxShadow: `0 1px 1px ${t.kbShadow}`,
    }) as const;
  const letters = (row: number, keys: string) => {
    const total = keys.length * KEY.w + (keys.length - 1) * KEY.gap;
    const start = (1 - total) / 2;
    return keys.split('').map((k, i) => (
      <View key={k} style={keyStyle(start + i * (KEY.w + KEY.gap), KEY.w, row)}>
        <Text style={{ fontSize: font, color: t.ink }}>{k}</Text>
      </View>
    ));
  };
  const side = 0.021;
  const fnW = 0.125;
  const mood = ONBOARDING_MOODS[phase.mood ?? 2];
  const label = { fontSize: font * 0.72, color: t.ink } as const;
  return (
    <>
      {letters(0, 'QWERTYUIOP')}
      {letters(1, 'ASDFGHJKL')}
      <View style={keyStyle(side, fnW, 2, true)}>
        <SymbolView name="shift.fill" size={font * 0.85} tintColor={t.ink} />
      </View>
      {letters(2, 'ZXCVBNM')}
      <View style={keyStyle(1 - side - fnW, fnW, 2, true)}>
        <SymbolView name="delete.left" size={font * 0.85} tintColor={t.ink} />
      </View>
      <View style={keyStyle(side, fnW, 3, true)}>
        <Text style={label}>123</Text>
      </View>
      <View style={keyStyle(side + fnW + KEY.gap, 0.11, 3, true)}>
        <Text style={label}>EN</Text>
      </View>
      <View style={keyStyle(side + fnW + 0.11 + KEY.gap * 2, 0.11, 3, true)}>
        <SymbolView name="face.smiling.inverse" size={font * 0.95} tintColor={t.ink} />
      </View>
      {/* The space bar: ↔ to say "slide", the current mood's mascot faint at its end */}
      <View style={[keyStyle(SPACE.left, SPACE.width, 3), { overflow: 'hidden', flexDirection: 'row' }]}>
        <SymbolView name="arrow.left.and.right" size={font * 0.95} weight="semibold" tintColor={t.kbAccent} />
        <View style={{ position: 'absolute', right: -h * 0.12, opacity: t.scheme === 'dark' ? 0.45 : 0.35 }}>
          <Mascot mood={mood} size={h * 1.05} glow={false} />
        </View>
      </View>
      <View style={keyStyle(1 - side - 0.167, 0.167, 3, true)}>
        <Text style={label}>return</Text>
      </View>

      {/* Held: the mascots open along the row */}
      {phase.holding && (
        <Animated.View
          entering={FadeIn.duration(140)}
          style={{ position: 'absolute', left: side * SW, right: side * SW, top: KEY.rows[3] * SH - kbTop - h * 0.75, height: h * 1.5, borderRadius: 999, backgroundColor: t.surfaceRaised, borderWidth: 1.5, borderColor: t.rowSelectedBorder, boxShadow: '0 6px 16px rgba(40,20,120,0.2)' }}>
          {ONBOARDING_MOODS.map((m, i) => {
            const on = i === phase.hover;
            const size = h * (on ? 1.25 : 0.9);
            return (
              <View key={m} style={{ position: 'absolute', left: (AT.moods[i].x - side) * SW - size / 2, top: h * 0.75 - size / 2, width: size, height: size, borderRadius: 999, alignItems: 'center', justifyContent: 'center', borderWidth: on ? 2 : 0, borderColor: MoodColors[m] }}>
                <Mascot mood={m} size={size * 0.86} glow={false} />
              </View>
            );
          })}
        </Animated.View>
      )}
    </>
  );
}

/** The last scene: Flittry's icon, the five mascots popping in, and "Enjoy Flittry". */
function EndScene({ SW, SH }: { SW: number; SH: number }) {
  const t = useTheme();
  const tr = useT();
  const reduceMotion = useReducedMotion();
  const enter = (i: number) => (reduceMotion ? undefined : FadeInUp.delay(120 + i * 90).duration(320));
  return (
    <Animated.View entering={reduceMotion ? undefined : FadeIn.duration(300)} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', gap: SH * 0.03, backgroundColor: t.surfacePage }}>
      <Animated.View entering={enter(0)}>
        <Image source={{ uri: appIconUri(t.scheme) }} style={{ width: SW * 0.3, height: SW * 0.3, borderRadius: SW * 0.3 * 0.225 }} contentFit="cover" cachePolicy="memory-disk" />
      </Animated.View>
      <View style={{ flexDirection: 'row', gap: SW * 0.015, alignItems: 'flex-end' }}>
        {ONBOARDING_MOODS.map((m, i) => (
          <Animated.View key={m} entering={enter(i + 1)}>
            <Mascot mood={m} size={SW * (m === 'sassy' ? 0.15 : 0.12)} glow={false} />
          </Animated.View>
        ))}
      </View>
      <Animated.Text maxFontSizeMultiplier={MAX_FONT_SCALE} entering={enter(6)} style={{ fontFamily: Fonts.displayBold, fontSize: SW * 0.09, color: t.ink, textAlign: 'center' }}>
        {tr.demo.enjoy}
      </Animated.Text>
    </Animated.View>
  );
}

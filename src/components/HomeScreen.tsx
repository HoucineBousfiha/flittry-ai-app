import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { router, useFocusEffect, type Href } from 'expo-router';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { AppState, Keyboard, KeyboardAvoidingView, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getAnswers, resetOnboarding, useAnswers } from '@/components/onboarding/answers';
import { Mascot } from '@/components/onboarding/Mascot';
import { chosenMood } from '@/components/onboarding/recap';
import { Avatar } from '@/components/Avatar';
import { Glass } from '@/components/Glass';
import { WriteSheet } from '@/components/write/WriteSheet';
import { MoodFace } from '@/components/moods/MoodFace';
import { HomeTour, TourTarget } from '@/components/tour/HomeTour';
import { useOB } from '@/components/onboarding/tokens';
import { BrandHeader } from '@/components/onboarding/BrandHeader';
import { INPUT_ALIGN, isArabicLaunch, isRTL, useT } from '@/i18n';
import { TabSlide } from '@/components/TabTransition';
import { AuthSheet } from '@/components/auth/AuthSheet';
import { setActiveCustomMood, useActiveCustomMood } from '@/lib/activeMood';
import { takeSaveOffer, useAccount } from '@/lib/auth';
import { openMoodCreator, usePlan } from '@/lib/purchases';
import { useChatMemory } from '@/lib/chatMemory';
import { loadChats } from '@/lib/chatMemoryStore';
import { useCustomMoods, type CustomMood } from '@/lib/customMoods';
import { getFace } from '@/lib/moodFaces';
import { setTourDone, useTourDone } from '@/lib/tour';
import { saveAndSync } from '@/lib/backend';
import { homeBgUri } from '@/lib/imagekit';
import { useUnreadCount } from '@/lib/inbox';
import { Fonts, ONBOARDING_MOODS, useTheme, type MoodId } from '@/theme';
import { Text, TextInput } from '@/components/AppText';
import { track } from '@/lib/analytics';

/**
 * Home (design/home-page-bg-imgs/UI-desing.png): quick access to Flittry. The background follows
 * the appearance (bg-light-mood / bg-dark-mood: a sky with Flittry's chat bubble); "Your moods"
 * switches the default mood. The keyboard's status lives in Settings.
 * The text field opens the Write sheet (src/components/write/WriteSheet.tsx) with the message. Also drawn under the paywall, so
 * it is already there when the paywall slides away.
 */
/** `tips`: the real Home tab (not the copy drawn under the paywall), where the first-time tips run. */
export function HomeScreen({ tips }: { tips?: boolean } = {}) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const insets = useSafeAreaInsets();
  const answers = useAnswers();
  const mood = chosenMood(answers);
  const tourDone = useTourDone();

  // Both skies cached up front, so a change of appearance swaps them at once.
  useEffect(() => {
    Image.prefetch([homeBgUri('light'), homeBgUri('dark')], 'memory-disk').catch(() => {});
  }, []);
  // Flittry's ink on the day sky, white on the night sky.
  const heading = { color: t.scheme === 'dark' ? t.onPrimary : t.ink } as const;

  return (
    <HomeTour active={!!tips && !tourDone}>
    <View style={{ flex: 1, backgroundColor: t.surfacePage }}>
      <Sky />
      <TabSlide>
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
          {/* The native tab bar is already part of the bottom safe area: only a gap above it. */}
          <View style={{ flex: 1, paddingTop: insets.top + ob.s(2), paddingBottom: insets.bottom + ob.s(44), paddingHorizontal: ob.gutter }}>
            <Header />
            {/* The Flittry logo and slogan, where the old title used to be. */}
            <BrandHeader size="hero" width={ob.s(190)} style={{ marginTop: ob.space.lg }} />
            {/* Plus: Chat Memory at a glance (how many chats it remembers, or a way to turn it on). */}
            <ChatMemoryStatus />
            {/* Flittry's chat bubble, drawn in the background image. */}
            <Pressable style={{ flex: 1 }} onPress={Keyboard.dismiss} accessible={false} />
            <Text style={{ fontFamily: Fonts.displayBold, fontSize: ob.s(34), lineHeight: ob.s(isArabicLaunch ? 54 : 40), textAlign: 'center', ...heading }}>{tr.home.title}</Text>
            <Text style={{ marginTop: ob.s(2), marginBottom: ob.space.md, fontFamily: Fonts.bodySemi, fontSize: ob.s(18), lineHeight: ob.s(isArabicLaunch ? 30 : 24), opacity: 0.85, textAlign: 'center', ...heading }}>
              {tr.home.subtitle}
            </Text>
            <TourTarget id="input">
              <ThoughtsInput />
            </TourTarget>
            <MoodsCard mood={mood} adult={answers.adult} />
            {/* After the tips, never over them. */}
            {(!tips || tourDone) && <SaveOffer />}
          </View>
        </KeyboardAvoidingView>
      </TabSlide>
    </View>
    </HomeTour>
  );
}

/**
 * Chat Memory on Home, for Plus users only: "🧠 Remembering 2 conversations" while it's on, "🧠 Turn
 * on Chat Memory" while it's off. Read again when Home shows and when the app comes back (the
 * keyboard adds chats meanwhile). A tap opens Settings, where its switch and Forget are.
 */
function ChatMemoryStatus() {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const { plus, known } = usePlan();
  const memory = useChatMemory();
  const on = memory.on && plus;
  const [count, setCount] = useState(0);
  // `clearedAt` in the deps: forgetting runs it again.
  const recount = useCallback(() => setCount(on && memory.clearedAt >= 0 ? loadChats().length : 0), [on, memory.clearedAt]);
  useFocusEffect(recount);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => state === 'active' && recount());
    return () => sub.remove();
  }, [recount]);
  if (!known || !plus) return null;
  const label = on ? tr.settings.chatMemoryCount(count) : tr.home.chatMemoryOff;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}. ${tr.home.chatMemoryA11y}`}
      onPress={() => router.push('/settings' as Href)}
      style={({ pressed }) => ({ alignSelf: 'center', marginTop: ob.space.sm, opacity: pressed ? 0.7 : 1 })}>
      <Glass style={{ flexDirection: 'row', alignItems: 'center', gap: ob.s(6), paddingVertical: ob.s(6), paddingHorizontal: ob.s(12), borderRadius: 999 }}>
        <SymbolView name="brain.head.profile" size={ob.s(14)} weight="semibold" tintColor={t.accent} />
        <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(13), color: t.ink }}>{label}</Text>
        <SymbolView name={isRTL ? 'chevron.left' : 'chevron.right'} size={ob.s(10)} weight="bold" tintColor={t.inkSoft} />
      </Glass>
    </Pressable>
  );
}

/** Both sky pictures are 941 × 1672 px. */
const SKY_ASPECT = 1672 / 941;
/**
 * Where the scene (bubble, ring and the four icon tiles) sits across each picture, as a share of
 * its width (bg-<light|dark>-moodv3.png): it isn't quite centered in the files.
 */
const SKY_SCENE: Record<'light' | 'dark', { left: number; right: number }> = {
  light: { left: 0.266, right: 0.802 },
  dark: { left: 0.245, right: 0.787 },
};

/**
 * The sky picture over the whole screen, shifted sideways so its scene is in the middle (the rest is
 * cropped evenly at the edges) and a little down. The v3 pictures keep the scene small, so they're
 * never scaled down. The strip left at the very top (behind the status bar) is the sky's own top
 * color, blended in with a fade to the same color at zero alpha (never `transparent`, which fades
 * through black).
 */
function Sky() {
  const t = useTheme();
  const ob = useOB();
  const { width, height } = useWindowDimensions();
  const scene = SKY_SCENE[t.scheme];
  const imageW = Math.max(width, height / SKY_ASPECT);
  const centered = width / 2 - imageW * ((scene.left + scene.right) / 2);
  // Keep the screen covered: never a gap on either side.
  const left = Math.min(0, Math.max(width - imageW, centered));
  const top = ob.s(SKY_DOWN);
  const fade = ob.s(40);
  return (
    // direction 'ltr': the art is placed by pixel offsets measured from its left edge, so it must not
    // flip in Arabic (right-to-left would measure from the right and push the scene off-center).
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, direction: 'ltr', backgroundColor: t.homeSkyTop }}>
      <Image
        source={{ uri: homeBgUri(t.scheme) }}
        style={{ position: 'absolute', top, left, width: imageW, height: Math.max(height, imageW * SKY_ASPECT) }}
        contentFit="cover"
        transition={300}
        cachePolicy="memory-disk"
        priority="high"
      />
      <View style={{ position: 'absolute', left: 0, right: 0, top, height: fade, backgroundImage: `linear-gradient(to bottom, ${t.homeSkyTop}, ${t.homeSkyTop}00)` }} />
    </View>
  );
}

/** How far the sky picture is drawn below the top of the screen (points). */
const SKY_DOWN = 30;

/**
 * Profile on the left (the profile picture: the account photo, else Flittry's default one), notifications on the right, with a
 * red dot while something is unread.
 */
function Header() {
  const tr = useT();
  const unread = useUnreadCount();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
      <TourTarget id="profile">
      <CircleButton
        icon="person.fill"
        avatar
        label={tr.home.profile}
        onPress={() => router.push('/profile')}
        // Development only: hold the profile to go through onboarding again.
        onLongPress={
          __DEV__
            ? () => {
                resetOnboarding();
                setTourDone(false);
                router.replace('/onboarding/get-started');
              }
            : undefined
        }
      />
      </TourTarget>
      <CircleButton
        icon="bell.fill"
        label={unread ? `${tr.home.notifications}, ${tr.inbox.unreadCount(unread)}` : tr.home.notifications}
        dot={unread > 0}
        onPress={() => router.push('/notifications')}
      />
    </View>
  );
}

/** A round Liquid Glass button with an SF Symbol (or the profile picture), and an optional red dot. */
function CircleButton({
  icon,
  avatar,
  label,
  dot,
  onPress,
  onLongPress,
}: {
  icon: SFSymbol;
  /** The user's profile picture instead of the symbol. */
  avatar?: boolean;
  label: string;
  dot?: boolean;
  onPress: () => void;
  onLongPress?: () => void;
}) {
  const t = useTheme();
  const ob = useOB();
  const size = ob.s(42);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} onLongPress={onLongPress} hitSlop={8}>
      {/* Never clip the glass: iOS 26's interactive glass grows past its frame when pressed. The picture clips itself. */}
      <Glass interactive style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center' }}>
        {avatar ? (
          <Avatar size={size - 4} />
        ) : (
          <SymbolView name={icon} size={ob.s(19)} tintColor={t.ink} />
        )}
      </Glass>
      {dot && (
        <View
          style={{ position: 'absolute', top: ob.s(1), end: ob.s(1), width: ob.s(12), height: ob.s(12), borderRadius: 999, backgroundColor: t.danger, borderWidth: 2, borderColor: t.onPrimary }}
        />
      )}
    </Pressable>
  );
}

/**
 * The message the user got, pasted or typed. → opens the Write sheet with it, where the replies
 * start in the picked mood (and Translate, Rewrite, Shorten, Expand are one tap away). Write asks
 * for the AI consent before anything is sent (App Store 5.1.1(i)).
 */
function ThoughtsInput() {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const [text, setText] = useState('');
  /** The message the open Write sheet started with; null: closed. */
  const [writing, setWriting] = useState<string | null>(null);
  const send = () => {
    Keyboard.dismiss();
    const message = text.trim();
    if (!message) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setWriting(message);
    setText('');
  };
  const height = ob.s(60);
  const button = height - ob.s(12);
  const hasText = text.trim().length > 0;
  // On the bright glass over the night sky, white reads best; in light mode, Flittry's colors.
  const dark = t.scheme === 'dark';
  const iconColor = dark ? t.onPrimary : t.accent;

  return (
    <Glass
      interactive
      style={{ height, borderRadius: height / 2, flexDirection: 'row', alignItems: 'center', paddingLeft: ob.s(18), paddingRight: ob.s(6), marginBottom: ob.space.md }}>
      <SymbolView name="text.bubble" size={ob.s(20)} tintColor={iconColor} />
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder={tr.home.inputPlaceholder}
        // White in dark mode; a little stronger than inkMuted in light mode (bright sky behind).
        placeholderTextColor={dark ? t.onPrimary : `${t.ink}A6`}
        selectionColor={t.accent}
        returnKeyType="send"
        onSubmitEditing={send}
        accessibilityLabel={tr.home.inputPlaceholder}
        style={{ flex: 1, marginHorizontal: ob.s(10), fontFamily: Fonts.bodySemi, fontSize: ob.s(17), color: t.ink, textAlign: INPUT_ALIGN, letterSpacing: 0 }}
      />
      <Pressable accessibilityRole="button" accessibilityLabel={tr.home.send} disabled={!hasText} onPress={send} hitSlop={6}>
        <Glass
          interactive
          tint={hasText ? t.violetDeep : undefined}
          style={{ width: button, height: button, borderRadius: button / 2, alignItems: 'center', justifyContent: 'center', opacity: hasText ? 1 : 0.85 }}>
          <SymbolView name={isRTL ? 'arrow.left' : 'arrow.right'} size={ob.s(20)} weight="bold" tintColor={hasText ? t.onPrimary : iconColor} />
        </Glass>
      </Pressable>
      {writing !== null && <WriteSheet initialText={writing} onClose={() => setWriting(null)} />}
    </Glass>
  );
}

/** The five moods (Sassy in the center); tap one to make it the default. Sassy needs 18+. */
function MoodsCard({ mood, adult }: { mood: MoodId; adult: boolean }) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const gap = ob.s(10);
  const padding = ob.s(16);
  const custom = useCustomMoods();
  const activeId = useActiveCustomMood();
  const active = custom.some((m) => m.id === activeId) ? activeId : null;
  // The row scrolls; + stays pinned at the end. Bubbles are sized so a sixth one peeks at the edge
  // (the hint that there's more), with room for + and a thin divider before it.
  const scrollW = ob.content - padding * 2 - gap * 2;
  const bubble = Math.floor((scrollW - gap * 5) / 6.15);
  const visibleW = scrollW - bubble - gap;
  const account = useAccount();
  const [signIn, setSignIn] = useState(false);
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  /** Your own moods need an account: sign in first, then the creator. */
  const create = () => (account.signedIn ? openMoodCreator() : setSignIn(true));

  // On opening, the active mood is brought into view if it's one of the user's own, further along.
  const activeIndex = active ? ONBOARDING_MOODS.length + custom.findIndex((m) => m.id === active) : ONBOARDING_MOODS.indexOf(mood);
  useEffect(() => {
    const x = activeIndex * (bubble + gap) + (active ? gap * 2 : 0) - (visibleW - bubble) / 2;
    if (x > 0) setTimeout(() => scroller.current?.scrollTo({ x, animated: false }), 0);
    // Only when Home opens (and when the user's moods first load).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [custom.length]);

  return (
    <Glass style={{ borderRadius: ob.s(28), paddingVertical: padding, paddingTop: ob.s(14) }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: ob.space.md, paddingHorizontal: padding }}>
        <Text style={{ flexShrink: 1, fontFamily: Fonts.bodyBold, fontSize: ob.s(18), color: t.ink }}>{tr.home.moods}</Text>
        {/* All moods, the user's own included */}
        <TourTarget id="seeAll">
          <Pressable accessibilityRole="button" accessibilityLabel={tr.moodsList.seeAllA11y} hitSlop={10} onPress={() => router.push('/moods')}>
            {({ pressed }) => (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: ob.s(4), opacity: pressed ? 0.5 : 1 }}>
                <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(15), color: t.accent }}>{tr.moodsList.seeAll}</Text>
                <SymbolView name={isRTL ? 'chevron.left' : 'chevron.right'} size={ob.s(11)} weight="bold" tintColor={t.accent} />
              </View>
            )}
          </Pressable>
        </TourTarget>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
        {/* The moods: Flittry's five, then the user's own (they scroll; a sixth peeks at the edge) */}
        <TourTarget id="moods" style={{ flex: 1 }}>
          <ScrollView
            ref={scroller}
            horizontal
            showsHorizontalScrollIndicator={false}
            decelerationRate="fast"
            snapToInterval={bubble + gap}
            contentContainerStyle={{ paddingStart: padding, paddingEnd: gap, gap, alignItems: 'flex-start' }}>
            {ONBOARDING_MOODS.map((m) => (
              <MoodBubble key={m} mood={m} size={bubble} selected={!active && m === mood} locked={m === 'sassy' && !adult} />
            ))}
            {custom.length > 0 && <View style={{ width: 1, height: bubble * 0.55, marginTop: bubble * 0.22, backgroundColor: t.divider }} />}
            {custom.map((m) => (
              <CustomMoodBubble key={m.id} mood={m} size={bubble} selected={m.id === active} />
            ))}
          </ScrollView>
        </TourTarget>
        {/* + is pinned: creating a mood is always one tap away, however many there are */}
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', paddingEnd: padding }}>
          <View style={{ width: 1, height: bubble * 0.55, marginTop: bubble * 0.22, marginEnd: gap, backgroundColor: t.divider }} />
          <TourTarget id="plus">
            <PlusBubble size={bubble} onPress={create} />
          </TourTarget>
        </View>
      </View>
      {signIn && (
        <AuthSheet
          visible
          reason="mood"
          onClose={() => setSignIn(false)}
          onSignedIn={() => {
            setSignIn(false);
            openMoodCreator();
          }}
        />
      )}
    </Glass>
  );
}

/** A mood's name under its bubble, violet while it's the active one. */
function BubbleName({ text, size, selected }: { text: string; size: number; selected: boolean }) {
  const t = useTheme();
  const ob = useOB();
  return (
    <Text numberOfLines={1} style={{ width: size + ob.s(8), marginTop: ob.s(4), marginHorizontal: -ob.s(4), textAlign: 'center', fontFamily: selected ? Fonts.bodyBold : Fonts.bodySemi, fontSize: ob.s(11.5), color: selected ? t.accent : t.inkMuted }}>
      {text}
    </Text>
  );
}

/**
 * One of the user's own moods: its face, its name. Tap: replies are written in it. Hold: edit it.
 */
function CustomMoodBubble({ mood, size, selected }: { mood: CustomMood; size: number; selected: boolean }) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const ring = getFace(mood.face)?.color ?? t.accent;
  return (
    <Pressable
      onPress={() => {
        if (selected) return;
        Haptics.selectionAsync().catch(() => {});
        setActiveCustomMood(mood.id);
        track('mood_picked', { mood: 'custom', where: 'home' });
      }}
      onLongPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
        openMoodCreator(mood.id);
      }}
      accessibilityRole="radio"
      accessibilityLabel={mood.name}
      accessibilityHint={tr.home.customMoodHint}
      accessibilityState={{ selected }}
      style={({ pressed }) => ({ alignItems: 'center', transform: [{ scale: pressed ? 0.94 : 1 }] })}>
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center', borderRadius: 999, borderWidth: 2, borderColor: selected ? ring : 'transparent' }}>
        {/* Same inset as the Flittry moods, so every ball is the same size */}
        <MoodFace face={mood.face} mood={mood.mascot} size={size - ob.s(10)} />
      </View>
      <BubbleName text={mood.name} size={size} selected={selected} />
    </Pressable>
  );
}

/**
 * The + after the moods: a glossy ball the size and shape of a mascot, in Flittry's violet, so it
 * reads as "another mood". Opens the mood creator (after sign-in for a guest).
 */
function PlusBubble({ size, onPress }: { size: number; onPress: () => void }) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const ball = size - ob.s(10);
  const dark = t.scheme === 'dark';
  return (
    <Pressable
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={tr.auth.plusA11y}
      style={({ pressed }) => ({ alignItems: 'center', transform: [{ scale: pressed ? 0.92 : 1 }] })}>
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View
        style={{
          width: ball,
          height: ball,
          borderRadius: ball / 2,
          alignItems: 'center',
          justifyContent: 'center',
          // Lit from the top left like the mascots: a bright spot, the color, a deeper edge.
          backgroundImage: dark
            ? 'radial-gradient(circle at 32% 28%, #E9DEFF 0%, #B49BFF 30%, #7A4DF0 70%, #4A2BCB 100%)'
            : 'radial-gradient(circle at 32% 28%, #FFFFFF 0%, #DCCBFF 28%, #A98BFA 66%, #7A4DF0 100%)',
          boxShadow: `inset 0 -${ob.s(3)}px ${ob.s(6)}px rgba(60,30,180,0.35), 0 ${ob.s(4)}px ${ob.s(10)}px rgba(91,57,227,0.3)`,
        }}>
        <SymbolView name="plus" size={ob.s(20)} weight="heavy" tintColor="#FFFFFF" />
      </View>
      </View>
      <BubbleName text={tr.home.newMood} size={size} selected={false} />
    </Pressable>
  );
}

/** Same look as the Default mood picker in Settings: the mascot alone, a ring only when selected. */
function MoodBubble({ mood, size, selected, locked }: { mood: MoodId; size: number; selected: boolean; locked: boolean }) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const ring = ob.s(10);
  const mascot = size - ring;
  const pick = () => {
    if (locked || selected) return;
    Haptics.selectionAsync().catch(() => {});
    setActiveCustomMood(null);
    if (getAnswers().mood !== mood) saveAndSync({ mood });
    track('mood_picked', { mood, where: 'home' });
  };
  return (
    <Pressable
      onPress={pick}
      accessibilityRole="radio"
      accessibilityLabel={tr.moods[mood]}
      accessibilityHint={locked ? tr.home.moodLocked : undefined}
      accessibilityState={{ selected, disabled: locked }}
      style={({ pressed }) => ({ alignItems: 'center', transform: [{ scale: pressed ? 0.94 : 1 }] })}>
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center', borderRadius: 999, borderWidth: 2, borderColor: selected ? t.accent : 'transparent' }}>
        <Mascot mood={mood} set="hero" size={mascot} glow={false} gray={locked} />
        {locked && (
          <View style={{ position: 'absolute', right: 0, bottom: 0, width: ob.s(20), height: ob.s(20), borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: t.surfaceRaised }}>
            <SymbolView name="lock.fill" size={ob.s(11)} tintColor={t.inkMuted} />
          </View>
        )}
      </View>
      <BubbleName text={tr.moods[mood]} size={size} selected={selected} />
    </Pressable>
  );
}

/**
 * "Save your Flittry": once, the first time Home opens after the paywall, the sign-in sheet slides up
 * with Not now. Never for someone already signed in, and never again after that.
 */
function SaveOffer() {
  const account = useAccount();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!account.loaded) return;
    if (account.signedIn) {
      takeSaveOffer();
      return;
    }
    // A moment after Home appears, so the paywall's exit has finished.
    const timer = setTimeout(() => {
      if (takeSaveOffer()) setOpen(true);
    }, 700);
    return () => clearTimeout(timer);
  }, [account.loaded, account.signedIn]);
  const close = useCallback(() => setOpen(false), []);
  if (!open) return null;
  // Once signed in, the sheet confirms it ("You're signed in") and the user closes it.
  return <AuthSheet visible onClose={close} reason="save" />;
}

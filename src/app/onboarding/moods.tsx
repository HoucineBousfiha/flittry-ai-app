import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, View } from 'react-native';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';

import { BORING, FINALE, MoodScene, WAKE, isPicking } from '@/components/onboarding/MoodScene';
import { OnboardingPage } from '@/components/onboarding/OnboardingPage';
import { goNext } from '@/components/onboarding/steps';
import { useOB } from '@/components/onboarding/tokens';
import { Subtitle, Title } from '@/components/onboarding/Typography';
import { useT } from '@/i18n';
import { ONBOARDING_MOODS } from '@/theme';

/** The gray keyboard and its flat text, before anything happens. */
const BORING_MS = 1900;
/** The keyboard turning into Flittry's, before the first mood is picked. */
const WAKE_MS = 700;
/** The finger holding the space bar and sliding to a mood. */
const PICK_MS = 850;
/** The answer being written and read. */
const ANSWER_MS = 1500;
/** Longer with Reduce Motion: nothing moves or types, so each answer just needs reading time. */
const CALM_ANSWER_MS = 2400;
/** The button opens once this many moods have answered; the story carries on behind it. */
const ENOUGH_MOODS = 2;

/**
 * Screen 4 — Meet the Moods, as a short story to watch, on one phone screen (a chat and its
 * keyboard): Sam sends a text that's hard to answer and, on a plain gray keyboard, a flat "ok." is
 * typed and sent; the keyboard shakes and becomes Flittry's. Then, for each mood: the chat slides
 * to another app's look, a finger holds the space bar, slides to a mood, and the answer is typed
 * that mood's way and sent. The button opens after two moods (the rest keeps playing); a tap on
 * the scene moves the story on faster, and plays the moods again once it's over.
 */
export default function Moods() {
  const ob = useOB();
  const tr = useT();
  const reduceMotion = useReducedMotion();
  const [step, setStep] = useState(BORING);
  const [screenReader, setScreenReader] = useState(false);
  // Once the story has been seen, the button stays open, also while it plays again.
  const [seen, setSeen] = useState(false);
  const go = (to: number) => {
    if (to >= ENOUGH_MOODS * 2) setSeen(true);
    setStep(to);
  };

  useEffect(() => {
    AccessibilityInfo.isScreenReaderEnabled().then(setScreenReader);
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', setScreenReader);
    return () => sub.remove();
  }, []);

  // One step at a time. With VoiceOver the story isn't played: the last picture is read instead.
  useEffect(() => {
    if (screenReader || step >= FINALE) return;
    const wait = step === BORING ? BORING_MS : step === WAKE ? WAKE_MS : isPicking(step) ? PICK_MS : reduceMotion ? CALM_ANSWER_MS : ANSWER_MS;
    const timer = setTimeout(() => {
      // The keyboard waking up is the big one; then a light tick each time a mood is picked.
      if (step === BORING) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
      else if (isPicking(step)) Haptics.selectionAsync().catch(() => {});
      go(step + 1);
    }, wait);
    return () => clearTimeout(timer);
  }, [step, screenReader, reduceMotion]);

  const shown = screenReader ? FINALE : step;
  const unlocked = seen || shown >= FINALE;
  // The narrator's line follows the story. The struggle itself ("Stuck on a reply?") is told on the
  // screen before (The Stare), so the plain-keyboard opening goes with the keyboard's introduction.
  const act = shown === BORING || shown === WAKE ? 'alive' : shown >= FINALE ? 'finale' : 'moods';
  const story = [
    tr.meetMoods.title,
    `${tr.chat.name}: ${tr.chat.opening}`,
    tr.meetMoods.boring,
    tr.meetMoods.narration.alive,
    tr.meetMoods.narration.moods,
    ...ONBOARDING_MOODS.map((m) => `${tr.moods[m]}: ${tr.aha.replies[m]}`),
    tr.meetMoods.narration.finale,
  ].join(' ');

  return (
    <OnboardingPage
      background="hero"
      scroll={false}
      // No Flittry wordmark on this step: the phone needs the height.
      header={false}
      // "Skip for now" while the story locks the button; once it opens, the button does the same.
      // The slot keeps its height either way, so the button doesn't move.
      onSkip={unlocked ? undefined : () => goNext('/onboarding/moods')}
      contentStyle={{ paddingTop: ob.space.md }}
      primary={{ label: unlocked ? tr.meetMoods.cta : tr.meetMoods.watching, locked: !unlocked, onPress: () => goNext('/onboarding/moods') }}>
      <Title hero>{tr.meetMoods.title}</Title>
      <Animated.View key={`line-${act}`} entering={reduceMotion ? undefined : FadeIn.duration(300)}>
        <Subtitle style={{ marginTop: ob.space.xs }}>{tr.meetMoods.narration[act]}</Subtitle>
      </Animated.View>
      <View style={{ flex: 1, marginTop: ob.space.sm, marginBottom: ob.space.sm }} accessible={screenReader} accessibilityRole="image" accessibilityLabel={story}>
        <MoodScene step={shown} onPress={() => go(step >= FINALE ? 0 : step + 1)} />
      </View>
    </OnboardingPage>
  );
}

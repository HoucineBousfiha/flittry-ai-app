import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, View } from 'react-native';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';

import { BORING, FINALE, MoodScene, WAKE } from '@/components/onboarding/MoodScene';
import { OnboardingPage } from '@/components/onboarding/OnboardingPage';
import { goNext } from '@/components/onboarding/steps';
import { useOB } from '@/components/onboarding/tokens';
import { Subtitle, Title } from '@/components/onboarding/Typography';
import { useT } from '@/i18n';
import { ONBOARDING_MOODS } from '@/theme';

/** The gray keyboard and its flat text, before anything happens. */
const BORING_MS = 2300;
/** The moods popping out, before the first one steps up. */
const WAKE_MS = 1300;
/** How long each mood has the floor. */
const TURN_MS = 1900;
/** Longer with Reduce Motion: nothing moves or types, so each line just needs reading time. */
const CALM_TURN_MS = 2400;

/**
 * Screen 4 — Meet the Moods, as a short story to watch: Sam asks something and a gray
 * keyboard answers a flat "ok."; then
 * it shakes and becomes Flittry's, the five moods on its space bar. One mood at a time is picked
 * there and rewrites that same answer its way, each time in a chat that looks like one of the apps
 * people text in. The button opens at that last beat; a tap on the scene moves the
 * story on faster, and plays the moods again once it's over.
 */
export default function Moods() {
  const ob = useOB();
  const tr = useT();
  const reduceMotion = useReducedMotion();
  const [beat, setBeat] = useState(BORING);
  const [screenReader, setScreenReader] = useState(false);
  // Once the story has been seen, the button stays open, also while it plays again.
  const [seen, setSeen] = useState(false);
  const go = (to: number) => {
    if (to >= FINALE) setSeen(true);
    setBeat(to);
  };

  useEffect(() => {
    AccessibilityInfo.isScreenReaderEnabled().then(setScreenReader);
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', setScreenReader);
    return () => sub.remove();
  }, []);

  // One beat at a time. With VoiceOver the story isn't played: the last picture is read instead.
  useEffect(() => {
    if (screenReader || beat >= FINALE) return;
    const timer = setTimeout(
      () => {
        // The moods breaking out is the big one; each mood after that, a light tick.
        if (beat === BORING) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
        else Haptics.selectionAsync().catch(() => {});
        go(beat + 1);
      },
      beat === BORING ? BORING_MS : beat === WAKE ? WAKE_MS : reduceMotion ? CALM_TURN_MS : TURN_MS,
    );
    return () => clearTimeout(timer);
  }, [beat, screenReader, reduceMotion]);

  const shown = screenReader ? FINALE : beat;
  const unlocked = seen || shown >= FINALE;
  // The narrator's line follows the story.
  const act = shown === BORING ? 'boring' : shown === WAKE ? 'alive' : shown >= FINALE ? 'finale' : 'moods';
  const story = [
    `${tr.chat.name}: ${tr.meetMoods.incoming}`,
    `${tr.meetMoods.narration.boring} ${tr.meetMoods.boring}`,
    tr.meetMoods.narration.alive,
    tr.meetMoods.narration.moods,
    ...ONBOARDING_MOODS.map((m) => `${tr.moods[m]}: ${tr.meetMoods.lines[m]}`),
    tr.meetMoods.narration.finale,
  ].join(' ');

  return (
    <OnboardingPage
      background="hero"
      scroll={false}
      contentStyle={{ paddingTop: ob.space.md }}
      primary={{ label: unlocked ? tr.meetMoods.cta : tr.meetMoods.watching, locked: !unlocked, onPress: () => goNext('/onboarding/moods') }}
      secondary={{ label: tr.meetMoods.learn }}>
      <Title hero>{tr.meetMoods.title}</Title>
      <Animated.View key={act} entering={reduceMotion ? undefined : FadeIn.duration(300)}>
        <Subtitle style={{ marginTop: ob.space.xs }}>{tr.meetMoods.narration[act]}</Subtitle>
      </Animated.View>
      <View style={{ flex: 1, marginTop: ob.space.md, marginBottom: ob.space.sm }} accessible={screenReader} accessibilityRole="image" accessibilityLabel={story}>
        <MoodScene beat={shown} onPress={() => go(beat >= FINALE ? 0 : beat + 1)} />
      </View>
    </OnboardingPage>
  );
}

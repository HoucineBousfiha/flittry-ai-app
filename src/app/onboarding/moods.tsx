import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';

import { MoodHellos } from '@/components/onboarding/MoodHellos';
import { MeetMoodsFilm, OUTRO_Y, VIDEO_SIZE, type FilmAct } from '@/components/onboarding/MeetMoodsFilm';
import { OnboardingPage } from '@/components/onboarding/OnboardingPage';
import { goNext } from '@/components/onboarding/steps';
import { useOB } from '@/components/onboarding/tokens';
import { Subtitle, Title } from '@/components/onboarding/Typography';
import { useT } from '@/i18n';
import { ONBOARDING_MOODS } from '@/theme';

/**
 * Screen 4 — Meet the Moods, a 7.5-second scene behind the page (`MeetMoodsFilm`): gray moods under
 * glass domes, a beam of light from the space bar wakes each one in its color, the domes lift away
 * and the moods gather. Its mission done, the keyboard dissolves and a closing text appears where it
 * was. The scene is one appearance (a night sky), so the text is white in light and dark mode. The
 * line under the title follows the scene. It plays once (no tap to replay: going back a step and
 * coming again plays it again). The button opens when it ends ("Skip for now" until then).
 * Reduce Motion and VoiceOver: the scene's last frame and the closing text, the button open, the
 * story read out. Once it ends, each mood says hello in a bubble (`MoodHellos`), then the bubbles
 * fade back and a tap on a mood brings its hello back.
 */
/** White text on the scene's night sky, with a soft shadow so it holds over the stars. */
const ON_SCENE = {
  title: { color: '#FFFFFF', textShadowColor: 'rgba(20,6,90,0.45)', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 10 },
  line: { color: 'rgba(255,255,255,0.88)', textShadowColor: 'rgba(20,6,90,0.4)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 6 },
} as const;

export default function Moods() {
  const ob = useOB();
  const tr = useT();
  const reduceMotion = useReducedMotion();
  const [screenReader, setScreenReader] = useState(false);
  const [act, setAct] = useState<FilmAct>('alive');
  const [seen, setSeen] = useState(false);
  const [outro, setOutro] = useState(false);

  useEffect(() => {
    AccessibilityInfo.isScreenReaderEnabled().then(setScreenReader);
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', setScreenReader);
    return () => sub.remove();
  }, []);

  const still = reduceMotion || screenReader;
  const unlocked = seen || still;
  const line = still ? 'finale' : act;
  const story = [
    tr.meetMoods.title,
    tr.meetMoods.narration.alive,
    ONBOARDING_MOODS.map((m) => tr.moods[m]).join(', '),
    tr.meetMoods.narration.moods,
    tr.meetMoods.outro.title,
    tr.meetMoods.cta,
  ].join('. ');

  return (
    <OnboardingPage
      background="hero"
      scroll={false}
      // No Flittry wordmark on this step: the film needs the height.
      header={false}
      backdrop={
        <>
          <MeetMoodsFilm still={still} onAct={setAct} onOutro={() => setOutro(true)} onEnd={() => setSeen(true)} />
          {(outro || still) && <Outro animate={!still} />}
        </>
      }
      // Once the scene ends, each mood says hello; tap a mood to see its hello again.
      overlay={<MoodHellos start={seen} still={still} />}
      // "Skip for now" while the film plays; once it opens, the button does the same.
      onSkip={unlocked ? undefined : () => goNext('/onboarding/moods')}
      contentStyle={{ paddingTop: ob.space.md }}
      primary={{ label: unlocked ? tr.common.continue : tr.meetMoods.watching, locked: !unlocked, onPress: () => goNext('/onboarding/moods') }}>
      {/* Light status bar over the scene's night sky. */}
      <StatusBar style="light" />
      <Title hero style={ON_SCENE.title}>
        {tr.meetMoods.title}
      </Title>
      <Animated.View key={`line-${line}`} entering={still ? undefined : FadeIn.duration(300)}>
        <Subtitle style={{ ...ON_SCENE.line, marginTop: ob.space.xs }}>{tr.meetMoods.narration[line]}</Subtitle>
      </Animated.View>
      {/* The scene is behind the page; this describes it to VoiceOver. */}
      <View style={{ flex: 1 }} accessible accessibilityRole="image" accessibilityLabel={story} />
    </OnboardingPage>
  );
}

/**
 * The closing text, where the keyboard was in the video. The video covers the screen from its
 * center, so its places are scaled from there (as in SplashVideo).
 */
function Outro({ animate }: { animate: boolean }) {
  const tr = useT();
  const ob = useOB();
  const { width, height } = useWindowDimensions();
  const k = Math.max(width / VIDEO_SIZE.w, height / VIDEO_SIZE.h);
  const center = height / 2 + (OUTRO_Y - VIDEO_SIZE.h / 2) * k;
  return (
    // A plain fade, both lines together.
    <Animated.View
      entering={animate ? FadeIn.duration(450) : undefined}
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={{ position: 'absolute', left: 16, right: 16, top: center - 44, alignItems: 'center' }}>
      <Title style={ON_SCENE.title}>{tr.meetMoods.outro.title}</Title>
      <Subtitle style={{ ...ON_SCENE.line, marginTop: ob.space.xs }}>{tr.meetMoods.cta}</Subtitle>
    </Animated.View>
  );
}

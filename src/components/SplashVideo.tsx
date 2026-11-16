import { useEventListener } from 'expo';
import * as SplashScreen from 'expo-splash-screen';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, useColorScheme, useWindowDimensions } from 'react-native';
import Animated, { FadeIn, FadeOut, useReducedMotion } from 'react-native-reanimated';

import { isOnboardingDone } from '@/components/onboarding/answers';
import { consumeSplashSkip, useT } from '@/i18n';
import { Fonts, tracking, useTheme } from '@/theme';
import { MAX_FONT_SCALE } from '@/components/AppText';

/**
 * Animated splash, "Slide the space bar" (design/splash-screens/source, rendered with three.js),
 * bundled so it works offline. A 3D keyboard's space bar is slid through the five moods, then:
 *   - `welcome` (onboarding not finished): the mascots settle into Get started's cluster, the
 *     wordmark arrives and the space bar becomes the "Get started" button;
 *   - `home` (onboarding done): a shorter cut that doesn't follow Home's layout; it ends on its own
 *     logo moment (the five moods in a row and the wordmark), and the slogan is drawn here, under
 *     the wordmark, as real text.
 * No text is drawn in the videos, so they serve EN, FR and AR.
 * The native launch screen is only a solid color (no image), the videos' exact first frame
 * (app.json → expo-splash-screen), so the app opens straight into the video: we hide the native
 * splash on the first rendered frame.
 */
const VIDEOS = {
  welcome: {
    light: require('../../assets/videos/splash-welcome-light.mp4'),
    dark: require('../../assets/videos/splash-welcome-dark.mp4'),
  },
  home: {
    light: require('../../assets/videos/splash-home-light.mp4'),
    dark: require('../../assets/videos/splash-home-dark.mp4'),
  },
};

/** Safety net: never block the app if the video can't play (the longest cut is 3.2 s). */
const MAX_MS = 4500;

/**
 * The slogan at the end of the `home` cut. The video is drawn for a 402 × 874 pt screen and covers
 * this one, so places in it are scaled from the screen's center. Values from splash.html.
 */
const VIDEO = { w: 402, h: 874 };
const SLOGAN = { top: 532, size: 17.6, atMs: 1950 };

type Props = { onDone: () => void };

export function SplashVideo({ onDone }: Props) {
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const reduceMotion = useReducedMotion();
  // Also skipped right after a restart caused by a language change.
  const [skip] = useState(() => consumeSplashSkip() || reduceMotion);
  const finished = useRef(false);
  const [slogan, setSlogan] = useState(false);
  const sloganTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(sloganTimer.current), []);

  // The source is picked once, at launch: where the app is about to open (src/app/index.tsx).
  const [cut] = useState<keyof typeof VIDEOS>(() => (isOnboardingDone() ? 'home' : 'welcome'));
  const player = useVideoPlayer(VIDEOS[cut][scheme], (p) => {
    p.muted = true;
    p.loop = false;
  });

  const finish = () => {
    if (finished.current) return;
    finished.current = true;
    SplashScreen.hide();
    onDone();
  };

  useEventListener(player, 'playToEnd', finish);
  useEventListener(player, 'statusChange', ({ status }) => {
    if (status === 'error') finish();
  });

  useEffect(() => {
    if (skip) {
      finish();
      return;
    }
    player.play();
    const timer = setTimeout(finish, MAX_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (skip) return null;

  return (
    <Animated.View exiting={FadeOut.duration(350)} style={[StyleSheet.absoluteFill, { backgroundColor: scheme === 'dark' ? '#160D2F' : '#F4F0FD' }]}>
      <VideoView
        player={player}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        nativeControls={false}
        allowsPictureInPicture={false}
        onFirstFrameRender={() => {
          SplashScreen.hide();
          // Timed from the first frame, so it arrives with the wordmark.
          if (cut === 'home' && !sloganTimer.current) sloganTimer.current = setTimeout(() => setSlogan(true), SLOGAN.atMs);
        }}
      />
      {slogan && <Slogan />}
    </Animated.View>
  );
}

/** "Your mood. Your words. Your Flittry.", in the app's language, under the video's wordmark. */
function Slogan() {
  const t = useTheme();
  const tr = useT();
  const { width, height } = useWindowDimensions();
  const k = Math.max(width / VIDEO.w, height / VIDEO.h);
  return (
    <Animated.Text maxFontSizeMultiplier={MAX_FONT_SCALE}
      entering={FadeIn.duration(320)}
      numberOfLines={1}
      adjustsFontSizeToFit
      style={{
        position: 'absolute',
        left: 16,
        right: 16,
        top: height / 2 + (SLOGAN.top - VIDEO.h / 2) * k,
        fontFamily: Fonts.bodySemi,
        fontSize: SLOGAN.size * k,
        letterSpacing: tracking(0.1),
        color: t.ink,
        textAlign: 'center',
      }}>
      {tr.brand.slogan}
    </Animated.Text>
  );
}

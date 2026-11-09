import { useEventListener } from 'expo';
import * as SplashScreen from 'expo-splash-screen';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, useColorScheme } from 'react-native';
import Animated, { FadeOut, useReducedMotion } from 'react-native-reanimated';

import { consumeSplashSkip } from '@/i18n';

/**
 * Animated splash (design/splash-screens/videos), bundled so it works offline.
 * The native launch screen is only a solid color (no image) in the video's exact
 * background color (app.json → expo-splash-screen), so the app opens straight into
 * the video: we hide the native splash on the first rendered frame.
 */
const VIDEOS = {
  light: require('../../assets/videos/splash-light.mp4'),
  dark: require('../../assets/videos/splash-dark.mp4'),
};

/** Safety net: never block the app if the video can't play. */
const MAX_MS = 4000;

type Props = { onDone: () => void };

export function SplashVideo({ onDone }: Props) {
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const reduceMotion = useReducedMotion();
  // Also skipped right after a restart caused by a language change.
  const [skip] = useState(() => consumeSplashSkip() || reduceMotion);
  const finished = useRef(false);

  // The source is picked once, at launch.
  const player = useVideoPlayer(VIDEOS[scheme], (p) => {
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
        onFirstFrameRender={() => SplashScreen.hide()}
      />
    </Animated.View>
  );
}

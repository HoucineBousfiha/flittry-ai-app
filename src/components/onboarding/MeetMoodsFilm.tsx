import { useEventListener } from 'expo';
import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { meetMoodsFrameUri, meetMoodsVideoUri } from '@/lib/imagekit';
import { dropLocalMeetMoodsVideo, localMeetMoodsVideo } from '@/lib/meetMoodsVideo';

/**
 * The Meet the Moods scene (design/onboarding/meet-moods: a canvas scene from Houcine's assets),
 * full screen behind the page, 7 s: five gray moods wait under glass domes over Flittry's keyboard;
 * a beam of light from the space bar slides from dome to dome and each mood takes its color; then
 * the domes lift away and the moods gather in a group; then, its mission done, the keyboard
 * dissolves and the page shows its closing text in that space (`onOutro`). One appearance (light
 * and dark alike), no text in the video (the page draws all of it), served from ImageKit. It plays
 * once: to see it again, go back a step and come back.
 * Its first frame is shown until the film plays, so the screen never flashes another background.
 * The film plays from the iPhone when it was downloaded early (`prefetchMeetMoodsVideo`, at app
 * start), so it starts at once; else it streams from ImageKit.
 * `still`: just the last frame (Reduce Motion, VoiceOver).
 */

/** The scene's own background color, under everything while the images load. */
export const SCENE_BG = '#1A0A9E';
/** Seconds in the film where the line under the title changes. */
export const FILM = { moodsAt: 1.0, finaleAt: 5.35, outroAt: 6.9, duration: 7.5 };
/** The beam reaches each mood, the keyboard's last pulse; the domes lift, the group cheers. */
const TICKS = [1.3, 1.92, 2.54, 3.16, 3.78, 6.4];
const THUDS = [4.75, 6.25];
/** Where the keyboard sat in the video (402 × 874 pt frame): the closing text goes there. */
export const OUTRO_Y = 640;
export const VIDEO_SIZE = { w: 402, h: 874 };

export type FilmAct = 'alive' | 'moods' | 'finale';

type Props = {
  still: boolean;
  onAct: (act: FilmAct) => void;
  /** The keyboard has left: time for the closing text (also right away for the still frame). */
  onOutro: () => void;
  /** The film ended (or couldn't play). */
  onEnd: () => void;
};

export function MeetMoodsFilm({ still, onAct, onOutro, onEnd }: Props) {
  const [failed, setFailed] = useState(false);
  const [shown, setShown] = useState(false);
  const last = useRef(0);
  /** Already tried once more without the cache (a bad cached copy must never freeze the screen). */
  const retried = useRef(false);
  // The copy on the iPhone if it's there (plays at once), else ImageKit (cached as it plays).
  const [local] = useState(localMeetMoodsVideo);
  const player = useVideoPlayer(still ? null : local ? { uri: local } : { uri: meetMoodsVideoUri(), useCaching: true }, (p) => {
    p.muted = true;
    p.loop = false;
    p.timeUpdateEventInterval = 0.05;
  });

  useEventListener(player, 'statusChange', ({ status }) => {
    if (status === 'readyToPlay' && last.current === 0) player.play();
    if (status === 'error') {
      // First failure: maybe a bad copy in the video cache. Try once more straight from ImageKit;
      // then the still frame.
      if (!retried.current && !still) {
        retried.current = true;
        if (local) dropLocalMeetMoodsVideo();
        player.replaceAsync({ uri: meetMoodsVideoUri(), useCaching: false }).catch(() => {});
        return;
      }
      setFailed(true);
      onAct('finale');
      onOutro();
      onEnd();
    }
  });
  useEventListener(player, 'playToEnd', () => {
    onAct('finale');
    onOutro();
    onEnd();
  });
  // The line under the title and the haptics follow the film's own clock.
  useEventListener(player, 'timeUpdate', ({ currentTime: now }) => {
    const before = last.current;
    last.current = now;
    const crossed = (at: number) => before < at && now >= at;
    if (THUDS.some(crossed)) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    else if (TICKS.some(crossed)) Haptics.selectionAsync().catch(() => {});
    if (crossed(FILM.outroAt)) onOutro();
    onAct(now >= FILM.finaleAt ? 'finale' : now >= FILM.moodsAt ? 'moods' : 'alive');
  });

  const frame = (which: 'start' | 'end') => (
    // No fade: the frame was downloaded at app start, so it's there the moment the screen opens.
    <Image source={{ uri: meetMoodsFrameUri(which) }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" transition={0} priority="high" />
  );
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: SCENE_BG }]} pointerEvents="none">
      {still || failed ? (
        frame('end')
      ) : (
        <>
          {!shown && frame('start')}
          <View style={[StyleSheet.absoluteFill, { opacity: shown ? 1 : 0 }]}>
            <VideoView
              player={player}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              nativeControls={false}
              allowsPictureInPicture={false}
              onFirstFrameRender={() => setShown(true)}
            />
          </View>
        </>
      )}
    </View>
  );
}

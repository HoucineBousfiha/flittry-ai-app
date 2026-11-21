import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import { meetMoodsVideoUri } from '@/lib/imagekit';

/**
 * Meet the Moods' film (screen 4, `MeetMoodsFilm`), downloaded to the iPhone while the first screens
 * show, so the scene starts the moment its screen opens instead of streaming then. The download
 * only lands once complete (a cut connection leaves no half file). The name follows the film's
 * version (`?v=` in `meetMoodsVideoUri`): a new film is fetched again. In the cache folder, so iOS
 * may clear it; the screen then streams from ImageKit as before.
 */
const version = new URL(meetMoodsVideoUri()).searchParams.get('v') ?? '0';
const fileName = `meet-moods-v${version}.mp4`;

let downloading = false;

function localFile() {
  return new File(Paths.cache, fileName);
}

/** The film on the iPhone, or null (not downloaded yet, or the cache was cleared). */
export function localMeetMoodsVideo(): string | null {
  if (Platform.OS === 'web') return null;
  try {
    const file = localFile();
    return file.exists ? file.uri : null;
  } catch {
    return null;
  }
}

/** Starts downloading the film in the background (once; nothing if it's already here). Never throws. */
export function prefetchMeetMoodsVideo() {
  if (Platform.OS === 'web' || downloading || localMeetMoodsVideo()) return;
  downloading = true;
  File.downloadFileAsync(meetMoodsVideoUri(), localFile(), { idempotent: true })
    .catch(() => null)
    .finally(() => {
      downloading = false;
    });
}

/** The copy on the iPhone couldn't play: deleted, so the next launch downloads it again. */
export function dropLocalMeetMoodsVideo() {
  try {
    const file = localFile();
    if (file.exists) file.delete();
  } catch {
    // Nothing to do: the screen streams from ImageKit.
  }
}

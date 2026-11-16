import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { Easing, Keyframe } from 'react-native-reanimated';

import { isRTL } from '@/i18n';
import { mascotUri } from '@/lib/imagekit';
import { Fonts, ONBOARDING_MOODS, useTheme, type MoodId } from '@/theme';

import { EXPRESSIONS } from './mascotExpressions';
import { useOB } from './tokens';
import { Text } from '@/components/AppText';

/**
 * Each mascot file has a different canvas (Playful has sparkles on the right, Chill has
 * zzz on top). `ball` is the ball's box inside the file, in file pixels (measured on the
 * source PNGs), so every ball renders at exactly `size` and rows space evenly; the extras
 * simply stick out of the box.
 */
const FILES: Record<MoodId, { W: number; H: number; ball: { x: number; y: number; w: number; h: number } }> = {
  sweet: { W: 458, H: 440, ball: { x: 1, y: 1, w: 456, h: 438 } },
  sassy: { W: 444, H: 430, ball: { x: 0, y: 0, w: 444, h: 430 } },
  playful: { W: 488, H: 447, ball: { x: 0, y: 12, w: 451, h: 434 } },
  chill: { W: 441, H: 458, ball: { x: 1, y: 40, w: 440, h: 417 } },
  confident: { W: 442, H: 433, ball: { x: 0, y: 0, w: 441, h: 432 } },
};

/**
 * Screen 1 hero set (design/onboarding/screen-1-mascots, cut by scripts/cut-mascots.py).
 * Same idea: file size + ball box in file pixels.
 */
const HERO_FILES: typeof FILES = {
  sweet: { W: 466, H: 462, ball: { x: 9, y: 9, w: 448, h: 444 } },
  playful: { W: 447, H: 454, ball: { x: 9, y: 42, w: 400, h: 403 } },
  sassy: { W: 459, H: 456, ball: { x: 9, y: 9, w: 441, h: 438 } },
  chill: { W: 430, H: 495, ball: { x: 9, y: 84, w: 412, h: 402 } },
  confident: { W: 463, H: 459, ball: { x: 9, y: 9, w: 445, h: 441 } },
};

/**
 * Ball-only crop (no sparkles / zzz), cut on ImageKit and masked to a circle.
 * Pixel boxes measured on the source files.
 */
export const BALL_CROP: Partial<Record<MoodId, string>> = {
  playful: 'cm-extract,x-0,y-12,w-450,h-433:r-max',
  chill: 'cm-extract,x-1,y-40,w-440,h-416:r-max',
};

/**
 * Realistic gray ground shadow: a wide, soft falloff with a slightly stronger core
 * right under the ball. Size: 0.92 × 0.24 of the ball.
 */
export function ContactShadow({ size, style }: { size: number; style?: ViewStyle }) {
  const gray = useTheme().scheme === 'dark' ? '0, 0, 0' : '96, 96, 104';
  return (
    <View style={[{ width: size * 0.92, height: size * 0.24, alignItems: 'center', justifyContent: 'center' }, style]}>
      <View
        style={[
          StyleSheet.absoluteFill,
          { backgroundImage: `radial-gradient(ellipse, rgba(${gray}, 0.2) 0%, rgba(${gray}, 0.08) 42%, rgba(${gray}, 0) 70%)` },
        ]}
      />
      <View
        style={{
          width: '62%',
          height: '52%',
          backgroundImage: `radial-gradient(ellipse, rgba(${gray}, 0.3) 0%, rgba(${gray}, 0.13) 40%, rgba(${gray}, 0) 70%)`,
        }}
      />
    </View>
  );
}

/** A mascot popping in, with a little overshoot. */
export const mascotIn = new Keyframe({
  0: { opacity: 0, transform: [{ translateY: 14 }, { scale: 0.55 }] },
  70: { opacity: 1, transform: [{ translateY: 0 }, { scale: 1.08 }], easing: Easing.out(Easing.cubic) },
  100: { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }] },
}).duration(300);

/** A mascot dropping away. */
export const mascotOut = new Keyframe({
  0: { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }] },
  100: { opacity: 0, transform: [{ translateY: 16 }, { scale: 0.7 }], easing: Easing.in(Easing.cubic) },
}).duration(160);

export type Overlay = 'none' | 'sweat' | 'hearts' | 'zzz';

type Props = {
  mood: MoodId;
  /** Ball diameter in points. */
  size: number;
  /** Colored floor glow under the ball. */
  glow?: boolean;
  overlay?: Overlay;
  blur?: number;
  /** Ball only: hides Playful's sparkles and Chill's zzz. */
  plain?: boolean;
  /** `hero`: the screen 1 artwork (bigger, glossier renders). */
  set?: 'default' | 'hero';
  /** Grayscale version (made by ImageKit from the same file). */
  gray?: boolean;
  /** One of this mood's 6 expressions (1-based, see nextExpression). */
  expression?: number;
  style?: ViewStyle;
};

/** A mood mascot, loaded from ImageKit and sized by its ball diameter. */
export function Mascot({ mood, size, glow = true, overlay = 'none', blur, plain, set = 'default', gray, expression, style }: Props) {
  const f = expression ? EXPRESSIONS[mood][expression - 1] : (set === 'hero' ? HERO_FILES : FILES)[mood];
  const crop = plain && set === 'default' && !expression ? BALL_CROP[mood] : undefined;
  // Scale so the ball (not the whole file) is `size` wide, then pin the ball to the box.
  const k = size / f.ball.w;
  const box = crop
    ? { width: size, height: size, left: 0, top: 0 }
    : { width: f.W * k, height: f.H * k, left: -f.ball.x * k, top: size - (f.ball.y + f.ball.h) * k };

  return (
    <View style={[{ width: size, height: size, alignItems: 'center' }, style]}>
      {glow && <ContactShadow size={size} style={{ position: 'absolute', bottom: -size * 0.18 }} />}
      <Image
        source={{ uri: mascotUri(mood, { set, expression, gray, crop }) }}
        priority="high"
        // `left` is measured from the right in RTL, and the file's ball isn't centered in it.
        style={{ position: 'absolute', ...box, left: isRTL ? size - box.width - box.left : box.left }}
        contentFit="contain"
        cachePolicy="memory-disk"
        blurRadius={blur}
      />
      {overlay === 'sweat' && (
        <SymbolView
          name="drop.fill"
          size={size * 0.24}
          type="palette"
          colors={['#8FD3FF']}
          style={[styles.abs, { right: size * 0.02, top: -size * 0.02, width: size * 0.24, height: size * 0.3 }]}
        />
      )}
      {overlay === 'hearts' && (
        <>
          <SymbolView name="heart.fill" size={size * 0.24} tintColor="#FF7FB0" style={[styles.abs, { right: -size * 0.04, top: -size * 0.1 }]} />
          <SymbolView name="heart.fill" size={size * 0.17} tintColor="#FF8FBA" style={[styles.abs, { right: -size * 0.18, top: size * 0.14 }]} />
        </>
      )}
      {overlay === 'zzz' && (
        <Text style={[styles.abs, styles.zzz, { fontSize: size * 0.17, top: -size * 0.18, left: size * 0.38 }]}>z z</Text>
      )}
    </View>
  );
}

type RowProps = {
  /** Defaults to the shared onboarding mascot-row size. */
  size?: number;
  gap?: number;
  overlay?: Overlay;
  plain?: boolean;
  style?: ViewStyle;
};

/** The five mascots in the onboarding order. */
export function MascotRow({ size: sizeProp, gap: gapProp, overlay, plain, style }: RowProps) {
  const ob = useOB();
  const size = sizeProp ?? ob.mascotRow.size;
  const gap = gapProp ?? ob.mascotRow.gap;
  return (
    <View style={[{ flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-end', gap }, style]}>
      {ONBOARDING_MOODS.map((m) => (
        <Mascot key={m} mood={m} size={size} overlay={overlay} plain={plain} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  abs: { position: 'absolute' },
  zzz: { fontFamily: Fonts.displayBold, color: '#8F7BF0', letterSpacing: -1, transform: [{ rotate: '-12deg' }] },
});

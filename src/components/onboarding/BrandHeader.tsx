import { Text, View, type ViewStyle } from 'react-native';

import { useT } from '@/i18n';
import { Fonts, tracking, useTheme } from '@/theme';

import { useOB } from './tokens';
import { Wordmark } from './Wordmark';

type Props = {
  /** `hero` is the big version on screen 1; `header` the top of every other step. */
  size?: 'hero' | 'header';
  style?: ViewStyle;
};

/**
 * The Flittry brand block: wordmark + slogan, centered on the same axis.
 * Same design everywhere in onboarding, only the scale changes.
 */
export function BrandHeader({ size = 'header', style }: Props) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const hero = size === 'hero';
  const width = hero ? ob.s(262) : ob.header.wordmarkWidth;
  // Slogan scales with the wordmark (hero: 262 pt logo → 19.5 pt slogan).
  const sloganSize = hero ? ob.s(19.5) : ob.s(13);

  return (
    <View style={[{ alignItems: 'center' }, style]}>
      <Wordmark width={width} />
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        style={{
          marginTop: hero ? ob.space.sm : ob.space.xs,
          fontFamily: Fonts.bodySemi,
          fontSize: sloganSize,
          letterSpacing: tracking(0.1),
          color: t.ink,
          textAlign: 'center',
        }}>
        {tr.brand.slogan}
      </Text>
    </View>
  );
}

import type { ReactNode } from 'react';
import { type TextStyle } from 'react-native';

import { Fonts, useTheme } from '@/theme';

import { useOB } from './tokens';
import { Text } from '@/components/AppText';

type Props = { children: ReactNode; style?: TextStyle; align?: TextStyle['textAlign'] };

/** Splits text on **double stars**, drawing the words between them with `style`. */
export function emphasize(text: string, style: TextStyle): ReactNode {
  return text.split('**').map((part, i) => (
    <Text key={i} style={i % 2 ? style : undefined}>
      {part}
    </Text>
  ));
}

/** Screen heading. `hero` is for the big moments (Meet the Moods, Here's what we heard). */
export function Title({ children, style, align = 'center', hero }: Props & { hero?: boolean }) {
  const t = useTheme();
  const ob = useOB();
  const v = hero ? ob.titleHero : ob.title;
  // Keep the designed line breaks; shrink a little instead of wrapping on narrow phones.
  const lines = typeof children === 'string' ? children.split('\n').length : undefined;
  return (
    <Text
      accessibilityRole="header"
      numberOfLines={lines}
      adjustsFontSizeToFit={!!lines}
      minimumFontScale={0.8}
      style={[{ fontFamily: Fonts.displayBold, fontSize: v.size, lineHeight: v.line, color: t.ink, textAlign: align }, style]}>
      {children}
    </Text>
  );
}

/** Muted line under a heading. */
export function Subtitle({ children, style, align = 'center' }: Props) {
  const t = useTheme();
  const ob = useOB();
  return (
    <Text style={[{ fontFamily: Fonts.body, fontSize: ob.subtitle.size, lineHeight: ob.subtitle.line, color: t.inkMuted, textAlign: align }, style]}>
      {children}
    </Text>
  );
}

/** Regular reading text (cards, summaries). */
export function Body({ children, style, align = 'left' }: Props) {
  const t = useTheme();
  const ob = useOB();
  return (
    <Text style={[{ fontFamily: Fonts.body, fontSize: ob.body.size, lineHeight: ob.body.line, color: t.ink, textAlign: align }, style]}>
      {children}
    </Text>
  );
}

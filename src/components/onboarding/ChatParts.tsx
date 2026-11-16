import { SymbolView } from 'expo-symbols';
import { useEffect, useState, type ComponentProps } from 'react';
import { Pressable, View } from 'react-native';
import Animated, {
  Easing,
  Keyframe,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { useT } from '@/i18n';
import { Fonts, useTheme } from '@/theme';

import { useOB } from './tokens';
import { Text } from '@/components/AppText';

/** A message arriving: quick, flat pop (no bounce), like a received text. */
export const receive = new Keyframe({
  0: { opacity: 0, transform: [{ translateY: 10 }, { scale: 0.92 }] },
  100: { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }], easing: Easing.out(Easing.cubic) },
}).duration(220);

/** Presence green (status color, not a mood color). */
const ONLINE = '#34C759';

/** Sam's avatar, name and status: the conversation shared by screens 3 and 5. */
export function ChatHeader({ typing, status }: { typing?: boolean; status?: string }) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const avatar = ob.s(30);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: ob.s(10) }}>
      <View
        style={{
          width: avatar,
          height: avatar,
          borderRadius: avatar / 2,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundImage: 'linear-gradient(135deg, #CBB2F9 0%, #EFC3FD 100%)',
        }}>
        <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(14), color: '#2A1B5E' }}>{tr.chat.initial}</Text>
        <View
          style={{
            position: 'absolute',
            right: -ob.s(1),
            bottom: -ob.s(1),
            width: ob.s(11),
            height: ob.s(11),
            borderRadius: ob.s(6),
            backgroundColor: ONLINE,
            borderWidth: ob.s(2),
            borderColor: t.scheme === 'dark' ? '#2A1F4F' : '#FFFFFF',
          }}
        />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(15), color: t.ink }}>{tr.chat.name}</Text>
        <Text style={{ fontFamily: Fonts.body, fontSize: ob.s(11.5), color: typing ? t.accent : t.inkMuted }}>{typing ? tr.chat.typing : (status ?? tr.chat.waiting)}</Text>
      </View>
    </View>
  );
}

/** Sam's message bubble. */
export function IncomingBubble({ text }: { text?: string }) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  return (
    <View
      style={{
        paddingHorizontal: ob.s(14),
        paddingVertical: ob.s(9),
        borderRadius: ob.s(18),
        borderBottomLeftRadius: ob.s(5),
        backgroundColor: t.bubble,
        boxShadow: '0 4px 12px rgba(122,77,240,0.12)',
      }}>
      <Text style={{ fontFamily: Fonts.body, fontSize: ob.s(16), color: t.ink }}>{text ?? tr.chat.opening}</Text>
    </View>
  );
}

/** The user's sent message. */
export function OutgoingBubble({ text }: { text: string }) {
  const t = useTheme();
  const ob = useOB();
  return (
    <View
      style={{
        paddingHorizontal: ob.s(14),
        paddingVertical: ob.s(9),
        borderRadius: ob.s(18),
        borderBottomRightRadius: ob.s(5),
        backgroundImage: t.primaryGradient,
        boxShadow: '0 4px 12px rgba(91,57,227,0.25)',
      }}>
      <Text style={{ fontFamily: Fonts.bodySemi, fontSize: ob.s(16), color: t.onPrimary }}>{text}</Text>
    </View>
  );
}

/**
 * The reply being written, with cursor, placeholder and send button (active with `onSend`).
 * With `onWrap` it allows two lines and reports when the text wraps, so the parent can
 * animate the height through `style`.
 */
export function ReplyField({
  text,
  onSend,
  onWrap,
  style,
}: {
  text: string;
  onSend?: () => void;
  onWrap?: (wrapped: boolean) => void;
  style?: ComponentProps<typeof Animated.View>['style'];
}) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const [lineCount, setLineCount] = useState(1);
  const hasText = text.length > 0;
  const auto = !!onWrap;
  const wrapped = auto && hasText && lineCount > 1;

  useEffect(() => {
    onWrap?.(wrapped);
  }, [onWrap, wrapped]);

  return (
    <Animated.View
      style={[
        {
          minHeight: ob.s(46),
          borderRadius: ob.s(23),
          flexDirection: 'row',
          alignItems: 'center',
          paddingLeft: ob.s(16),
          paddingRight: ob.s(6),
          backgroundColor: t.bubble,
          borderWidth: 1.2,
          borderColor: t.rowBorder,
          boxShadow: '0 6px 16px rgba(122,77,240,0.12)',
        },
        style,
      ]}>
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}>
        <Text
          numberOfLines={auto ? 2 : 1}
          adjustsFontSizeToFit={!auto}
          minimumFontScale={0.85}
          onTextLayout={auto ? (e) => setLineCount(e.nativeEvent.lines.length) : undefined}
          style={{ flexShrink: 1, fontFamily: Fonts.body, fontSize: ob.s(auto ? 15 : 16), lineHeight: auto ? ob.s(20) : undefined, color: t.ink }}>
          {text}
        </Text>
        {/* Wrapped text has no single line end to sit on, so the cursor only shows on one line. */}
        {!wrapped && <Caret height={ob.s(20)} />}
        {!hasText && <Text style={{ fontFamily: Fonts.body, fontSize: ob.s(16), color: t.inkSoft }}>{tr.chat.message}</Text>}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={tr.common.send}
        disabled={!onSend || !hasText}
        onPress={onSend}
        hitSlop={8}
        style={({ pressed }) => ({
          width: ob.s(34),
          height: ob.s(34),
          borderRadius: ob.s(17),
          alignItems: 'center',
          justifyContent: 'center',
          opacity: pressed ? 0.75 : 1,
          backgroundColor: hasText ? t.violetDeep : undefined,
          backgroundImage: hasText ? undefined : t.lockedGradient, // gray until there's text to send
        })}>
        <SymbolView name="arrow.up" size={ob.s(15)} weight="bold" tintColor="#FFFFFF" />
      </Pressable>
    </Animated.View>
  );
}

/** Blinking text cursor. */
function Caret({ height }: { height: number }) {
  const t = useTheme();
  const reduceMotion = useReducedMotion();
  const o = useSharedValue(1);
  useEffect(() => {
    if (!reduceMotion) o.value = withRepeat(withSequence(withTiming(0, { duration: 450 }), withTiming(1, { duration: 450 })), -1);
  }, [o, reduceMotion]);
  const style = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={[{ width: 2, height, marginHorizontal: 1, borderRadius: 1, backgroundColor: t.violetDeep }, style]} />;
}

/** Sam's "typing…" bubble with three bouncing dots. */
export function TypingDots() {
  const t = useTheme();
  const ob = useOB();
  return (
    <View
      style={{
        alignSelf: 'flex-start',
        flexDirection: 'row',
        gap: ob.s(4),
        paddingHorizontal: ob.s(12),
        paddingVertical: ob.s(10),
        borderRadius: ob.s(16),
        borderBottomLeftRadius: ob.s(5),
        backgroundColor: t.bubble,
      }}>
      {[0, 1, 2].map((i) => (
        <Dot key={i} delay={i * 100} />
      ))}
    </View>
  );
}

function Dot({ delay }: { delay: number }) {
  const t = useTheme();
  const ob = useOB();
  const y = useSharedValue(0);
  useEffect(() => {
    y.value = withDelay(delay, withRepeat(withSequence(withTiming(-3, { duration: 180 }), withTiming(0, { duration: 180 })), -1));
  }, [y, delay]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return <Animated.View style={[{ width: ob.s(6), height: ob.s(6), borderRadius: 3, backgroundColor: t.inkSoft }, style]} />;
}

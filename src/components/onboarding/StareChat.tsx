import { useEffect, useRef, useState } from 'react';
import { View, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  FadeOut,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { DIR, useT } from '@/i18n';
import { Fonts, useTheme } from '@/theme';

import { ChatHeader, IncomingBubble, ReplyField, TypingDots, receive } from './ChatParts';
import { GlassCard } from './Surfaces';
import { useOB } from './tokens';
import { Text } from '@/components/AppText';

const TYPE_MS = 70;
const DELETE_MS = 28;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Ghost = { id: number; text: string; x: number; rot: number };

/**
 * Screen 3 "The Stare": a replayed memory of a late-night chat. Sam asks
 * "so… what are we?", the reply gets typed, deleted, typed again; every deleted
 * draft floats away like a thought you didn't send.
 */
export function StareChat({ style }: { style?: ViewStyle }) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const reduceMotion = useReducedMotion();
  const drafts = tr.stare.drafts;

  const [showIncoming, setShowIncoming] = useState(reduceMotion);
  const [samTyping, setSamTyping] = useState(false);
  const [draft, setDraft] = useState(reduceMotion ? drafts[0] : '');
  const [ghosts, setGhosts] = useState<Ghost[]>([]);
  const ghostId = useRef(0);

  useEffect(() => {
    if (reduceMotion) return;
    let alive = true;

    const releaseGhost = (text: string) => {
      const id = ++ghostId.current;
      const ghost = { id, text, x: (id % 3) * 22 - 10, rot: id % 2 ? 4 : -4 };
      setGhosts((g) => [...g.slice(-3), ghost]);
      setTimeout(() => alive && setGhosts((g) => g.filter((x) => x.id !== id)), 2600);
    };

    (async () => {
      // Sam types first… then the message lands.
      await sleep(400);
      if (!alive) return;
      setSamTyping(true);
      await sleep(700);
      if (!alive) return;
      setSamTyping(false);
      setShowIncoming(true);
      await sleep(1800);

      for (let round = 0; alive; round++) {
        for (const text of drafts) {
          for (let i = 1; i <= text.length && alive; i++) {
            setDraft(text.slice(0, i));
            await sleep(TYPE_MS + (text[i - 1] === ' ' ? 60 : 0));
          }
          await sleep(text === drafts[drafts.length - 1] ? 1400 : 850);
          if (!alive) return;
          releaseGhost(text);
          for (let i = text.length - 1; i >= 0 && alive; i--) {
            setDraft(text.slice(0, i));
            await sleep(DELETE_MS);
          }
          await sleep(500);
        }
        // Sam starts typing… then stops. The pressure is on.
        if (!alive) return;
        setSamTyping(true);
        await sleep(1800);
        setSamTyping(false);
        await sleep(700);
      }
    })();

    return () => {
      alive = false;
    };
  }, [reduceMotion, drafts]);

  return (
    <GlassCard style={{ padding: ob.s(18), overflow: 'hidden', ...style }}>
      {/* Memory vignette: soft fade on the edges, like a flashback */}
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          inset: 0,
          backgroundImage:
            t.scheme === 'dark'
              ? 'radial-gradient(ellipse at center, rgba(0,0,0,0) 55%, rgba(10,4,30,0.35) 100%)'
              : 'radial-gradient(ellipse at center, rgba(255,255,255,0) 55%, rgba(205,189,250,0.35) 100%)',
        }}
      />

      <ChatHeader typing={samTyping} />

      {/* Messages */}
      <View style={{ flex: 1, minHeight: ob.s(150), marginTop: ob.s(16), marginBottom: ob.s(12) }}>
        {/* The "Read" line arrives together with the message. */}
        {showIncoming && (
          <Animated.View entering={reduceMotion ? undefined : receive} style={{ alignSelf: 'flex-start', transformOrigin: 'left bottom' }}>
            <IncomingBubble />
            <Text style={{ marginTop: ob.s(5), marginLeft: ob.s(4), fontFamily: Fonts.bodySemi, fontSize: ob.s(11), color: t.inkMuted }}>{tr.chat.readFirst}</Text>
          </Animated.View>
        )}
        {samTyping && (
          <Animated.View entering={FadeInDown.duration(250)} exiting={FadeOut.duration(250)} style={{ marginTop: ob.s(8) }}>
            <TypingDots />
          </Animated.View>
        )}

        {/* Deleted drafts drifting away */}
        {ghosts.map((g) => (
          <GhostDraft key={g.id} text={g.text} x={g.x} rot={g.rot} />
        ))}
      </View>

      <ReplyField text={draft} />
    </GlassCard>
  );
}

/** A deleted draft, struck through, floating up and fading out. */
function GhostDraft({ text, x, rot }: { text: string; x: number; rot: number }) {
  const t = useTheme();
  const ob = useOB();
  const p = useSharedValue(0);
  // Plain numbers: worklets can't call JS functions like ob.s() on the UI thread.
  const rise = ob.s(110);
  // Drift up and slightly LEFT only, so the chip never slides into the card's clipped edge.
  const drift = -Math.abs(x);
  useEffect(() => {
    p.value = withTiming(1, { duration: 2400, easing: Easing.out(Easing.quad) });
  }, [p]);
  const style = useAnimatedStyle(() => ({
    opacity: p.value < 0.15 ? p.value / 0.15 : 1 - (p.value - 0.15) / 0.85,
    transform: [{ translateY: -p.value * rise }, { translateX: drift * p.value * DIR }, { rotate: `${rot * p.value}deg` }, { scale: 1 - p.value * 0.12 }],
  }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          right: ob.s(12),
          bottom: ob.s(6),
          maxWidth: '85%',
          paddingHorizontal: ob.s(12),
          height: ob.s(31),
          justifyContent: 'center',
          borderRadius: ob.s(11),
          backgroundColor: t.scheme === 'dark' ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.8)',
          boxShadow: '0 4px 10px rgba(122,77,240,0.1)',
        },
        style,
      ]}>
      <Text numberOfLines={1} style={{ fontFamily: Fonts.body, fontSize: ob.s(14.5), color: t.inkSoft, textDecorationLine: 'line-through' }}>
        {text}
      </Text>
    </Animated.View>
  );
}

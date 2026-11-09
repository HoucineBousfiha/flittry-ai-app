import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { IncomingBubble, OutgoingBubble, receive } from '@/components/onboarding/ChatParts';
import { OnboardingPage } from '@/components/onboarding/OnboardingPage';
import { getAnswers, saveAnswers } from '@/components/onboarding/answers';
import { goNext } from '@/components/onboarding/steps';
import { createShuffleBag } from '@/components/onboarding/shuffleBag';
import { GlassCard } from '@/components/onboarding/Surfaces';
import { useOB } from '@/components/onboarding/tokens';
import { Subtitle, Title } from '@/components/onboarding/Typography';
import { DIR, useT } from '@/i18n';
import type { Strings, StylePrompt } from '@/i18n/en';
import { Fonts, tracking, useTheme } from '@/theme';

type Side = 0 | 1;
type PairId = 'laugh' | 'emoji' | 'length' | 'vibe';

/** Display order of the switches. */
const PAIRS: PairId[] = ['emoji', 'length', 'vibe', 'laugh'];

const nextPrompt = createShuffleBag();

type Picks = Record<PairId, Side>;

/** The reply to `prompt`, written the way the picks say you text. */
function preview(prompt: StylePrompt, p: Picks, words: Strings['style']): string {
  const sweet = p.vibe === 0;
  const body = prompt[p.length === 1 ? 'short' : 'long'][sweet ? 'sweet' : 'chaotic'];
  const emoji = p.emoji === 0 ? (sweet ? ' 🥰' : ' 🤪🔥') : '';
  // "lol" texters write all lowercase, no punctuation; "haha" texters laugh bigger and use "!".
  const text = p.laugh === 1 ? `${words.laughSmall} ${body.toLowerCase().replace(/[.,!،]/g, '')}` : `${words.laughBig} ${body}${/\p{L}$/u.test(body) ? '!' : ''}`;
  return `${text}${emoji}`;
}

/** Screen 12 — Texting style: four this-or-that switches and a live preview of your reply. */
export default function Style() {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const reduceMotion = useReducedMotion();
  const [picks, setPicks] = useState<Picks>(() => {
    const saved = getAnswers().style;
    return { laugh: saved.laugh === 'haha' ? 0 : 1, emoji: saved.emojis ? 0 : 1, length: saved.length === 'long' ? 0 : 1, vibe: saved.vibe === 'sweet' ? 0 : 1 };
  });
  const [changed, setChanged] = useState(false);
  const [promptIndex] = useState(() => nextPrompt(tr.style.prompts.length));
  const prompt = tr.style.prompts[promptIndex];
  const reply = preview(prompt, picks, tr.style);

  useEffect(() => {
    saveAnswers({
      style: { laugh: picks.laugh === 0 ? 'haha' : 'lol', emojis: picks.emoji === 0, length: picks.length === 0 ? 'long' : 'short', vibe: picks.vibe === 0 ? 'sweet' : 'chaotic' },
    });
  }, [picks]);

  const set = (id: PairId, side: Side) => {
    if (picks[id] === side) return;
    setPicks((p) => ({ ...p, [id]: side }));
    setChanged(true);
    Haptics.selectionAsync().catch(() => {});
  };

  return (
    <OnboardingPage primary={{ label: tr.common.continue, onPress: () => goNext('/onboarding/style') }}>
      <Title>{tr.style.title}</Title>
      <Subtitle style={{ marginTop: ob.space.xs }}>{tr.style.subtitle}</Subtitle>

      {/* Live preview */}
      <GlassCard style={{ marginTop: ob.space.lg, padding: ob.s(14), gap: ob.s(8) }}>
        <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(12), letterSpacing: tracking(0.8), color: t.inkMuted }}>{tr.style.howYoudReply}</Text>
        <View style={{ alignSelf: 'flex-start' }}>
          <IncomingBubble text={prompt.incoming} />
        </View>
        {/* Room for two lines, so the switches below never move */}
        <View style={{ minHeight: ob.s(66), alignItems: 'flex-end', justifyContent: 'flex-start' }}>
          <Animated.View key={reply} entering={reduceMotion || !changed ? undefined : receive} style={{ maxWidth: '88%', transformOrigin: 'right bottom' }}>
            <OutgoingBubble text={reply} />
          </Animated.View>
        </View>
      </GlassCard>

      <View style={{ marginTop: ob.space.lg, gap: ob.row.gap }}>
        {PAIRS.map((id) => (
          <Switch2 key={id} options={tr.style.pairs[id]} value={picks[id]} onChange={(side) => set(id, side)} />
        ))}
      </View>
    </OnboardingPage>
  );
}

/** Two-option switch: a violet pill slides to the picked side. */
function Switch2({ options, value, onChange }: { options: [string, string]; value: Side; onChange: (side: Side) => void }) {
  const t = useTheme();
  const ob = useOB();
  const reduceMotion = useReducedMotion();
  const [width, setWidth] = useState(0);
  const x = useSharedValue(value);
  const pad = ob.s(4);
  const h = ob.s(50);
  const half = (width - pad * 2) / 2;

  useEffect(() => {
    x.value = reduceMotion ? value : withTiming(value, { duration: 220, easing: Easing.out(Easing.cubic) });
  }, [value, x, reduceMotion]);
  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: half * x.value * DIR }] }));

  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{
        height: h,
        borderRadius: 999,
        padding: pad,
        flexDirection: 'row',
        backgroundColor: t.row,
        borderWidth: 1.2,
        borderColor: t.rowBorder,
        boxShadow: t.rowShadow,
      }}>
      {width > 0 && (
        <Animated.View
          style={[
            {
              position: 'absolute',
              left: pad,
              top: pad,
              width: half,
              height: h - pad * 2 - 2.4,
              borderRadius: 999,
              backgroundImage: t.primaryGradient,
              boxShadow: 'inset 0 1px 1px rgba(255,255,255,0.3), 0 4px 12px rgba(91,57,227,0.3)',
            },
            pill,
          ]}
        />
      )}
      {options.map((label, i) => {
        const on = value === i;
        return (
          <Pressable
            key={label}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            accessibilityLabel={label}
            onPress={() => onChange(i as Side)}
            style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.row.label, color: on ? t.onPrimary : t.ink }}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

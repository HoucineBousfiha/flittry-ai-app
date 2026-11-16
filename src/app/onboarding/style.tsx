import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';

import { IncomingBubble, OutgoingBubble, receive } from '@/components/onboarding/ChatParts';
import { OnboardingPage } from '@/components/onboarding/OnboardingPage';
import { picksToStyle, styleToPicks } from '@/components/onboarding/recap';
import { Segmented } from '@/components/onboarding/Segmented';
import { getAnswers, saveAnswers } from '@/components/onboarding/answers';
import { goNext } from '@/components/onboarding/steps';
import { requestRecap } from '@/lib/onboardingAi';
import { createShuffleBag } from '@/components/onboarding/shuffleBag';
import { GlassCard } from '@/components/onboarding/Surfaces';
import { useOB } from '@/components/onboarding/tokens';
import { Subtitle, Title } from '@/components/onboarding/Typography';
import { useT } from '@/i18n';
import type { Strings, StylePrompt } from '@/i18n/en';
import { Fonts, tracking, useTheme } from '@/theme';
import { Text } from '@/components/AppText';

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
  const [picks, setPicks] = useState<Picks>(() => styleToPicks(getAnswers().style));
  const [changed, setChanged] = useState(false);
  const [promptIndex] = useState(() => nextPrompt(tr.style.prompts.length));
  const prompt = tr.style.prompts[promptIndex];
  const reply = preview(prompt, picks, tr.style);

  useEffect(() => {
    saveAnswers({ style: picksToStyle(picks) });
  }, [picks]);

  const set = (id: PairId, side: Side) => {
    if (picks[id] === side) return;
    setPicks((p) => ({ ...p, [id]: side }));
    setChanged(true);
    Haptics.selectionAsync().catch(() => {});
  };

  return (
    <OnboardingPage
      primary={{
        label: tr.common.continue,
        onPress: () => {
          // Only if AI is already allowed (onboarding done again): else AI consent, next, starts it.
          requestRecap({ ...getAnswers(), style: picksToStyle(picks) });
          goNext('/onboarding/style');
        },
      }}>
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
          <Segmented key={id} options={tr.style.pairs[id]} value={picks[id]} onChange={(side) => set(id, side as Side)} />
        ))}
      </View>
    </OnboardingPage>
  );
}

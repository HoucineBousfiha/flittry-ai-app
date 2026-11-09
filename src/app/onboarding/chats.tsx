import * as Haptics from 'expo-haptics';
import type { SymbolViewProps } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';

import { Mascot, mascotIn, mascotOut } from '@/components/onboarding/Mascot';
import { nextExpression } from '@/components/onboarding/mascotExpressions';
import { OnboardingPage } from '@/components/onboarding/OnboardingPage';
import { getAnswers, saveAnswers } from '@/components/onboarding/answers';
import { goNext } from '@/components/onboarding/steps';
import { Chip, GlassCard } from '@/components/onboarding/Surfaces';
import { useOB } from '@/components/onboarding/tokens';
import { Subtitle, Title } from '@/components/onboarding/Typography';
import { useT } from '@/i18n';
import type { Strings } from '@/i18n/en';
import type { MoodId } from '@/theme';

/** Each suggestion, and the mascot that reacts when it's tapped. Ordered so the rows pack tightly. */
type ChipId = keyof Strings['chats']['chips'];

const CHIPS: { id: ChipId; icon: SymbolViewProps['name'] | 'ring'; mood: MoodId }[] = [
  { id: 'crush', icon: 'heart', mood: 'sassy' },
  { id: 'family', icon: 'house', mood: 'sweet' },
  { id: 'work', icon: 'briefcase', mood: 'confident' },
  { id: 'situationship', icon: 'questionmark.bubble', mood: 'chill' },
  { id: 'matches', icon: 'person', mood: 'confident' },
  { id: 'partner', icon: 'ring', mood: 'sweet' },
  { id: 'groups', icon: 'ellipsis.bubble', mood: 'playful' },
  { id: 'friends', icon: 'person.2', mood: 'playful' },
  { id: 'other', icon: 'ellipsis.circle', mood: 'chill' },
];

/** The face shown: the latest chip still selected, or Sweet when nothing is picked. */
function moodFor(picked: string[]): MoodId {
  const last = picked[picked.length - 1];
  return CHIPS.find((c) => c.id === last)?.mood ?? 'sweet';
}

/** Screen 8 — Who's in your chats? The mascot reacts to what you just tapped. */
export default function Chats() {
  const ob = useOB();
  const tr = useT();
  const reduceMotion = useReducedMotion();
  const [picked, setPicked] = useState<ChipId[]>(() => getAnswers().chats);
  const [face, setFace] = useState(() => ({ mood: 'sweet' as MoodId, expression: nextExpression('sweet') }));
  const size = ob.s(74);

  useEffect(() => saveAnswers({ chats: picked }), [picked]);

  const toggle = (id: ChipId) => {
    const next = picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id];
    const mood = moodFor(next);
    // A new random expression on every tap, so the same face doesn't keep coming back.
    setFace({ mood, expression: nextExpression(mood) });
    Haptics.selectionAsync().catch(() => {});
    setPicked(next);
  };

  return (
    <OnboardingPage background="hero" primary={{ label: picked.length ? tr.common.continue : tr.common.pickAtLeastOne, locked: picked.length === 0, onPress: () => goNext('/onboarding/chats') }}>
      <GlassCard style={{ padding: ob.card.padding, paddingTop: ob.space.xl }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View style={{ flexShrink: 1 }}>
            <Title align="left">{tr.chats.title}</Title>
            <Subtitle align="left" style={{ marginTop: ob.space.sm }}>
              {tr.chats.subtitle}
            </Subtitle>
          </View>
          <View style={{ width: size, height: size, marginRight: ob.s(6) }}>
            <Animated.View
              key={`${face.mood}-${face.expression}`}
              entering={reduceMotion ? undefined : mascotIn}
              exiting={reduceMotion ? undefined : mascotOut}
              style={{ position: 'absolute', left: 0, top: 0 }}>
              <Mascot mood={face.mood} expression={face.expression} size={size} />
            </Animated.View>
          </View>
        </View>

        <View style={{ marginTop: ob.space.xl, flexDirection: 'row', flexWrap: 'wrap', gap: ob.space.sm }}>
          {CHIPS.map((c) => (
            <Chip key={c.id} label={tr.chats.chips[c.id]} icon={c.icon} selected={picked.includes(c.id)} onPress={() => toggle(c.id)} />
          ))}
        </View>
      </GlassCard>
    </OnboardingPage>
  );
}

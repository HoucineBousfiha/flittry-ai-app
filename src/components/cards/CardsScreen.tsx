import * as Haptics from 'expo-haptics';
import { useCallback, useMemo, useRef, useState, type ComponentRef } from 'react';
import { FlatList, Pressable, View, useWindowDimensions } from 'react-native';

import { goBack, RoundButton } from '@/components/NotificationsScreen';
import { useAnswers } from '@/components/onboarding/answers';
import { PrimaryButton } from '@/components/onboarding/Buttons';
import { PersonaCard, cardsFor } from '@/components/onboarding/PersonaCard';
import { chosenMood } from '@/components/onboarding/recap';
import { Screen } from '@/components/onboarding/Screen';
import { ShareCardSheet } from '@/components/onboarding/ShareCardSheet';
import { useOB } from '@/components/onboarding/tokens';
import { ReportLink } from '@/components/report/ReportSheet';
import { isRTL, useT } from '@/i18n';
import { useCardRecap } from '@/lib/onboardingAi';
import { Fonts, MoodColors, ONBOARDING_MOODS, useTheme, type MoodId } from '@/theme';
import { Text } from '@/components/AppText';

/** A card is about 1.52 times as tall as it is wide (same as the share picker). */
const CARD_ASPECT = 1.52;

/**
 * Your Flittry cards (Profile, Settings): the cards made from the onboarding answers, one per mascot
 * (Sassy only for 18+), opening on the user's own mood. Swipe between them; Share opens the same
 * picker as onboarding (four styles, shared as an image). Taglines are the ones the AI wrote for the
 * user; if the answers changed since (Settings) and AI is allowed, new ones are asked for, else the
 * mascots' own taglines are shown.
 */
export function CardsScreen() {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const a = useAnswers();
  const { width } = useWindowDimensions();
  const s = tr.cards;

  const moods = useMemo<MoodId[]>(() => (a.adult ? ONBOARDING_MOODS : ONBOARDING_MOODS.filter((m) => m !== 'sassy')), [a.adult]);
  // The AI's title and taglines for these answers; asked for again if the answers changed (Settings).
  const recap = useCardRecap(a);
  const cards = useMemo(() => cardsFor(a, tr, recap), [a, tr, recap]);

  const start = Math.max(0, moods.indexOf(chosenMood(a)));
  const [index, setIndex] = useState(start);
  const mood = moods[Math.min(index, moods.length - 1)];
  const card = cards[mood];
  const [sharing, setSharing] = useState(false);
  const list = useRef<ComponentRef<typeof FlatList<MoodId>>>(null);

  // The card fits the space left between the title and the buttons.
  const [areaH, setAreaH] = useState(0);
  const cardW = Math.floor(Math.min(ob.s(300), width - ob.gutter * 2 - ob.s(24), (areaH - ob.s(28)) / CARD_ASPECT));

  // Stable: FlatList doesn't allow this callback to change.
  const onViewable = useCallback(({ viewableItems }: { viewableItems: { index?: number | null }[] }) => {
    const i = viewableItems[0]?.index;
    if (i == null) return;
    setIndex((current) => {
      if (current !== i) Haptics.selectionAsync().catch(() => {});
      return i;
    });
  }, []);

  return (
    <Screen gutterPt={ob.gutter}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: ob.space.sm }}>
        <RoundButton icon={isRTL ? 'chevron.right' : 'chevron.left'} label={tr.common.back} onPress={goBack} />
        <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ flex: 1, textAlign: 'center', fontFamily: Fonts.displayBold, fontSize: ob.s(24), color: t.ink }}>
          {s.title}
        </Text>
        <View style={{ width: ob.s(42) }} />
      </View>
      <Text style={{ marginTop: ob.space.xs, fontFamily: Fonts.body, fontSize: ob.subtitle.size, lineHeight: ob.subtitle.line, color: t.inkMuted, textAlign: 'center' }}>{s.subtitle}</Text>

      <View style={{ flex: 1, marginHorizontal: -ob.gutter }} onLayout={(e) => setAreaH(e.nativeEvent.layout.height)}>
        {areaH > 0 && cardW > 0 && (
          <FlatList<MoodId>
            ref={list}
            data={moods}
            keyExtractor={(m) => m}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            initialScrollIndex={start}
            getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
            onViewableItemsChanged={onViewable}
            viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
            renderItem={({ item, index: i }) => (
              <View accessible accessibilityLabel={tr.cards.pageA11y(tr.moods[item], i + 1, moods.length)} style={{ width, height: areaH, alignItems: 'center', justifyContent: 'center' }}>
                <PersonaCard data={cards[item]} width={cardW} />
              </View>
            )}
          />
        )}
      </View>

      {/* Which card is showing; tap a dot to go to it */}
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: ob.s(8), marginTop: ob.space.xs }}>
        {moods.map((m, i) => (
          <Pressable
            key={m}
            accessibilityRole="button"
            accessibilityLabel={tr.cards.pageA11y(tr.moods[m], i + 1, moods.length)}
            accessibilityState={{ selected: i === index }}
            hitSlop={8}
            onPress={() => list.current?.scrollToIndex({ index: i, animated: true })}
            style={{ width: i === index ? ob.s(20) : ob.s(8), height: ob.s(8), borderRadius: 999, backgroundColor: i === index ? MoodColors[m] : t.divider }}
          />
        ))}
      </View>

      <ReportLink
        style={{ alignSelf: 'center', marginTop: ob.space.sm }}
        target={{ kind: 'persona', screen: 'cards', mood, demo: !recap, content: [card.persona, card.tagline, card.texts].filter(Boolean).join(' · ') }}
      />
      <PrimaryButton label={s.share} onPress={() => setSharing(true)} style={{ marginTop: ob.space.sm, marginBottom: ob.space.sm }} />

      <ShareCardSheet data={card} visible={sharing} onClose={() => setSharing(false)} />
    </Screen>
  );
}

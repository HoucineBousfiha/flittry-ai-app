import { useLocalSearchParams, router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect } from 'react';
import { View } from 'react-native';

import { MemoryFilm } from '@/components/chatMemory/MemoryFilm';
import { OnboardingPage } from '@/components/onboarding/OnboardingPage';
import { useOB } from '@/components/onboarding/tokens';
import { Title, emphasize } from '@/components/onboarding/Typography';
import { useT } from '@/i18n';
import { markChatMemoryUnlockedShown } from '@/lib/chatMemory';
import { Fonts, useTheme } from '@/theme';
import { Text } from '@/components/AppText';

/**
 * Chat Memory, how it works: the motion loop (messages feed a memory, a reply that fits pops out),
 * one line, the paste-each-message habit and the privacy note. Opened two ways:
 * - `?unlocked=1`: once, right after "Subscription activated", as a feature Plus just unlocked
 *   ("Unlocked with Plus"; Chat Memory is already on there);
 * - from Settings → Chat Memory → How it works ("Flittry Plus").
 * Not part of onboarding: it's a Plus feature (Houcine, 2026-11-21).
 */
export default function ChatMemoryScreen() {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const m = tr.chatMemoryExplainer;
  const unlocked = useLocalSearchParams<{ unlocked?: string }>().unlocked === '1';
  useEffect(() => {
    if (unlocked) markChatMemoryUnlockedShown();
  }, [unlocked]);
  const close = () => (router.canGoBack() ? router.back() : router.replace('/home'));

  return (
    <OnboardingPage header={false} contentStyle={{ justifyContent: 'center', gap: ob.space.lg }} primary={{ label: m.done, onPress: close }}>
      <View>
        {/* Unlocked with Plus (just now), or simply a Flittry Plus feature (from Settings). */}
        <View style={{ alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: ob.s(6), marginBottom: ob.s(10), paddingVertical: ob.s(5), paddingHorizontal: ob.s(12), borderRadius: 999, backgroundImage: t.primaryGradient, backgroundColor: t.violetDeep }}>
          <SymbolView name={unlocked ? 'lock.open.fill' : 'crown.fill'} size={ob.s(13)} tintColor={t.gold} />
          <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(13), color: t.onPrimary }}>{unlocked ? m.unlocked : m.plus}</Text>
        </View>
        <Title>{emphasize(m.title, { color: t.accent })}</Title>
        <Text style={{ marginTop: ob.s(8), fontFamily: Fonts.bodySemi, fontSize: ob.s(18), lineHeight: ob.s(24), color: t.inkMuted, textAlign: 'center' }}>{m.subtitle}</Text>
      </View>
      <MemoryFilm />
      <View style={{ gap: ob.s(10) }}>
        <Text style={{ fontFamily: Fonts.body, fontSize: ob.s(15), lineHeight: ob.s(21), color: t.inkMuted, textAlign: 'center', paddingHorizontal: ob.s(8) }}>{m.about}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: ob.s(6) }}>
          <SymbolView name="lock.fill" size={ob.s(12)} tintColor={t.inkMuted} />
          <Text style={{ fontFamily: Fonts.bodySemi, fontSize: ob.caption.size, color: t.inkMuted }}>{m.private}</Text>
        </View>
      </View>
    </OnboardingPage>
  );
}

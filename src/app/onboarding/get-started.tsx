import { SymbolView } from 'expo-symbols';
import { Pressable, Text, View } from 'react-native';

import { BrandHeader } from '@/components/onboarding/BrandHeader';
import { LivingBackdrop } from '@/components/onboarding/LivingBackdrop';
import { MascotCluster } from '@/components/onboarding/MascotCluster';
import { OnboardingPage } from '@/components/onboarding/OnboardingPage';
import { goNext } from '@/components/onboarding/steps';
import { useOB } from '@/components/onboarding/tokens';
import { Fonts, useTheme } from '@/theme';

/** Screen 1 — Get started. */
export default function GetStarted() {
  const t = useTheme();
  const ob = useOB();

  return (
    <OnboardingPage
      background="hero"
      backdrop={<LivingBackdrop />}
      header={false}
      linkSlot={56}
      scroll={false}
      contentStyle={{ paddingTop: ob.space.md }}
      primary={{ label: 'Get started', onPress: () => goNext('/onboarding/get-started') }}
      secondary={{ prefix: 'Already have an account?', label: 'Log in' }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="App language: English"
        style={{
          alignSelf: 'center',
          height: ob.s(40),
          paddingHorizontal: ob.s(18),
          borderRadius: 999,
          flexDirection: 'row',
          alignItems: 'center',
          gap: ob.space.sm,
          backgroundColor: t.glass,
          borderWidth: 1.5,
          borderColor: t.glassBorder,
          boxShadow: t.rowShadow,
        }}>
        <SymbolView name="globe" size={ob.s(18)} tintColor={t.ink} />
        <Text style={{ fontFamily: Fonts.bodySemi, fontSize: ob.subtitle.size, color: t.ink }}>English</Text>
        <SymbolView name="chevron.down" size={ob.s(11)} tintColor={t.ink} weight="semibold" />
      </Pressable>

      {/* Mascots fill the space between the language pill and the wordmark, scaled to fit. */}
      <View style={{ flex: 1, marginVertical: ob.space.md, marginHorizontal: -ob.gutter / 2 }}>
        <MascotCluster />
      </View>

      <BrandHeader size="hero" style={{ marginBottom: ob.space.xxl }} />
    </OnboardingPage>
  );
}

import { Image } from 'expo-image';
import { Pressable, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/onboarding/Buttons';
import { OnboardingPage } from '@/components/onboarding/OnboardingPage';
import { goNext } from '@/components/onboarding/steps';
import { GlassCard } from '@/components/onboarding/Surfaces';
import { useOB } from '@/components/onboarding/tokens';
import { Title } from '@/components/onboarding/Typography';
import { emojiUri, markUri } from '@/lib/imagekit';
import { Fonts, MoodColors, useTheme } from '@/theme';

/** Hero art size: design/onboarding/notifcation-illus/ring-hero.png, cleaned by scripts/clean-hero.py. */
const HERO_RATIO = 1279 / 780;

/** What the user gets: 3D icon, its soft circle color, text. */
const PERKS: { uri?: string; tint: string; label: string }[] = [
  { uri: markUri('star-sky'), tint: MoodColors.chill, label: 'Discover new features' },
  { uri: markUri('heart-pink'), tint: MoodColors.sweet, label: 'Get helpful tips' },
  { uri: emojiUri('sassy'), tint: MoodColors.sassy, label: 'Never miss important updates' },
  // No image: drawn by CalendarIcon.
  { tint: MoodColors.sweet, label: 'Know before your free trial ends' },
];

/**
 * Allow notifications: bell hero, what the user gets, Allow / Not now.
 * "Allow" will ask for permission once expo-notifications is added (M9).
 */
export default function Notifications() {
  const t = useTheme();
  const ob = useOB();
  const next = () => goNext('/onboarding/notifications');
  const heroW = ob.s(268);
  const pink = MoodColors.sweet;

  return (
    <OnboardingPage
      // Equal gaps around the three blocks (hero, text, list); scrolls on small phones.
      contentStyle={{ justifyContent: 'space-evenly', paddingVertical: 0 }}
      linkSlot={0}
      primary={{ label: 'Allow' }}
      footer={
        <View>
          <PrimaryButton label="Allow" onPress={next} />
          <Pressable accessibilityRole="button" onPress={next} hitSlop={10} style={{ alignSelf: 'center', marginTop: ob.space.lg, marginBottom: ob.space.sm }}>
            <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(19), color: t.accent, textDecorationLine: 'underline' }}>Not now</Text>
          </Pressable>
        </View>
      }>
      {/* Hero, on a soft glow with a floor shadow so it sits in the page */}
      <View style={{ alignSelf: 'center', width: heroW, height: heroW / HERO_RATIO, alignItems: 'center' }}>
        <View
          style={{
            position: 'absolute',
            top: -ob.s(10),
            width: heroW * 1.05,
            height: heroW * 0.72,
            borderRadius: 999,
            backgroundImage: `radial-gradient(ellipse, ${pink}33 0%, ${pink}00 70%)`,
          }}
        />
        <View
          style={{
            position: 'absolute',
            bottom: -ob.s(8),
            width: heroW * 0.52,
            height: ob.s(22),
            borderRadius: 999,
            backgroundImage: `radial-gradient(ellipse, ${t.accent}55 0%, ${t.accent}00 72%)`,
          }}
        />
        <Image source={{ uri: markUri('notif-hero') }} style={{ width: heroW, height: heroW / HERO_RATIO }} contentFit="contain" cachePolicy="memory-disk" />
      </View>

      <View>
        <Title>
          Allow Flittry to send{'\n'}you <Text style={{ color: t.accent }}>notifications</Text>
        </Title>

        <Text style={{ marginTop: ob.s(10), fontFamily: Fonts.bodySemi, fontSize: ob.s(19), lineHeight: ob.s(25), color: t.ink, textAlign: 'center' }}>
          {'Get notified about helpful tips\nand updates from Flittry.'}
        </Text>
      </View>

      {/* What you get */}
      <GlassCard radius={ob.s(20)} style={{ alignSelf: 'center', paddingVertical: ob.s(14), paddingHorizontal: ob.s(18), gap: ob.s(10) }}>
        {PERKS.map((p) => (
          <View key={p.label} style={{ flexDirection: 'row', alignItems: 'center', gap: ob.s(12) }}>
            <View style={{ width: ob.s(32), height: ob.s(32), borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: `${p.tint}2E` }}>
              {p.uri ? <Image source={{ uri: p.uri }} style={{ width: ob.s(22), height: ob.s(22) }} contentFit="contain" cachePolicy="memory-disk" /> : <CalendarIcon size={ob.s(19)} />}
            </View>
            <Text style={{ fontFamily: Fonts.bodySemi, fontSize: ob.s(16), color: t.ink }}>{p.label}</Text>
          </View>
        ))}
      </GlassCard>
    </OnboardingPage>
  );
}

/** The calendar from the design: dark top band, two rings, a few dates. */
function CalendarIcon({ size }: { size: number }) {
  const t = useTheme();
  const u = size / 24;
  const ring = { position: 'absolute', top: -3 * u, width: 3 * u, height: 6 * u, borderRadius: 2 * u, backgroundColor: t.ink } as const;
  const date = (right: number, top: number) => (
    <View key={`${right}-${top}`} style={{ position: 'absolute', right: right * u, top: top * u, width: 3 * u, height: 3 * u, borderRadius: 1.2 * u, backgroundColor: t.ink }} />
  );
  return (
    <View style={{ width: size, height: size }}>
      <View style={{ flex: 1, borderRadius: 6 * u, borderWidth: 2.2 * u, borderColor: t.ink, overflow: 'hidden' }}>
        <View style={{ height: 6.5 * u, backgroundColor: t.ink }} />
        {date(3, 10)}
        {date(8.4, 10)}
        {date(13.8, 14.6)}
        {date(8.4, 14.6)}
      </View>
      <View style={{ ...ring, left: 5.5 * u }} />
      <View style={{ ...ring, right: 5.5 * u }} />
    </View>
  );
}

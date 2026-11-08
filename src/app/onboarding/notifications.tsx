import { Text, View } from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';

import { Mascot } from '@/components/onboarding/Mascot';
import { OnboardingPage } from '@/components/onboarding/OnboardingPage';
import { goNext } from '@/components/onboarding/steps';
import { useOB } from '@/components/onboarding/tokens';
import { Subtitle, Title } from '@/components/onboarding/Typography';
import { Fonts } from '@/theme';

/**
 * Screen 21 — Allow notifications: a lock screen preview with a Flittry notification.
 * "Allow" will ask for permission once expo-notifications is added (M9).
 */
export default function Notifications() {
  const ob = useOB();
  const reduceMotion = useReducedMotion();
  const now = new Date();
  const date = now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  const time = now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M$/, '');

  return (
    <OnboardingPage header={false} scroll={false} contentStyle={{ justifyContent: 'center' }} primary={{ label: 'Allow', onPress: () => goNext('/onboarding/notifications') }}>
      <Title>{'Allow Flittry to send\nyou notifications'}</Title>

      {/* Lock screen preview */}
      <View
        style={{
          alignSelf: 'center',
          marginTop: ob.space.xl,
          width: ob.s(300),
          paddingTop: ob.s(24),
          paddingBottom: ob.s(18),
          paddingHorizontal: ob.s(14),
          borderRadius: ob.s(34),
          alignItems: 'center',
          backgroundImage: 'linear-gradient(170deg, #B49BFF 0%, #D7B8F7 55%, #F4C3E6 100%)',
          boxShadow: '0 18px 40px rgba(122,77,240,0.28)',
        }}>
        <Text style={{ fontFamily: Fonts.bodySemi, fontSize: ob.s(14), color: 'rgba(255,255,255,0.9)' }}>{date}</Text>
        <Text style={{ fontFamily: Fonts.displayBold, fontSize: ob.s(64), lineHeight: ob.s(70), color: '#FFFFFF' }}>{time}</Text>

        <Animated.View
          entering={reduceMotion ? undefined : FadeInDown.delay(600).duration(450)}
          style={{
            marginTop: ob.space.md,
            alignSelf: 'stretch',
            padding: ob.s(12),
            flexDirection: 'row',
            gap: ob.s(10),
            borderRadius: ob.s(20),
            backgroundColor: 'rgba(255,255,255,0.88)',
          }}>
          <Mascot mood="sweet" set="hero" size={ob.s(34)} glow={false} />
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(13.5), color: '#2A1B5E' }}>Flittry</Text>
              <Text style={{ fontFamily: Fonts.body, fontSize: ob.s(12), color: '#5D5288' }}>now</Text>
            </View>
            <Text style={{ fontFamily: Fonts.body, fontSize: ob.s(13.5), lineHeight: ob.s(18), color: '#2A1B5E' }}>Your Sweet misses you. Got someone to text back? 💗</Text>
          </View>
        </Animated.View>
        <View style={{ marginTop: ob.space.sm, alignSelf: 'stretch', height: ob.s(26), borderRadius: ob.s(13), backgroundColor: 'rgba(255,255,255,0.35)' }} />
      </View>

      <Subtitle style={{ marginTop: ob.space.lg }}>We’ll also remind you before your free trial ends.</Subtitle>
    </OnboardingPage>
  );
}

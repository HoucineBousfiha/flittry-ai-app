import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { ActivityIndicator, Alert, Modal, View } from 'react-native';

import { AuthSheet } from '@/components/auth/AuthSheet';
import { BrandHeader } from '@/components/onboarding/BrandHeader';
import { LanguagePicker } from '@/components/onboarding/LanguagePicker';
import { LivingBackdrop } from '@/components/onboarding/LivingBackdrop';
import { MascotCluster } from '@/components/onboarding/MascotCluster';
import { OnboardingPage } from '@/components/onboarding/OnboardingPage';
import { goNext } from '@/components/onboarding/steps';
import { useOB } from '@/components/onboarding/tokens';
import { useT } from '@/i18n';
import { AUTH_READY, useRestoreAccount } from '@/lib/auth';
import { Fonts, useTheme } from '@/theme';
import { Text } from '@/components/AppText';

/**
 * Screen 1 — Get started. "Already have an account? Log in" signs in, then brings the account's
 * settings to this phone and opens Home (or carries on with onboarding if the account never
 * finished it).
 */
export default function GetStarted() {
  const ob = useOB();
  const tr = useT();
  const restoreAccount = useRestoreAccount();
  const [signInOpen, setSignInOpen] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const running = useRef(false);

  // A function declaration, so "Try again" in the alert can run it again.
  async function restore() {
    if (running.current) return;
    running.current = true;
    setSignInOpen(false);
    setRestoring(true);
    const result = await restoreAccount();
    setRestoring(false);
    running.current = false;
    if (result === 'restored') router.replace('/home');
    else if (result === 'fresh') goNext('/onboarding/get-started');
    else
      // Never a dead end (App Review, 2.1(a)): try again, or carry on; the sign-in itself worked,
      // and the account is joined to this phone in the background (`AccountLinker`).
      Alert.alert(tr.auth.loginTitle, tr.auth.restoreFailed, [
        { text: tr.auth.restoreContinue, style: 'cancel', onPress: () => goNext('/onboarding/get-started') },
        { text: tr.auth.restoreRetry, onPress: () => void restore() },
      ]);
  }

  return (
    <OnboardingPage
      background="hero"
      backdrop={<LivingBackdrop />}
      header={false}
      linkSlot={56}
      scroll={false}
      contentStyle={{ paddingTop: ob.space.md }}
      primary={{ label: tr.getStarted.start, onPress: () => goNext('/onboarding/get-started') }}
      secondary={AUTH_READY ? { prefix: tr.getStarted.haveAccount, label: tr.getStarted.logIn, onPress: () => setSignInOpen(true) } : undefined}>
      <LanguagePicker />

      {/* Mascots fill the space between the language pill and the wordmark, scaled to fit. */}
      <View style={{ flex: 1, marginVertical: ob.space.md, marginHorizontal: -ob.gutter / 2 }}>
        <MascotCluster />
      </View>

      <BrandHeader size="hero" style={{ marginBottom: ob.space.xxl }} />

      {signInOpen && <AuthSheet visible onClose={() => setSignInOpen(false)} reason="login" onSignedIn={restore} />}
      <Restoring visible={restoring} />
    </OnboardingPage>
  );
}

/** While the account's settings come down. */
function Restoring({ visible }: { visible: boolean }) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: ob.space.md, backgroundColor: t.scrim }}>
        <View style={{ alignItems: 'center', gap: ob.space.md, paddingVertical: ob.space.xl, paddingHorizontal: ob.space.xxl, borderRadius: ob.s(24), backgroundColor: t.surfacePage }}>
          <ActivityIndicator color={t.accent} />
          <Text style={{ fontFamily: Fonts.bodySemi, fontSize: ob.s(16), color: t.ink, textAlign: 'center' }}>{tr.auth.restoring}</Text>
        </View>
      </View>
    </Modal>
  );
}

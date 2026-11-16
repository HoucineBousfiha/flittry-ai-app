import { useAuth, useSession, useUser } from '@clerk/expo';
import * as Haptics from 'expo-haptics';
import { Redirect } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, ScrollView, View } from 'react-native';

import { codeOf, Header, messageOf, SheetButton } from '@/components/auth/AuthSheet';
import { MIN_PASSWORD_LENGTH, NewPasswordFields, passwordProblem, useFieldStyle } from '@/components/auth/PasswordFields';
import { goBack, RoundButton } from '@/components/NotificationsScreen';
import { Screen } from '@/components/onboarding/Screen';
import { useOB } from '@/components/onboarding/tokens';
import { isRTL, useT } from '@/i18n';
import { AUTH_READY } from '@/lib/auth';
import { changePassword } from '@/lib/backend';
import { Fonts, useTheme } from '@/theme';
import { Text, TextInput } from '@/components/AppText';

type Step = 'sending' | 'code' | 'password' | 'done';

/**
 * Change password (Profile, email accounts): first a code sent to the account's email proves it's
 * the owner (Clerk's session re-verification), then the new password, twice, at least 8 characters.
 * Other devices are signed out. An account without a password yet creates one the same way.
 */
export function ChangePasswordScreen() {
  if (!AUTH_READY) return <Redirect href="/profile" />;
  return <ChangePassword />;
}

function ChangePassword() {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const { session } = useSession();
  const { user } = useUser();
  const { getToken } = useAuth();
  const field = useFieldStyle();
  const s = tr.password;
  const email = user?.primaryEmailAddress?.emailAddress ?? '';
  // Kept from the start, so the title doesn't change once the new password is saved.
  const [creating] = useState(() => !user?.passwordEnabled);
  const [step, setStep] = useState<Step>('sending');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const longEnough = password.length >= MIN_PASSWORD_LENGTH;
  const matches = repeat.length > 0 && password === repeat;

  /** Starts the re-verification and emails the code. */
  const sendCode = async () => {
    try {
      if (!session) throw new Error('no session');
      const verification = await session.startVerification({ level: 'first_factor' });
      if (verification.status === 'complete') return setStep('password');
      const factor = verification.supportedFirstFactors?.find((f) => f.strategy === 'email_code');
      if (!factor || !('emailAddressId' in factor)) throw new Error('no email code factor');
      await session.prepareFirstFactorVerification({ strategy: 'email_code', emailAddressId: factor.emailAddressId });
      setStep('code');
    } catch (e) {
      setStep('code');
      setError(messageOf(e, tr.auth.genericError));
    }
  };

  // The code goes out as soon as the screen opens.
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    sendCode();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on open
  }, []);

  const verify = async () => {
    if (!session || code.length < 6) return;
    setBusy(true);
    setError(null);
    try {
      const verification = await session.attemptFirstFactorVerification({ strategy: 'email_code', code });
      if (verification.status !== 'complete') throw new Error('not complete');
      Haptics.selectionAsync().catch(() => {});
      setStep('password');
    } catch (e) {
      setError(codeOf(e) === 'form_code_incorrect' ? s.codeWrong : messageOf(e, tr.auth.genericError));
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    const problem = passwordProblem(password, repeat, s);
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    // A fresh session token: it carries the email code just confirmed (the backend checks its age).
    const token = await getToken({ skipCache: true }).catch(() => null);
    const failure = token ? await changePassword(token, password) : 'network';
    setBusy(false);
    if (!failure) {
      // Refreshes "Create a password" → "Change password" on Profile.
      user?.reload().catch(() => {});
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      return setStep('done');
    }
    if (failure === 'reverification_required') {
      // The code is too old by now: a new one, then the same password again.
      setCode('');
      setStep('sending');
      return sendCode();
    }
    if (failure === 'form_password_pwned') return setError(s.pwned);
    if (failure === 'form_password_length_too_short' || failure === 'invalid_request') return setError(s.tooShort);
    setError(failure === 'network' ? s.network : tr.auth.genericError);
  };

  const resend = async () => {
    setError(null);
    setCode('');
    setBusy(true);
    await sendCode();
    setBusy(false);
  };

  return (
    <Screen gutterPt={ob.gutter}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: ob.space.sm }}>
        <RoundButton icon={isRTL ? 'chevron.right' : 'chevron.left'} label={tr.common.back} onPress={goBack} />
        <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={{ flex: 1, textAlign: 'center', fontFamily: Fonts.displayBold, fontSize: ob.s(22), color: t.ink }}>
          {creating ? s.createTitle : s.changeTitle}
        </Text>
        <View style={{ width: ob.s(42) }} />
      </View>

      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView
          style={{ flex: 1, marginHorizontal: -ob.gutter }}
          contentContainerStyle={{ paddingHorizontal: ob.gutter, paddingTop: ob.space.xl, paddingBottom: ob.space.xl, gap: ob.space.md }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          {step === 'sending' && (
            <View style={{ alignItems: 'center', gap: ob.space.md, paddingTop: ob.space.xxl }}>
              <ActivityIndicator color={t.accent} />
              <Text style={{ fontFamily: Fonts.bodySemi, fontSize: ob.s(16), color: t.inkMuted }}>{s.sending}</Text>
            </View>
          )}

          {step === 'code' && (
            <Header title={s.verifyTitle} subtitle={s.verifySubtitle(email)} icon="envelope.badge.fill">
              <TextInput
                value={code}
                onChangeText={(v) => {
                  setError(null);
                  setCode(v.replace(/\D/g, '').slice(0, 6));
                }}
                autoFocus
                keyboardType="number-pad"
                textContentType="oneTimeCode"
                autoComplete="one-time-code"
                onSubmitEditing={verify}
                placeholder="••••••"
                placeholderTextColor={t.inkSoft}
                selectionColor={t.violetDeep}
                accessibilityLabel={s.verifyTitle}
                style={[field, { textAlign: 'center', letterSpacing: 8, fontSize: ob.s(24) }]}
              />
              <SheetButton label={s.verify} kind="primary" onPress={verify} busy={busy} disabled={code.length < 6} />
              <SheetButton label={s.resend} kind="text" onPress={resend} disabled={busy} />
            </Header>
          )}

          {step === 'password' && (
            <Header title={creating ? s.createTitle : s.changeTitle} subtitle={s.newSubtitle} icon="key.fill">
              <NewPasswordFields
                password={password}
                repeat={repeat}
                onPassword={(v) => {
                  setError(null);
                  setPassword(v);
                }}
                onRepeat={(v) => {
                  setError(null);
                  setRepeat(v);
                }}
                onSubmit={save}
              />
              <SheetButton label={s.save} kind="primary" onPress={save} busy={busy} disabled={!longEnough || !matches} />
            </Header>
          )}

          {step === 'done' && (
            <Header title={s.doneTitle} subtitle={s.doneSubtitle} icon="checkmark.seal.fill">
              <SheetButton label={s.done} kind="primary" onPress={goBack} />
            </Header>
          )}

          {error && <Text style={{ textAlign: 'center', fontFamily: Fonts.bodySemi, fontSize: ob.caption.size + 1, color: t.danger }}>{error}</Text>}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

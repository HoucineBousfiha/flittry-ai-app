import { useAuth, useSignIn, useSignUp, useSSO, useUser } from '@clerk/expo';
import { useSignInWithApple } from '@clerk/expo/apple';
import * as Haptics from 'expo-haptics';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { NewPasswordFields, PasswordInput, passwordProblem, useFieldStyle } from '@/components/auth/PasswordFields';
import { Mascot } from '@/components/onboarding/Mascot';
import { useOB } from '@/components/onboarding/tokens';
import { useT } from '@/i18n';
import { AUTH_READY, useSignOut } from '@/lib/auth';
import { env } from '@/lib/env';
import { Fonts, ONBOARDING_MOODS, useTheme } from '@/theme';

/**
 * Why the sheet opened, for its title: the + on Home (create a mood), "I already have an account"
 * on Get started, or the one-time "Save your Flittry" offer after the paywall (with Not now).
 */
export type AuthReason = 'mood' | 'login' | 'save';

type Props = {
  visible: boolean;
  onClose: () => void;
  reason?: AuthReason;
  /** Called once signed in; the sheet then closes instead of showing "You're signed in". */
  onSignedIn?: () => void;
};

/**
 * The sign-in sheet (PLAN: Clerk with Apple, Google or email), opened from the + on Home's moods.
 * One flow for new and returning users: Apple (native sheet), Google (browser), or an email code.
 */
export function AuthSheet({ visible, onClose, reason = 'mood', onSignedIn }: Props) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();

  // The dim layer fades while the sheet slides (the Modal's own "slide" moved both together, and
  // left the screen undimmed behind the sheet's rounded corners). 0 = hidden, 1 = open.
  const shown = useSharedValue(0);
  /** How far the sheet is dragged down, and its height (to slide it fully off screen). */
  const drag = useSharedValue(0);
  const height = useSharedValue(900);

  useEffect(() => {
    if (!visible) return;
    drag.set(0);
    shown.set(0);
    shown.set(reduceMotion ? withTiming(1, { duration: 160 }) : withSpring(1, { damping: 24, stiffness: 240, mass: 0.9 }));
  }, [visible, reduceMotion, shown, drag]);

  /** Slides the sheet away, then tells the parent (backdrop tap, swipe down, Close, Android back). */
  const dismiss = useCallback(() => {
    shown.set(
      withTiming(0, { duration: 220 }, (done) => {
        'worklet';
        if (done) scheduleOnRN(onClose);
      }),
    );
  }, [shown, onClose]);

  // Swipe down to close: only downward moves start it, so taps on the buttons still work.
  const pan = usePanGesture({
    activeOffsetY: 8,
    failOffsetX: [-20, 20],
    onUpdate: (e) => {
      'worklet';
      drag.set(Math.max(0, e.translationY));
    },
    onDeactivate: (e) => {
      'worklet';
      if (drag.get() > Math.min(140, height.get() / 3) || e.velocityY > 900) {
        // Hand the drag over to the slide-out, from where the finger left it.
        shown.set(1 - drag.get() / height.get());
        drag.set(0);
        shown.set(
          withTiming(0, { duration: 180 }, (done) => {
            'worklet';
            if (done) scheduleOnRN(onClose);
          }),
        );
      } else {
        drag.set(withSpring(0, { damping: 22, stiffness: 260 }));
      }
    },
  });

  const backdropStyle = useAnimatedStyle(() => ({ opacity: shown.get() * (1 - Math.min(1, drag.get() / height.get())) }));
  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - shown.get()) * height.get() + drag.get() }] }));

  return (
    <Modal visible={visible} transparent animationType="none" statusBarTranslucent onRequestClose={dismiss}>
      {/* Gestures inside a Modal need their own root on iOS. */}
      <GestureHandlerRootView style={{ flex: 1 }}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: t.scrim }, backdropStyle]}>
          <Pressable accessibilityRole="button" accessibilityLabel={tr.auth.close} onPress={dismiss} style={{ flex: 1 }} />
        </Animated.View>
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1, justifyContent: 'flex-end' }} pointerEvents="box-none">
          <GestureDetector gesture={pan}>
            <Animated.View
              onLayout={(e) => height.set(e.nativeEvent.layout.height)}
              style={[
                {
                  paddingTop: ob.space.sm,
                  paddingHorizontal: ob.gutter,
                  // Just clear of the home indicator: the sheet ends where its content ends.
                  paddingBottom: Math.max(insets.bottom, ob.space.md) + ob.space.xs,
                  borderTopLeftRadius: ob.s(32),
                  borderTopRightRadius: ob.s(32),
                  borderCurve: 'continuous',
                  backgroundColor: t.surfacePage,
                  boxShadow: '0 -8px 30px rgba(40,20,120,0.18)',
                },
                sheetStyle,
              ]}>
              {/* The grab handle, with room around it so it's easy to catch. */}
              <View style={{ alignSelf: 'center', paddingVertical: ob.space.sm, marginBottom: ob.space.xs }}>
                <View style={{ width: ob.s(40), height: 5, borderRadius: 3, backgroundColor: t.divider }} />
              </View>
              {AUTH_READY ? <AuthContent onClose={dismiss} reason={reason} onSignedIn={onSignedIn} /> : <NotReady onClose={dismiss} />}
            </Animated.View>
          </GestureDetector>
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}

function NotReady({ onClose }: { onClose: () => void }) {
  const tr = useT();
  return (
    <Header title={tr.auth.moodTitle} subtitle={tr.auth.notReady}>
      <SheetButton label={tr.auth.close} onPress={onClose} kind="primary" />
    </Header>
  );
}

type Step = 'choose' | 'email' | 'password' | 'create' | 'verify' | 'trust' | 'resetCode' | 'resetPassword';

/** The signed-in check, then the steps. Only rendered inside ClerkProvider. */
function AuthContent({ onClose, reason, onSignedIn }: { onClose: () => void; reason: AuthReason; onSignedIn?: () => void }) {
  const { isSignedIn } = useAuth();
  // Signing in hands over to the caller (restore the account, or just close).
  useEffect(() => {
    if (isSignedIn && onSignedIn) onSignedIn();
  }, [isSignedIn, onSignedIn]);
  if (isSignedIn) return onSignedIn ? <ActivityIndicator style={{ marginVertical: 40 }} /> : <SignedIn onClose={onClose} />;
  return <SignInSteps reason={reason} onNotNow={onClose} />;
}

function SignedIn({ onClose }: { onClose: () => void }) {
  const tr = useT();
  const t = useTheme();
  const ob = useOB();
  const { user } = useUser();
  const signOut = useSignOut();
  const [busy, setBusy] = useState(false);
  const email = user?.primaryEmailAddress?.emailAddress;
  return (
    <Header title={tr.auth.doneTitle} subtitle={tr.auth.doneSubtitle} icon="checkmark.seal.fill">
      {email && <Text style={{ textAlign: 'center', fontFamily: Fonts.bodySemi, fontSize: ob.caption.size + 1, color: t.inkMuted }}>{tr.auth.signedInAs(email)}</Text>}
      <SheetButton label={tr.auth.close} onPress={onClose} kind="primary" />
      <SheetButton
        label={tr.auth.signOut}
        kind="text"
        busy={busy}
        onPress={async () => {
          setBusy(true);
          await signOut();
          setBusy(false);
        }}
      />
    </Header>
  );
}

const TITLES: Record<AuthReason, (tr: ReturnType<typeof useT>) => { title: string; subtitle: string }> = {
  mood: (tr) => ({ title: tr.auth.moodTitle, subtitle: tr.auth.moodSubtitle }),
  login: (tr) => ({ title: tr.auth.loginTitle, subtitle: tr.auth.loginSubtitle }),
  save: (tr) => ({ title: tr.auth.saveTitle, subtitle: tr.auth.saveSubtitle }),
};

/** Clerk's errors: the first one's message, or our generic line. */
export function messageOf(error: unknown, fallback: string): string {
  const e = error as { errors?: { longMessage?: string; message?: string }[]; longMessage?: string; message?: string } | null;
  return e?.errors?.[0]?.longMessage ?? e?.errors?.[0]?.message ?? e?.longMessage ?? fallback;
}
export const codeOf = (error: unknown) => (error as { errors?: { code?: string }[]; code?: string } | null)?.errors?.[0]?.code ?? (error as { code?: string } | null)?.code;

/**
 * Email accounts use a password. One flow for new and returning users:
 * email → (known) password, with Forgot password → code → new password twice
 *       → (new) password twice → code to confirm the email.
 * Apple and Google skip all of it.
 */
function SignInSteps({ reason, onNotNow }: { reason: AuthReason; onNotNow: () => void }) {
  const tr = useT();
  const t = useTheme();
  const ob = useOB();
  const { signIn, fetchStatus: signInStatus } = useSignIn();
  const { signUp, fetchStatus: signUpStatus } = useSignUp();
  const { startSSOFlow } = useSSO();
  const { startAppleAuthenticationFlow } = useSignInWithApple();
  const [step, setStep] = useState<Step>('choose');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'apple' | 'google' | null>(null);
  const fetching = signInStatus === 'fetching' || signUpStatus === 'fetching';
  const field = useFieldStyle();
  const address = email.trim();
  const fail = (e: unknown) => setError(messageOf(e, tr.auth.genericError));

  /** A new step starts without the last step's error or code. */
  const goTo = (next: Step) => {
    setError(null);
    setCode('');
    setStep(next);
  };

  const done = () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});

  const apple = async () => {
    setBusy('apple');
    setError(null);
    try {
      const { createdSessionId, setActive } = await startAppleAuthenticationFlow();
      if (createdSessionId && setActive) {
        await setActive({ session: createdSessionId });
        done();
      }
    } catch (e) {
      // Closing Apple's sheet isn't an error.
      if (codeOf(e) !== 'ERR_REQUEST_CANCELED') fail(e);
    } finally {
      setBusy(null);
    }
  };

  const google = async () => {
    setBusy('google');
    setError(null);
    try {
      const { createdSessionId, setActive } = await startSSOFlow({ strategy: 'oauth_google' });
      // No session and no error: the user closed the browser.
      if (createdSessionId && setActive) {
        await setActive({ session: createdSessionId });
        done();
      }
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  };

  /** Known email: its password. Unknown: create the account. */
  const continueWithEmail = async () => {
    if (!/^\S+@\S+\.\S+$/.test(address)) return setError(tr.auth.invalidEmail);
    setError(null);
    setPassword('');
    setRepeat('');
    const { error: e } = await signIn.create({ identifier: address });
    if (!e) return goTo('password');
    if (codeOf(e) === 'form_identifier_not_found') return goTo('create');
    fail(e);
  };

  /** Ends a sign-in: done, or one more email code when Clerk asks for it (a new device). */
  const finishSignIn = async () => {
    if (signIn.status === 'complete') {
      const { error: e } = await signIn.finalize();
      if (e) return fail(e);
      return done();
    }
    if (signIn.status === 'needs_client_trust' || signIn.status === 'needs_second_factor') {
      const { error: e } = await signIn.mfa.sendEmailCode();
      if (e) return fail(e);
      return goTo('trust');
    }
    setError(tr.auth.genericError);
  };

  const signInWithPassword = async () => {
    if (!password) return;
    setError(null);
    const { error: e } = await signIn.password({ identifier: address, password });
    if (e) return codeOf(e) === 'form_password_incorrect' ? setError(tr.auth.wrongPassword) : fail(e);
    await finishSignIn();
  };

  const verifyTrust = async () => {
    setError(null);
    const { error: e } = await signIn.mfa.verifyEmailCode({ code });
    if (e) return fail(e);
    await finishSignIn();
  };

  const forgotPassword = async () => {
    setError(null);
    const { error: e } = await signIn.resetPasswordEmailCode.sendCode();
    if (e) return fail(e);
    setPassword('');
    setRepeat('');
    goTo('resetCode');
  };

  const verifyReset = async () => {
    setError(null);
    const { error: e } = await signIn.resetPasswordEmailCode.verifyCode({ code });
    if (e) return fail(e);
    if (signIn.status !== 'needs_new_password') return setError(tr.auth.genericError);
    goTo('resetPassword');
  };

  const submitReset = async () => {
    const problem = passwordProblem(password, repeat, tr.password);
    if (problem) return setError(problem);
    setError(null);
    const { error: e } = await signIn.resetPasswordEmailCode.submitPassword({ password, signOutOfOtherSessions: true });
    if (e) return passwordError(e);
    await finishSignIn();
  };

  const createAccount = async () => {
    const problem = passwordProblem(password, repeat, tr.password);
    if (problem) return setError(problem);
    setError(null);
    const { error: e } = await signUp.create({ emailAddress: address, password });
    if (e) {
      // Made meanwhile (on another phone): sign in instead.
      if (codeOf(e) === 'form_identifier_exists') return goTo('password');
      return passwordError(e);
    }
    const { error: sendError } = await signUp.verifications.sendEmailCode();
    if (sendError) return fail(sendError);
    goTo('verify');
  };

  const verifySignUp = async () => {
    setError(null);
    const { error: e } = await signUp.verifications.verifyEmailCode({ code });
    if (e) return fail(e);
    if (signUp.status !== 'complete') return setError(tr.auth.genericError);
    const { error: finalizeError } = await signUp.finalize();
    if (finalizeError) return fail(finalizeError);
    done();
  };

  /** Clerk's password errors, in the app's words where we have them. */
  const passwordError = (e: unknown) => {
    const c = codeOf(e);
    if (c === 'form_password_pwned') return setError(tr.password.pwned);
    if (c === 'form_password_length_too_short') return setError(tr.password.tooShort);
    fail(e);
  };

  const resend = async () => {
    setError(null);
    const { error: e } =
      step === 'verify' ? await signUp.verifications.sendEmailCode() : step === 'trust' ? await signIn.mfa.sendEmailCode() : await signIn.resetPasswordEmailCode.sendCode();
    if (e) fail(e);
  };

  const newPassword = (onSubmit: () => void) => (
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
      onSubmit={onSubmit}
    />
  );

  /** The 6-digit code step (confirm a new email, a new device, or a password reset). */
  const codeStep = (title: string, onVerify: () => void, back: Step) => (
    <Header title={title} subtitle={tr.auth.codeSubtitle(address)}>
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
        onSubmitEditing={onVerify}
        placeholder="••••••"
        placeholderTextColor={t.inkSoft}
        selectionColor={t.violetDeep}
        accessibilityLabel={title}
        style={[field, { textAlign: 'center', letterSpacing: 8, fontSize: ob.s(24) }]}
      />
      <SheetButton label={tr.auth.verify} onPress={onVerify} kind="primary" busy={fetching} disabled={code.length < 6} />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <SheetButton label={tr.auth.back} onPress={() => goTo(back)} kind="text" />
        <SheetButton label={tr.auth.resend} onPress={resend} kind="text" />
      </View>
    </Header>
  );

  return (
    <>
      {step === 'choose' && (
        <Header title={TITLES[reason](tr).title} subtitle={TITLES[reason](tr).subtitle} mascots>
          {Platform.OS === 'ios' && env.appleSignIn && <SheetButton label={tr.auth.apple} onPress={apple} kind="apple" busy={busy === 'apple'} disabled={!!busy} />}
          <SheetButton label={tr.auth.google} onPress={google} kind="google" busy={busy === 'google'} disabled={!!busy} />
          <SheetButton label={tr.auth.email} onPress={() => goTo('email')} kind="primary" disabled={!!busy} icon="envelope.fill" />
          {reason === 'save' && <SheetButton label={tr.auth.notNow} onPress={onNotNow} kind="text" disabled={!!busy} />}
          <Legal />
        </Header>
      )}
      {step === 'email' && (
        <Header title={tr.auth.email} subtitle={tr.auth.emailSubtitle}>
          <TextInput
            value={email}
            onChangeText={(v) => {
              setError(null);
              setEmail(v);
            }}
            autoFocus
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            textContentType="username"
            autoComplete="email"
            returnKeyType="next"
            onSubmitEditing={continueWithEmail}
            placeholder={tr.auth.emailPlaceholder}
            placeholderTextColor={t.inkSoft}
            selectionColor={t.violetDeep}
            accessibilityLabel={tr.auth.email}
            style={field}
          />
          <SheetButton label={tr.auth.continue} onPress={continueWithEmail} kind="primary" busy={fetching} />
          <SheetButton label={tr.auth.back} onPress={() => goTo('choose')} kind="text" />
        </Header>
      )}
      {step === 'password' && (
        <Header title={tr.auth.passwordTitle} subtitle={tr.auth.passwordSubtitle(address)}>
          <PasswordInput
            value={password}
            onChange={(v) => {
              setError(null);
              setPassword(v);
            }}
            placeholder={tr.auth.passwordPlaceholder}
            kind="current"
            visible={showPassword}
            onToggleVisible={() => setShowPassword((v) => !v)}
            returnKey="done"
            onSubmit={signInWithPassword}
            autoFocus
          />
          <SheetButton label={tr.auth.signIn} onPress={signInWithPassword} kind="primary" busy={fetching} disabled={!password} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <SheetButton label={tr.auth.back} onPress={() => goTo('email')} kind="text" />
            <SheetButton label={tr.auth.forgot} onPress={forgotPassword} kind="text" />
          </View>
        </Header>
      )}
      {step === 'create' && (
        <Header title={tr.auth.createTitle} subtitle={tr.auth.createSubtitle(address)}>
          {newPassword(createAccount)}
          <SheetButton label={tr.auth.createAccount} onPress={createAccount} kind="primary" busy={fetching} disabled={!!passwordProblem(password, repeat, tr.password)} />
          <SheetButton label={tr.auth.back} onPress={() => goTo('email')} kind="text" />
        </Header>
      )}
      {step === 'verify' && codeStep(tr.auth.codeTitle, verifySignUp, 'create')}
      {step === 'trust' && codeStep(tr.auth.codeTitle, verifyTrust, 'password')}
      {step === 'resetCode' && codeStep(tr.auth.resetTitle, verifyReset, 'password')}
      {step === 'resetPassword' && (
        <Header title={tr.auth.newPasswordTitle} subtitle={tr.auth.newPasswordSubtitle}>
          {newPassword(submitReset)}
          <SheetButton label={tr.password.save} onPress={submitReset} kind="primary" busy={fetching} disabled={!!passwordProblem(password, repeat, tr.password)} />
        </Header>
      )}
      {error && <Text style={{ marginTop: ob.space.sm, textAlign: 'center', fontFamily: Fonts.bodySemi, fontSize: ob.caption.size + 1, color: t.danger }}>{error}</Text>}
      {/* Clerk's bot protection mounts here (required wherever a sign-up can start). */}
      <View nativeID="clerk-captcha" />
    </>
  );
}

/** Title, subtitle and the step's controls; the five mascots on the first step. */
export function Header({ title, subtitle, children, mascots, icon }: { title: string; subtitle: string; children: ReactNode; mascots?: boolean; icon?: SFSymbol }) {
  const t = useTheme();
  const ob = useOB();
  return (
    <View style={{ gap: ob.space.md }}>
      {mascots && (
        // Centered on one line, so the bigger Sassy sits in the middle of the row, not hanging below it.
        <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: ob.s(6), marginBottom: ob.space.xs }}>
          {ONBOARDING_MOODS.map((m) => (
            <Mascot key={m} mood={m} set="hero" size={ob.s(m === 'sassy' ? 52 : 42)} glow={false} />
          ))}
        </View>
      )}
      {icon && <SymbolView name={icon} size={ob.s(48)} tintColor={t.accent} style={{ alignSelf: 'center' }} />}
      <View style={{ gap: ob.space.xs }}>
        <Text accessibilityRole="header" style={{ textAlign: 'center', fontFamily: Fonts.displayBold, fontSize: ob.s(26), lineHeight: ob.title.line - ob.s(6), color: t.ink }}>
          {title}
        </Text>
        <Text style={{ textAlign: 'center', fontFamily: Fonts.body, fontSize: ob.subtitle.size - 1, lineHeight: ob.subtitle.line, color: t.inkMuted }}>{subtitle}</Text>
      </View>
      {children}
    </View>
  );
}

/** "By continuing, you agree to…" with Terms and Privacy as links (plain text until their URLs are set). */
function Legal() {
  const tr = useT();
  const t = useTheme();
  const ob = useOB();
  const { before, terms, between, privacy, after } = tr.auth.legal;
  const link = (label: string, url: string) =>
    url ? (
      <Text accessibilityRole="link" onPress={() => WebBrowser.openBrowserAsync(url).catch(() => {})} style={{ fontFamily: Fonts.bodySemi, color: t.ink, textDecorationLine: 'underline' }}>
        {label}
      </Text>
    ) : (
      label
    );
  return (
    <Text style={{ marginTop: ob.space.xs, textAlign: 'center', fontFamily: Fonts.body, fontSize: ob.caption.size, lineHeight: ob.caption.line, color: t.inkMuted }}>
      {before}
      {link(terms, env.termsUrl)}
      {between}
      {link(privacy, env.privacyUrl)}
      {after}
    </Text>
  );
}

type ButtonProps ={ label: string; onPress: () => void; kind: 'apple' | 'google' | 'primary' | 'text'; busy?: boolean; disabled?: boolean; icon?: SFSymbol };

/** Sign-in buttons: Apple's (black, white in dark mode, as Apple asks), Google's (white with its logo), ours. */
export function SheetButton({ label, onPress, kind, busy, disabled, icon }: ButtonProps) {
  const t = useTheme();
  const ob = useOB();
  const dark = t.scheme === 'dark';
  if (kind === 'text') {
    return (
      <Pressable accessibilityRole="button" onPress={onPress} disabled={busy || disabled} hitSlop={8} style={{ alignSelf: 'center', paddingVertical: ob.space.sm, paddingHorizontal: ob.space.md }}>
        {busy ? <ActivityIndicator color={t.accent} /> : <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(16), color: t.accent }}>{label}</Text>}
      </Pressable>
    );
  }
  const look = {
    apple: { bg: dark ? '#FFFFFF' : '#000000', fg: dark ? '#000000' : '#FFFFFF', border: 'transparent' },
    google: { bg: '#FFFFFF', fg: '#1F1F1F', border: dark ? 'transparent' : '#DADCE0' },
    primary: { bg: t.violetDeep, fg: t.onPrimary, border: 'transparent' },
  }[kind];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled, busy: !!busy }}
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      disabled={busy || disabled}
      style={({ pressed }) => ({
        height: ob.s(56),
        borderRadius: 999,
        borderWidth: 1,
        borderColor: look.border,
        backgroundColor: look.bg,
        backgroundImage: kind === 'primary' ? t.primaryGradient : undefined,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: ob.s(10),
        opacity: disabled && !busy ? 0.5 : pressed ? 0.85 : 1,
        transform: [{ scale: pressed ? 0.98 : 1 }],
      })}>
      {busy ? (
        <ActivityIndicator color={look.fg} />
      ) : (
        <>
          {kind === 'apple' && <SymbolView name="apple.logo" size={ob.s(19)} tintColor={look.fg} />}
          {kind === 'google' && <GoogleLogo size={ob.s(19)} />}
          {icon && <SymbolView name={icon} size={ob.s(17)} tintColor={look.fg} />}
          <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(17), color: look.fg }}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

/** Google's "G" in its four colors (drawn, so it needs no image file). */
function GoogleLogo({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48">
      <Path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <Path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <Path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <Path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </Svg>
  );
}

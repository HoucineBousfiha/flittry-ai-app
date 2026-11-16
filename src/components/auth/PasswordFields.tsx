import { SymbolView } from 'expo-symbols';
import { useRef, useState, type ComponentRef } from 'react';
import { Pressable, View } from 'react-native';

import { useOB } from '@/components/onboarding/tokens';
import { INPUT_ALIGN, useT } from '@/i18n';
import { Fonts, useTheme } from '@/theme';
import { Text, TextInput } from '@/components/AppText';

/** The text field look shared by the sign-in sheet and the password screen. */
export function useFieldStyle() {
  const t = useTheme();
  const ob = useOB();
  return {
    height: ob.s(54),
    paddingHorizontal: ob.row.padding,
    borderRadius: ob.row.radius,
    fontFamily: Fonts.bodySemi,
    fontSize: ob.s(17),
    color: t.ink,
    backgroundColor: t.bubble,
    borderWidth: 1.2,
    borderColor: t.rowBorder,
    textAlign: INPUT_ALIGN,
    // Always set: iOS reuses text fields, and one reused from a code box would keep its wide spacing.
    letterSpacing: 0,
  } as const;
}

/** Flittry's minimum, and Clerk's (Dashboard → User & authentication → Password → minimum length). */
export const MIN_PASSWORD_LENGTH = 8;

/** What's wrong with a new password and its repeat, as a message, or null when both are fine. */
export function passwordProblem(password: string, repeat: string, s: ReturnType<typeof useT>['password']) {
  if (password.length < MIN_PASSWORD_LENGTH) return s.tooShort;
  if (password !== repeat) return s.mismatch;
  return null;
}

type InputProps = {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  /** `new`: iOS suggests a strong password and saves it; `current`: fills a saved one in. */
  kind: 'new' | 'current';
  visible: boolean;
  onToggleVisible: () => void;
  returnKey: 'next' | 'done';
  onSubmit: () => void;
  autoFocus?: boolean;
  inputRef?: React.Ref<ComponentRef<typeof TextInput>>;
};

/** A password field with a show/hide eye. */
export function PasswordInput({ value, onChange, placeholder, kind, visible, onToggleVisible, returnKey, onSubmit, autoFocus, inputRef }: InputProps) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const field = useFieldStyle();
  return (
    <View style={{ justifyContent: 'center' }}>
      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={onChange}
        secureTextEntry={!visible}
        autoCapitalize="none"
        autoCorrect={false}
        textContentType={kind === 'new' ? 'newPassword' : 'password'}
        autoComplete={kind === 'new' ? 'new-password' : 'current-password'}
        passwordRules={kind === 'new' ? `minlength: ${MIN_PASSWORD_LENGTH};` : undefined}
        returnKeyType={returnKey}
        submitBehavior={returnKey === 'next' ? 'submit' : 'blurAndSubmit'}
        onSubmitEditing={onSubmit}
        autoFocus={autoFocus}
        placeholder={placeholder}
        placeholderTextColor={t.inkSoft}
        selectionColor={t.violetDeep}
        accessibilityLabel={placeholder}
        style={[field, { paddingEnd: ob.s(52) }]}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={visible ? tr.password.hide : tr.password.show}
        onPress={onToggleVisible}
        hitSlop={8}
        style={{ position: 'absolute', end: ob.s(14), padding: ob.s(4) }}>
        <SymbolView name={visible ? 'eye.slash.fill' : 'eye.fill'} size={ob.s(18)} tintColor={t.inkMuted} />
      </Pressable>
    </View>
  );
}

/**
 * New password, its repeat, and the two rules (8+ characters, both match) ticked as they're met.
 * Used for sign-up, Forgot password and Change password.
 */
export function NewPasswordFields({
  password,
  repeat,
  onPassword,
  onRepeat,
  onSubmit,
}: {
  password: string;
  repeat: string;
  onPassword: (v: string) => void;
  onRepeat: (v: string) => void;
  onSubmit: () => void;
}) {
  const ob = useOB();
  const tr = useT();
  const s = tr.password;
  const [visible, setVisible] = useState(false);
  const repeatRef = useRef<ComponentRef<typeof TextInput>>(null);
  const toggle = () => setVisible((v) => !v);
  return (
    <>
      <PasswordInput
        value={password}
        onChange={onPassword}
        placeholder={s.newPassword}
        kind="new"
        visible={visible}
        onToggleVisible={toggle}
        returnKey="next"
        onSubmit={() => repeatRef.current?.focus()}
        autoFocus
      />
      <PasswordInput
        inputRef={repeatRef}
        value={repeat}
        onChange={onRepeat}
        placeholder={s.repeatPassword}
        kind="new"
        visible={visible}
        onToggleVisible={toggle}
        returnKey="done"
        onSubmit={onSubmit}
      />
      <View style={{ gap: ob.space.xs, paddingHorizontal: ob.s(4) }}>
        <Rule ok={password.length >= MIN_PASSWORD_LENGTH} label={s.ruleLength} />
        <Rule ok={repeat.length > 0 && password === repeat} label={s.ruleMatch} />
      </View>
    </>
  );
}

/** One password rule, ticked once it's met. */
function Rule({ ok, label }: { ok: boolean; label: string }) {
  const t = useTheme();
  const ob = useOB();
  return (
    <View accessible accessibilityLabel={label} accessibilityState={{ checked: ok }} style={{ flexDirection: 'row', alignItems: 'center', gap: ob.s(8) }}>
      <SymbolView name={ok ? 'checkmark.circle.fill' : 'circle'} size={ob.s(16)} tintColor={ok ? t.accent : t.inkSoft} />
      <Text style={{ fontFamily: Fonts.bodySemi, fontSize: ob.s(14.5), color: ok ? t.ink : t.inkMuted }}>{label}</Text>
    </View>
  );
}

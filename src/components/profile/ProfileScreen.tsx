import * as Haptics from 'expo-haptics';
import { router, type Href } from 'expo-router';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { AuthSheet, SheetButton } from '@/components/auth/AuthSheet';
import { goBack, RoundButton } from '@/components/NotificationsScreen';
import { useAnswers } from '@/components/onboarding/answers';
import { Screen } from '@/components/onboarding/Screen';
import { GlassCard } from '@/components/onboarding/Surfaces';
import { useOB } from '@/components/onboarding/tokens';
import { APP_VERSION, Card, PlusSection, Row, Section } from '@/components/settings/SettingsScreen';
import { isRTL, useLanguage, useT } from '@/i18n';
import { useAccount, useDeleteAccount, useSignOut, type Account, type SignInMethod } from '@/lib/auth';
import { Fonts, useTheme } from '@/theme';
import { Text } from '@/components/AppText';

const METHOD_ICON: Record<SignInMethod, SFSymbol> = { apple: 'apple.logo', google: 'g.circle.fill', email: 'envelope.fill' };

/**
 * Profile (Home's profile circle): the account's photo, name, email and sign-in method; Change
 * password for email accounts; Sign out; Delete account. A guest sees an invitation to sign in, and
 * can delete their data.
 */
export function ProfileScreen() {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const account = useAccount();
  const [signInOpen, setSignInOpen] = useState(false);
  const s = tr.profile;

  return (
    <Screen gutterPt={ob.gutter}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: ob.space.sm }}>
        <RoundButton icon={isRTL ? 'chevron.right' : 'chevron.left'} label={tr.common.back} onPress={goBack} />
        <Text accessibilityRole="header" numberOfLines={1} style={{ flex: 1, textAlign: 'center', fontFamily: Fonts.displayBold, fontSize: ob.s(24), color: t.ink }}>
          {s.title}
        </Text>
        <View style={{ width: ob.s(42) }} />
      </View>

      {!account.loaded ? (
        <ActivityIndicator style={{ flex: 1 }} color={t.accent} />
      ) : (
        <ScrollView style={{ flex: 1, marginHorizontal: -ob.gutter }} contentContainerStyle={{ paddingHorizontal: ob.gutter, paddingTop: ob.space.lg, paddingBottom: ob.space.xxl }} showsVerticalScrollIndicator={false}>
          <IdentityCard account={account} onSignIn={() => setSignInOpen(true)} />
          {/* The Flittry cards made from the onboarding answers, to see and share again, and all the
              moods (Flittry's five and the user's own), like Home's See all. */}
          <View style={{ marginTop: ob.space.lg }}>
            <Card>
              {/* Cast until the dev server adds the new route to the typed routes. */}
              <Row icon="rectangle.stack.fill" label={tr.cards.title} onPress={() => router.push('/cards' as Href)} />
              <Row icon="face.smiling.inverse" label={tr.moodsList.title} divider onPress={() => router.push('/moods' as Href)} />
            </Card>
          </View>
          {/* The plan, Upgrade, Restore purchases and Manage subscription (same as in Settings). */}
          <PlusSection />
          {account.signedIn && <AccountSection account={account} />}
          {account.signedIn && <SignOutCard />}
          <DeleteSection signedIn={account.signedIn} />
          <Text style={{ marginTop: ob.space.xxl, fontFamily: Fonts.bodySemi, fontSize: ob.caption.size, color: t.inkSoft, textAlign: 'center' }}>
            {tr.settings.version(APP_VERSION)}
          </Text>
        </ScrollView>
      )}

      <AuthSheet visible={signInOpen} onClose={() => setSignInOpen(false)} />
    </Screen>
  );
}

/** Photo (or the user's mood mascot), name, email, how they sign in, and since when. */
function IdentityCard({ account, onSignIn }: { account: Account; onSignIn: () => void }) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const language = useLanguage();
  const answers = useAnswers();
  const s = tr.profile;
  const avatar = ob.s(96);
  // One name: the one the user gave Flittry (Settings → Your name); the account's only when there's none.
  const name = answers.name || account.name || (account.signedIn ? s.noName : s.guestName);
  const since = account.createdAt ? new Intl.DateTimeFormat(language, { month: 'long', year: 'numeric' }).format(account.createdAt) : null;

  return (
    <GlassCard radius={ob.s(28)} style={{ alignItems: 'center', paddingVertical: ob.space.xl, paddingHorizontal: ob.s(20), gap: ob.space.sm }}>
      <Avatar size={avatar} ring={account.imageUrl ? 3 : 0} />

      <Text numberOfLines={1} adjustsFontSizeToFit style={{ marginTop: ob.space.xs, fontFamily: Fonts.displayBold, fontSize: ob.s(26), color: t.ink, textAlign: 'center' }}>
        {name}
      </Text>
      {account.email && (
        <Text numberOfLines={1} style={{ fontFamily: Fonts.bodySemi, fontSize: ob.s(15.5), color: t.inkMuted, textAlign: 'center' }}>
          {account.email}
        </Text>
      )}

      {account.signedIn && account.method ? (
        <View style={{ alignItems: 'center', gap: ob.space.xs, marginTop: ob.space.xs }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: ob.s(6), paddingVertical: ob.s(6), paddingHorizontal: ob.s(12), borderRadius: 999, backgroundColor: t.bubble }}>
            <SymbolView name={METHOD_ICON[account.method]} size={ob.s(13)} weight="semibold" tintColor={t.accent} />
            <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(13.5), color: t.accent }}>{s.method[account.method]}</Text>
          </View>
          {since && <Text style={{ fontFamily: Fonts.body, fontSize: ob.caption.size, color: t.inkSoft }}>{s.memberSince(since)}</Text>}
        </View>
      ) : (
        <View style={{ alignSelf: 'stretch', gap: ob.space.md, marginTop: ob.space.xs }}>
          <Text style={{ fontFamily: Fonts.body, fontSize: ob.s(15.5), lineHeight: ob.s(21), color: t.inkMuted, textAlign: 'center' }}>{s.guestSubtitle}</Text>
          <SheetButton label={s.signIn} kind="primary" icon="person.crop.circle.fill" onPress={onSignIn} />
        </View>
      )}
    </GlassCard>
  );
}

/** Email, sign-in method, password (change it, or create one). Only rendered once signed in. */
function AccountSection({ account }: { account: Account }) {
  const tr = useT();
  const s = tr.profile;
  const method = account.method ?? 'email';

  return (
    <Section title={s.account}>
      <Card>
        {account.email && <InfoRow label={s.email} value={account.email} />}
        <InfoRow label={s.signInMethod} value={s.methodShort[method]} divider={!!account.email} />
        {/* Every account: email ones change theirs; Apple and Google ones can add one, to sign in with their email too. */}
        <ActionRow icon="key.fill" label={account.hasPassword ? s.changePassword : s.createPassword} chevron divider onPress={() => router.push('/change-password')} />
      </Card>
    </Section>
  );
}

/** Sign out, on its own card under Account. */
function SignOutCard() {
  const ob = useOB();
  const tr = useT();
  const signOut = useSignOut();
  const [signingOut, setSigningOut] = useState(false);
  return (
    <View style={{ marginTop: ob.space.lg }}>
      <Card>
        <ActionRow
          icon="rectangle.portrait.and.arrow.right"
          label={tr.profile.signOut}
          busy={signingOut}
          onPress={async () => {
            setSigningOut(true);
            await signOut();
            setSigningOut(false);
          }}
        />
      </Card>
    </View>
  );
}

/** Delete account (or a guest's data), confirmed first. Afterwards the app starts over. */
function DeleteSection({ signedIn }: { signedIn: boolean }) {
  const tr = useT();
  const deleteAccount = useDeleteAccount();
  const [busy, setBusy] = useState(false);
  const s = tr.profile;

  const run = async () => {
    setBusy(true);
    const ok = await deleteAccount();
    setBusy(false);
    if (!ok) {
      Alert.alert(signedIn ? s.deleteAccount : s.deleteData, s.deleteFailed);
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    if (router.canDismiss()) router.dismissAll();
    router.replace('/onboarding/get-started');
  };

  const confirm = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
    Alert.alert(signedIn ? s.deleteTitle : s.deleteDataTitle, signedIn ? s.deleteBody : s.deleteDataBody, [
      { text: s.cancel, style: 'cancel' },
      { text: s.deleteConfirm, style: 'destructive', onPress: run },
    ]);
  };

  return (
    <Section title={s.dangerZone}>
      <Card>
        <ActionRow icon="trash" label={signedIn ? s.deleteAccount : s.deleteData} danger busy={busy} onPress={confirm} />
      </Card>
    </Section>
  );
}

const rowHeight = (ob: ReturnType<typeof useOB>) => ob.s(52);

/** A label and its value, nothing to tap. */
function InfoRow({ label, value, divider }: { label: string; value: string; divider?: boolean }) {
  const t = useTheme();
  const ob = useOB();
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${value}`}
      style={{ height: rowHeight(ob), flexDirection: 'row', alignItems: 'center', gap: ob.space.md, borderTopWidth: divider ? 1 : 0, borderTopColor: t.divider }}>
      <Text numberOfLines={1} style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(16), color: t.ink }}>
        {label}
      </Text>
      <Text numberOfLines={1} style={{ flex: 1, fontFamily: Fonts.bodySemi, fontSize: ob.caption.size + 1, color: t.inkMuted, textAlign: 'right' }}>
        {value}
      </Text>
    </View>
  );
}

/** A tappable row with an icon: violet, or red for deleting. */
function ActionRow({
  icon,
  label,
  danger,
  chevron,
  divider,
  busy,
  onPress,
}: {
  icon: SFSymbol;
  label: string;
  danger?: boolean;
  chevron?: boolean;
  divider?: boolean;
  busy?: boolean;
  onPress: () => void;
}) {
  const t = useTheme();
  const ob = useOB();
  const color = danger ? t.danger : t.accent;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy: !!busy }}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => ({ height: rowHeight(ob), flexDirection: 'row', alignItems: 'center', gap: ob.space.md, opacity: pressed ? 0.6 : 1, borderTopWidth: divider ? 1 : 0, borderTopColor: t.divider })}>
      <SymbolView name={icon} size={ob.s(17)} weight="semibold" tintColor={color} style={{ width: ob.s(22) }} />
      <Text numberOfLines={1} style={{ flex: 1, fontFamily: Fonts.bodyBold, fontSize: ob.s(16), color }}>
        {label}
      </Text>
      {busy ? (
        <ActivityIndicator color={color} />
      ) : (
        chevron && <SymbolView name={isRTL ? 'chevron.left' : 'chevron.right'} size={ob.s(12)} weight="semibold" tintColor={t.inkSoft} />
      )}
    </Pressable>
  );
}

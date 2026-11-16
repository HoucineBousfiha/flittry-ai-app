import { SymbolView, type SFSymbol } from 'expo-symbols';
import { ScrollView, View } from 'react-native';

import { goBack } from '@/components/NotificationsScreen';
import { TextLink } from '@/components/onboarding/Buttons';
import { Screen } from '@/components/onboarding/Screen';
import { useOB } from '@/components/onboarding/tokens';
import { Card, IconTile } from '@/components/settings/SettingsScreen';
import { BackHeader } from '@/components/settings/BackHeader';
import { useT } from '@/i18n';
import { openWebPage } from '@/lib/links';
import { Fonts, useTheme } from '@/theme';
import { Text } from '@/components/AppText';

/**
 * Settings → How Flittry uses your data: the privacy promises in plain words (what goes to the AI,
 * what's never kept, the keyboard, the account, crash reports, the user's control), then the full
 * policy on the website. Keep in step with `src/lib/aiDisclosure.ts` and the website's policy.
 */
export function PrivacyInfoScreen() {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const s = tr.privacyInfo;
  return (
    <Screen gutterPt={ob.gutter}>
      <BackHeader title={s.title} onBack={goBack} />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: ob.space.lg, paddingBottom: ob.space.xxl, gap: ob.space.md }}>
        <Text style={{ fontFamily: Fonts.bodySemi, fontSize: ob.body.size, lineHeight: ob.body.line, color: t.inkMuted }}>{s.intro}</Text>
        <Card>
          {s.sections.map((section, i) => (
            <View key={section.title} style={{ flexDirection: 'row', gap: ob.space.md, paddingVertical: ob.space.md, borderTopWidth: i ? 1 : 0, borderTopColor: t.divider }}>
              <IconTile icon={section.icon as SFSymbol} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(16), color: t.ink }}>{section.title}</Text>
                <Text style={{ marginTop: ob.s(3), fontFamily: Fonts.body, fontSize: ob.s(14.5), lineHeight: ob.s(20), color: t.inkMuted }}>{section.body}</Text>
              </View>
            </View>
          ))}
        </Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: ob.s(6), marginTop: ob.space.sm }}>
          <SymbolView name="lock.shield.fill" size={ob.s(14)} tintColor={t.accent} />
          <TextLink label={s.fullPolicy} onPress={() => openWebPage('privacy')} />
        </View>
      </ScrollView>
    </Screen>
  );
}

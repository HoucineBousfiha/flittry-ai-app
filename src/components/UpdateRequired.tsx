import { Image } from 'expo-image';
import { Linking, View } from 'react-native';

import { Text } from '@/components/AppText';
import { PrimaryButton } from '@/components/onboarding/Buttons';
import { useOB } from '@/components/onboarding/tokens';
import { isRTL, useT } from '@/i18n';
import { env } from '@/lib/env';
import { appIconUri } from '@/lib/imagekit';
import { Fonts, useTheme } from '@/theme';

/**
 * Over everything when this build is older than the server's `MIN_APP_VERSION` (`src/lib/appGate.ts`):
 * the app icon, a short why, and a button to the App Store (the website until the store page exists).
 */
export function UpdateRequired() {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const s = tr.updateRequired;
  const open = () => Linking.openURL(env.appStoreUrl || env.websiteUrl).catch(() => {});
  return (
    <View
      accessibilityViewIsModal
      style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: t.surfacePage, alignItems: 'center', justifyContent: 'center', paddingHorizontal: ob.space.xl }}
    >
      <Image source={{ uri: appIconUri(t.scheme) }} style={{ width: ob.s(96), height: ob.s(96), borderRadius: ob.s(96) * 0.225 }} contentFit="cover" cachePolicy="memory-disk" accessibilityIgnoresInvertColors />
      <Text accessibilityRole="header" style={{ marginTop: ob.space.xl, fontFamily: Fonts.displayBold, fontSize: ob.s(26), color: t.ink, textAlign: 'center' }}>
        {s.title}
      </Text>
      <Text style={{ marginTop: ob.space.sm, fontFamily: Fonts.body, fontSize: ob.body.size, lineHeight: ob.body.line, color: t.inkMuted, textAlign: 'center', writingDirection: isRTL ? 'rtl' : 'ltr' }}>
        {s.body}
      </Text>
      <PrimaryButton label={s.button} onPress={open} style={{ marginTop: ob.space.xl, alignSelf: 'stretch' }} />
    </View>
  );
}

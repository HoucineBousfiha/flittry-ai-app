import { Image } from 'expo-image';
import { View, type ViewStyle } from 'react-native';

import { useT } from '@/i18n';
import { accountPhotoUri, useAccount } from '@/lib/auth';
import { defaultAvatarUri } from '@/lib/imagekit';
import { useTheme } from '@/theme';

/**
 * The user's profile picture: their account photo (Apple, Google or uploaded), else Flittry's default
 * picture (a glass orb with a person, `design/profile-picture-default`, served by ImageKit). Used on
 * Home's top-left circle, the Settings account card and Profile.
 */
export function Avatar({ size, ring, style }: { size: number; ring?: number; style?: ViewStyle }) {
  const t = useTheme();
  const tr = useT();
  const account = useAccount();
  const photo = account.imageUrl;
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={tr.profile.photoA11y}
      style={[{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', backgroundColor: photo ? t.bubble : 'transparent' }, ring ? { borderWidth: ring, borderColor: t.surfaceRaised } : null, style]}>
      <Image
        source={{ uri: photo ? accountPhotoUri(photo, size) : defaultAvatarUri() }}
        style={{ width: '100%', height: '100%' }}
        contentFit="cover"
        transition={200}
        cachePolicy="memory-disk"
      />
    </View>
  );
}

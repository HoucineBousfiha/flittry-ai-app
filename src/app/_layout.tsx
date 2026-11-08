import { Fredoka_500Medium, Fredoka_600SemiBold, Fredoka_700Bold } from '@expo-google-fonts/fredoka';
import { Nunito_500Medium, Nunito_600SemiBold, Nunito_700Bold } from '@expo-google-fonts/nunito';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { preloadOnboardingImages } from '@/components/onboarding/preloadImages';
import { SplashVideo } from '@/components/SplashVideo';
import { initSentry, Sentry } from '@/lib/sentry';

initSentry();

// Keep the native launch color up until the splash video shows its first frame.
SplashScreen.preventAutoHideAsync();
SplashScreen.setOptions({ duration: 200, fade: true });

function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Fredoka_500Medium,
    Fredoka_600SemiBold,
    Fredoka_700Bold,
    Nunito_500Medium,
    Nunito_600SemiBold,
    Nunito_700Bold,
  });
  const [splashDone, setSplashDone] = useState(false);
  const [imagesReady, setImagesReady] = useState(false);

  // Download the mascots while the splash plays, so screens show them instantly.
  useEffect(() => {
    preloadOnboardingImages().finally(() => setImagesReady(true));
  }, []);
  const ready = fontsLoaded || !!fontError;

  return (
    <View style={{ flex: 1 }}>
      <StatusBar style="auto" />
      {ready && (
        <Stack screenOptions={{ headerShown: false }}>
          {/* The onboarding flow can't be swiped away either. */}
          <Stack.Screen name="onboarding" options={{ gestureEnabled: false }} />
        </Stack>
      )}
      {/* Animated splash on top of the app; fades out when the video ends (cold start only). */}
      {!(splashDone && ready && imagesReady) && <SplashVideo onDone={() => setSplashDone(true)} />}
    </View>
  );
}

export default Sentry.wrap(RootLayout);
